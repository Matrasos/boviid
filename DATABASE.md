# Схема базы данных

Схема соответствует моделям [backend/herd/models.py](backend/herd/models.py), стандартным моделям Django и миграциям в [backend/herd/migrations/](backend/herd/migrations/). Ниже перечислены **все 24 таблицы** текущей конфигурации: 15 предметных и 9 служебных, включая промежуточные M:N-таблицы.

Основная БД — PostgreSQL 17. Django ORM задаёт типы, связи, миграции и транзакции; SQLite используется только для локальной разработки и части тестов.

## Основные связи

Диаграмма показывает предметное ядро. Все остальные связи, в том числе на сотрудников, перечислены в каталогах полей ниже.

```mermaid
erDiagram
    herd_importbatch o|--o{ herd_animal : batch
    herd_importbatch o|--o{ herd_event : batch
    herd_importbatch o|--o{ herd_issue : batch
    herd_bull o|--o{ herd_animal : father
    herd_animal o|--o{ herd_animal : mother_or_merged_into
    herd_animal ||--o{ herd_identifier : animal
    herd_animal o|--o{ herd_event : animal_or_recorded_animal
    herd_event o|--o{ herd_animal : birth_event
    herd_event o|--o{ herd_issue : event
    herd_animal o|--o{ herd_issue : animal
    herd_event ||--o{ herd_eventrevision : revisions
    herd_event ||--o| herd_milkhold : hold
    herd_animal ||--o{ herd_milkhold : animal
    herd_animal ||--o{ herd_worktask : animal
    herd_event o|--o{ herd_worktask : source_or_completion
    herd_animal ||--o{ herd_mergerecord : source_or_target
    herd_issue ||--o{ herd_mergerecord : issue
    auth_user ||--o| herd_accessprofile : profile
    herd_accessrole o|--o{ herd_accessprofile : custom_role
    auth_user o|--o{ herd_audit : actor
    herd_animal o|--o{ herd_audit : animal
```

## Как читать каталог

- Названия — реальные SQL-таблицы и колонки. FK хранится в колонке с суффиксом `_id`; тип совпадает с ключом целевой таблицы.
- `PK` — первичный ключ; `UNIQUE` — уникальное значение; `INDEX` — индекс. Django также индексирует внешние ключи.
- `NULL: да` допускает отсутствие значения в БД. Пустая строка в текстовых полях — отдельное значение. Настройка `blank` относится к валидации формы и не заменяет NULL.
- Значения по умолчанию, `auto_now_add` и `auto_now` устанавливает ORM. Это не обещание SQL DEFAULT для записи напрямую в БД.
- `PROTECT`, `SET_NULL`, `CASCADE` — политика удаления **Django ORM**, не название SQL ON DELETE. Внешние ключи дополнительно обеспечивают ссылочную целостность в PostgreSQL.
- `version` используется при проверке параллельных изменений. Даты/время с часовым поясом; прикладная локальная дата — `Asia/Qyzylorda`.

## Целостность и хранение истории

Импорт, исправления событий и объединение выполняются транзакционно. Сервер проверяет версии, использует блокировки строк и блокировку идентификации; сведения о прошлом сохраняются в аудите и версиях. Спорные номера не превращаются автоматически в единственную карточку. При объединении исходная карточка остаётся архивной с `merged_into_id`; события и ограничения не удаляются для сокрытия истории.

Поля JSONB сохраняют неодинаковые показатели событий, исходные ячейки и снимки изменений. Это осознанное дополнение к реляционным ключам: животные, даты, типы, авторы и основные связи остаются отдельными колонками. Формат показателей и допустимые значения проверяет сервер ([domain.py](backend/herd/domain.py), [event_workflows.py](backend/herd/event_workflows.py), [access.py](backend/herd/access.py)). JSON-массивы кодов прав и кандидатов не являются SQL-внешними ключами.

## Каталог предметных таблиц

### `herd_importbatch`

Пакет первоначального переноса: имя и SHA-256 файла, автор, дата и снимок результатов. `report` содержит количества строк по листам, животных, связанных и несвязанных событий; это итоги загрузки, а не текущая статистика базы.

| Колонка | Тип PostgreSQL | NULL | Ключи, связь и заполнение |
|---|---|---|---|
| `id` | uuid | нет | PK; default: `uuid4` |
| `filename` | varchar(255) | нет | — |
| `sha256` | varchar(64) | нет | UNIQUE |
| `created_at` | timestamptz | нет | default: `auto_now_add` |
| `user_id` | integer | да | INDEX; → `auth_user.id`, SET_NULL |
| `report` | jsonb | нет | default: `dict` |

### `herd_bull`

Справочник быков. Код справочника уникален; `raw` сохраняет исходные значения. Отец животного ссылается на эту таблицу.

| Колонка | Тип PostgreSQL | NULL | Ключи, связь и заполнение |
|---|---|---|---|
| `id` | bigint identity | нет | PK |
| `code` | varchar(80) | нет | UNIQUE |
| `name` | varchar(120) | нет | — |
| `breed` | varchar(120) | нет | — |
| `supplier` | varchar(200) | нет | — |
| `country` | varchar(120) | нет | — |
| `raw` | jsonb | нет | default: `dict` |

### `herd_animal`

Карточка животного. `inventory` — инвентарный номер, `inj` — бирка (ИНЖ). Номера намеренно не уникальны: совпадения и повторное использование требуют проверки. `mother_id` ведёт на карточку матери, `father_id` — в справочник быков. `merged_into_id` сохраняет перенаправление архивной карточки после объединения; `birth_event_id` — отёл, из которого зарегистрирован телёнок. `raw` и `source_row` сохраняют источник, `state_baseline` — исходное состояние перед пересчётом по событиям.

| Колонка | Тип PostgreSQL | NULL | Ключи, связь и заполнение |
|---|---|---|---|
| `id` | uuid | нет | PK; default: `uuid4` |
| `inventory` | varchar(80) | нет | INDEX |
| `inj` | varchar(80) | нет | INDEX |
| `name` | varchar(120) | нет | INDEX |
| `birth_date` | date | да | — |
| `sex` | varchar(16) | нет | default: `female` |
| `breed` | varchar(120) | нет | — |
| `group` | varchar(120) | нет | INDEX |
| `status` | varchar(40) | нет | INDEX; default: `в стаде` |
| `origin` | varchar(200) | нет | — |
| `mother_id` | uuid | да | INDEX; → `herd_animal.id`, SET_NULL |
| `father_id` | bigint | да | INDEX; → `herd_bull.id`, SET_NULL |
| `raw` | jsonb | нет | default: `dict` |
| `source_row` | integer ≥ 0 | да | — |
| `batch_id` | uuid | да | INDEX; → `herd_importbatch.id`, PROTECT |
| `needs_review` | boolean | нет | default: `False` |
| `updated_at` | timestamptz | нет | default: `auto_now` |
| `version` | integer ≥ 0 | нет | default: `1` |
| `state_baseline` | jsonb | нет | default: `dict` |
| `birth_event_id` | uuid | да | INDEX; → `herd_event.id`, PROTECT |
| `merged_into_id` | uuid | да | INDEX; → `herd_animal.id`, PROTECT |

### `herd_identifier`

История текущих и прежних номеров карточки. `kind` различает тип идентификатора, `current` отмечает действующий; поиск использует и историю. Один номер может встречаться у нескольких животных.

| Колонка | Тип PostgreSQL | NULL | Ключи, связь и заполнение |
|---|---|---|---|
| `id` | bigint identity | нет | PK |
| `animal_id` | uuid | нет | INDEX; → `herd_animal.id`, CASCADE |
| `kind` | varchar(16) | нет | — |
| `value` | varchar(120) | нет | INDEX |
| `current` | boolean | нет | default: `True` |
| `recorded_at` | timestamptz | нет | default: `auto_now_add` |

### `herd_event`

Единый журнал семи видов событий: `insemination`, `calving`, `milk`, `treatment`, `vet`, `movement`, `departure`. `animal_id` — подтверждённая текущая связь; NULL означает, что животное ещё не установлено. `recorded_animal_id` сохраняет первоначальную привязку. Типовые поля (`kind`, `date`, связь) реляционные, неодинаковые показатели видов событий находятся в `payload`. Неизменённый источник — `raw`, `batch_id`, `source_sheet`, `source_row`. Аннулирование отмечает `voided_at` и основание, не удаляя запись.

| Колонка | Тип PostgreSQL | NULL | Ключи, связь и заполнение |
|---|---|---|---|
| `id` | uuid | нет | PK; default: `uuid4` |
| `animal_id` | uuid | да | INDEX; → `herd_animal.id`, PROTECT |
| `kind` | varchar(24) | нет | INDEX |
| `date` | date | нет | INDEX |
| `payload` | jsonb | нет | default: `dict` |
| `raw` | jsonb | нет | default: `dict` |
| `source_sheet` | varchar(100) | нет | — |
| `source_row` | integer ≥ 0 | да | — |
| `batch_id` | uuid | да | INDEX; → `herd_importbatch.id`, PROTECT |
| `author_id` | integer | да | INDEX; → `auth_user.id`, SET_NULL |
| `created_at` | timestamptz | нет | default: `auto_now_add` |
| `recorded_animal_id` | uuid | да | INDEX; → `herd_animal.id`, PROTECT |
| `version` | integer ≥ 0 | нет | default: `1` |
| `voided_at` | timestamptz | да | — |
| `void_reason` | text | нет | — |
| `updated_by_id` | integer | да | INDEX; → `auth_user.id`, SET_NULL |
| `updated_at` | timestamptz | нет | default: `auto_now` |

Ограничения/индексы модели: INDEX `herd_event_animal__81f03b_idx` (`animal`, `date`); UNIQUE `one_event_per_source_row` (`batch`, `source_sheet`, `source_row`) при `None`.

### `herd_issue`

Замечания по идентификации, связи событий, родителям, телятам и данным. `candidates` — JSON-массив UUID возможных карточек, а не внешние ключи; список не означает подтверждённую связь. `evidence` хранит основания; `resolution` и `resolved_by_id` фиксируют решение.

| Колонка | Тип PostgreSQL | NULL | Ключи, связь и заполнение |
|---|---|---|---|
| `id` | bigint identity | нет | PK |
| `category` | varchar(40) | нет | — |
| `title` | varchar(240) | нет | — |
| `message` | text | нет | — |
| `status` | varchar(16) | нет | INDEX; default: `open` |
| `event_id` | uuid | да | INDEX; → `herd_event.id`, PROTECT |
| `animal_id` | uuid | да | INDEX; → `herd_animal.id`, PROTECT |
| `batch_id` | uuid | да | INDEX; → `herd_importbatch.id`, PROTECT |
| `candidates` | jsonb | нет | default: `list` |
| `evidence` | jsonb | нет | default: `dict` |
| `resolution` | text | нет | — |
| `resolved_by_id` | integer | да | INDEX; → `auth_user.id`, SET_NULL |
| `updated_at` | timestamptz | нет | default: `auto_now` |

### `herd_audit`

История действий с автором, временем, видом действия и структурированными подробностями. `details` содержит изменения до/после и основания в зависимости от действия. `system.seed_loaded` — служебная отметка подготовленного локального режима проверки; `session.review_role` — смена роли в этом режиме.

При новом запуске `initialize_review` работает перед `bootstrap`: отметка создаётся только при включённом `BOVIID_REVIEW_MODE` и отсутствии пользователей, животных, быков, событий, импортов и замечаний. Затем `bootstrap --sample-names` создаёт сотрудников и роли. Последующая загрузка Excel сохраняет отметку; перезапуск не добавляет её в существующую рабочую базу. Отключение флага запрещает новый выбор роли; уже выданные сессии остаются обычными Django-сессиями до выхода или истечения срока.

| Колонка | Тип PostgreSQL | NULL | Ключи, связь и заполнение |
|---|---|---|---|
| `id` | bigint identity | нет | PK |
| `user_id` | integer | да | INDEX; → `auth_user.id`, SET_NULL |
| `action` | varchar(80) | нет | — |
| `animal_id` | uuid | да | INDEX; → `herd_animal.id`, SET_NULL |
| `details` | jsonb | нет | default: `dict` |
| `created_at` | timestamptz | нет | default: `auto_now_add` |

### `herd_milkhold`

Ограничение по молоку после лечения. Одно ограничение соответствует одному событию. `last_dose` и `days` задают расчётный срок, `released_at`, `released_by_id`, `release_note` — отдельное подтверждение допуска; истечение времени само по себе не создаёт подтверждение.

| Колонка | Тип PostgreSQL | NULL | Ключи, связь и заполнение |
|---|---|---|---|
| `id` | bigint identity | нет | PK |
| `event_id` | uuid | нет | UNIQUE; → `herd_event.id`, PROTECT |
| `animal_id` | uuid | нет | INDEX; → `herd_animal.id`, PROTECT |
| `last_dose` | timestamptz | да | — |
| `days` | integer ≥ 0 | нет | — |
| `released_at` | timestamptz | да | — |
| `released_by_id` | integer | да | INDEX; → `auth_user.id`, SET_NULL |
| `release_note` | text | нет | — |

### `herd_baserolesettings`

Настраиваемые имена и права пяти базовых ролей. `code` совпадает с кодом базовой группы пользователя; это логическая связь приложения, не FK. При отсутствии записи применяются пресеты из `access.py`.

| Колонка | Тип PostgreSQL | NULL | Ключи, связь и заполнение |
|---|---|---|---|
| `code` | varchar(32) | нет | PK |
| `name` | varchar(100) | нет | — |
| `permissions` | jsonb | нет | default: `list` |
| `version` | integer ≥ 0 | нет | default: `0` |

### `herd_accessrole`

Дополнительные роли: название и список кодов разрешений. Права хранятся как JSON-список, допустимые коды проверяются по каталогу `access.py`.

| Колонка | Тип PostgreSQL | NULL | Ключи, связь и заполнение |
|---|---|---|---|
| `id` | bigint identity | нет | PK |
| `name` | varchar(100) | нет | UNIQUE |
| `permissions` | jsonb | нет | default: `list` |
| `version` | integer ≥ 0 | нет | default: `1` |

### `herd_accessprofile`

Профиль доступа сотрудника: выбранная дополнительная роль и индивидуальные разрешения/запреты в `overrides`. Базовая роль берётся из группы пользователя; дополнительная — через `custom_role_id`. Эффективные права вычисляет сервер, а не клиент.

| Колонка | Тип PostgreSQL | NULL | Ключи, связь и заполнение |
|---|---|---|---|
| `id` | bigint identity | нет | PK |
| `user_id` | integer | нет | UNIQUE; → `auth_user.id`, CASCADE |
| `overrides` | jsonb | нет | default: `dict` |
| `version` | integer ≥ 0 | нет | default: `1` |
| `custom_role_id` | bigint | да | INDEX; → `herd_accessrole.id`, PROTECT |

### `herd_mergerecord`

Подтверждённое объединение карточек: источник, целевая карточка, замечание, автор и причина. Снимки `before`, `choices`, `undo_data`, `after_state` позволяют объяснить решение и проверить безопасную отмену. `moved_events` — число перемещённых событий в момент операции.

| Колонка | Тип PostgreSQL | NULL | Ключи, связь и заполнение |
|---|---|---|---|
| `id` | bigint identity | нет | PK |
| `source_id` | uuid | нет | INDEX; → `herd_animal.id`, PROTECT |
| `target_id` | uuid | нет | INDEX; → `herd_animal.id`, PROTECT |
| `user_id` | integer | да | INDEX; → `auth_user.id`, SET_NULL |
| `issue_id` | bigint | нет | INDEX; → `herd_issue.id`, PROTECT |
| `reason` | text | нет | — |
| `before` | jsonb | нет | — |
| `choices` | jsonb | нет | default: `dict` |
| `moved_events` | integer ≥ 0 | нет | default: `0` |
| `created_at` | timestamptz | нет | default: `auto_now_add` |
| `undo_data` | jsonb | нет | default: `dict` |
| `after_state` | jsonb | нет | default: `dict` |
| `reverted_at` | timestamptz | да | — |
| `reverted_by_id` | integer | да | INDEX; → `auth_user.id`, SET_NULL |
| `revert_reason` | text | нет | — |

Ограничения/индексы модели: UNIQUE `one_active_merge_per_source` (`source`) при `(AND: ('reverted_at__isnull', True))`.

### `herd_eventrevision`

История версий события с состояниями до/после, основанием и автором. Пара `(event_id, version)` уникальна; исправление создаёт новую версию вместо потери прошлого.

| Колонка | Тип PostgreSQL | NULL | Ключи, связь и заполнение |
|---|---|---|---|
| `id` | bigint identity | нет | PK |
| `event_id` | uuid | нет | INDEX; → `herd_event.id`, PROTECT |
| `version` | integer ≥ 0 | нет | — |
| `action` | varchar(20) | нет | — |
| `before` | jsonb | нет | — |
| `after` | jsonb | нет | — |
| `reason` | text | нет | — |
| `user_id` | integer | да | INDEX; → `auth_user.id`, SET_NULL |
| `created_at` | timestamptz | нет | default: `auto_now_add` |

Ограничения/индексы модели: UNIQUE `event_revision_version` (`event`, `version`) при `None`.

### `herd_worktask`

Работа по животному: название, вид, срок, приоритет, статус, исполнитель и создатель. `description` — подробности, `outcome` — результат. `source_event_id` и `source_key` связывают задачу с подсказкой, `completion_event_id` — с событием выполнения. Непустой `source_key` исключает повторное создание задачи по одному сигналу.

| Колонка | Тип PostgreSQL | NULL | Ключи, связь и заполнение |
|---|---|---|---|
| `id` | bigint identity | нет | PK |
| `animal_id` | uuid | нет | INDEX; → `herd_animal.id`, PROTECT |
| `title` | varchar(180) | нет | — |
| `category` | varchar(24) | нет | default: `general` |
| `due_date` | date | нет | INDEX |
| `priority` | varchar(12) | нет | default: `normal` |
| `status` | varchar(16) | нет | INDEX; default: `open` |
| `assignee_id` | integer | да | INDEX; → `auth_user.id`, PROTECT |
| `created_by_id` | integer | нет | INDEX; → `auth_user.id`, PROTECT |
| `source_event_id` | uuid | да | INDEX; → `herd_event.id`, PROTECT |
| `completion_event_id` | uuid | да | INDEX; → `herd_event.id`, PROTECT |
| `source_key` | varchar(150) | нет | — |
| `description` | text | нет | — |
| `outcome` | text | нет | — |
| `completed_at` | timestamptz | да | — |
| `completed_by_id` | integer | да | INDEX; → `auth_user.id`, PROTECT |
| `version` | integer ≥ 0 | нет | default: `1` |
| `created_at` | timestamptz | нет | default: `auto_now_add` |
| `updated_at` | timestamptz | нет | default: `auto_now` |

Ограничения/индексы модели: INDEX `herd_workta_assigne_600afc_idx` (`assignee`, `status`, `due_date`); UNIQUE `one_task_per_signal` (`source_key`) при `(NOT (AND: ('source_key', '')))`.

### `herd_farmrules`

Настройки производственных подсказок. Приложение использует запись `id=1`; JSON `values` содержит переопределения порогов из `insights.py`. Идентификатор по умолчанию 1 не является ограничением CHECK на единственную строку.

| Колонка | Тип PostgreSQL | NULL | Ключи, связь и заполнение |
|---|---|---|---|
| `id` | smallint ≥ 0 | нет | PK; default: `1` |
| `values` | jsonb | нет | default: `dict` |
| `version` | integer ≥ 0 | нет | default: `1` |
| `updated_by_id` | integer | да | INDEX; → `auth_user.id`, PROTECT |
| `updated_at` | timestamptz | нет | default: `auto_now` |

## Каталог служебных таблиц

### `auth_permission`

Стандартный каталог разрешений Django. Прикладные права «Стадо» вычисляются отдельно через `access.py`, JSON ролей и индивидуальные overrides; стандартные permissions не подменяют этот механизм.

| Колонка | Тип PostgreSQL | NULL | Ключи, связь и заполнение |
|---|---|---|---|
| `id` | integer identity | нет | PK |
| `name` | varchar(255) | нет | — |
| `content_type_id` | integer | нет | INDEX; → `django_content_type.id`, CASCADE |
| `codename` | varchar(100) | нет | — |

Ограничения/индексы модели: UNIQUE (`content_type`, `codename`).

### `auth_group_permissions`

Стандартная M:N-связь групп и разрешений Django.

| Колонка | Тип PostgreSQL | NULL | Ключи, связь и заполнение |
|---|---|---|---|
| `id` | integer identity | нет | PK |
| `group_id` | integer | нет | INDEX; → `auth_group.id`, CASCADE |
| `permission_id` | integer | нет | INDEX; → `auth_permission.id`, CASCADE |

Ограничения/индексы модели: UNIQUE (`group`, `permission`).

### `auth_group`

Базовые группы Django: `admin`, `zootechnician`, `veterinarian`, `operator`, `manager`. Код группы выбирает базовую роль приложения; одно совпадение имени `admin` не даёт права главного администратора без `is_superuser`.

| Колонка | Тип PostgreSQL | NULL | Ключи, связь и заполнение |
|---|---|---|---|
| `id` | integer identity | нет | PK |
| `name` | varchar(150) | нет | UNIQUE |

### `auth_user_groups`

Промежуточная таблица связи сотрудников и базовых групп Django.

| Колонка | Тип PostgreSQL | NULL | Ключи, связь и заполнение |
|---|---|---|---|
| `id` | integer identity | нет | PK |
| `user_id` | integer | нет | INDEX; → `auth_user.id`, CASCADE |
| `group_id` | integer | нет | INDEX; → `auth_group.id`, CASCADE |

Ограничения/индексы модели: UNIQUE (`user`, `group`).

### `auth_user_user_permissions`

Стандартная M:N-связь пользователей и разрешений Django.

| Колонка | Тип PostgreSQL | NULL | Ключи, связь и заполнение |
|---|---|---|---|
| `id` | integer identity | нет | PK |
| `user_id` | integer | нет | INDEX; → `auth_user.id`, CASCADE |
| `permission_id` | integer | нет | INDEX; → `auth_permission.id`, CASCADE |

Ограничения/индексы модели: UNIQUE (`user`, `permission`).

### `auth_user`

Стандартная учётная запись Django. `password` — хеш, не открытый пароль. ФИО приложение сохраняет в `first_name` (полностью), `last_name` оставляет пустым; выдача использует `get_full_name()`. `is_active` управляет входом. Главный администратор определяется сервером через `is_superuser`.

| Колонка | Тип PostgreSQL | NULL | Ключи, связь и заполнение |
|---|---|---|---|
| `id` | integer identity | нет | PK |
| `password` | varchar(128) | нет | — |
| `last_login` | timestamptz | да | — |
| `is_superuser` | boolean | нет | default: `False` |
| `username` | varchar(150) | нет | UNIQUE |
| `first_name` | varchar(150) | нет | — |
| `last_name` | varchar(150) | нет | — |
| `email` | varchar(254) | нет | — |
| `is_staff` | boolean | нет | default: `False` |
| `is_active` | boolean | нет | default: `True` |
| `date_joined` | timestamptz | нет | default: `now` |

### `django_content_type`

Стандартный каталог моделей Django, используемый системой auth permissions.

| Колонка | Тип PostgreSQL | NULL | Ключи, связь и заполнение |
|---|---|---|---|
| `id` | integer identity | нет | PK |
| `app_label` | varchar(100) | нет | — |
| `model` | varchar(100) | нет | — |

Ограничения/индексы модели: UNIQUE (`app_label`, `model`).

### `django_session`

Серверные сессии Django: ключ, сериализованные данные и срок действия. В браузере хранится cookie с идентификатором сессии.

| Колонка | Тип PostgreSQL | NULL | Ключи, связь и заполнение |
|---|---|---|---|
| `session_key` | varchar(40) | нет | PK |
| `session_data` | text | нет | — |
| `expire_date` | timestamptz | нет | INDEX |

### `django_migrations`

Служебная история применённых миграций: приложение, имя миграции и время применения.

| Колонка | Тип PostgreSQL | NULL | Ключи, связь и заполнение |
|---|---|---|---|
| `id` | bigint identity | нет | PK |
| `app` | varchar(255) | нет | — |
| `name` | varchar(255) | нет | — |
| `applied` | timestamptz | нет | default: `now` |

## Источники суммарных показателей

| Показатель интерфейса | Таблица и расчёт |
|---|---|
| Карточки в реестре | COUNT(`herd_animal`) при `merged_into_id IS NULL`; выбывшие включены |
| Активные карточки | Те же карточки со статусом «в стаде», без учёта регистра |
| События в истории | COUNT(`herd_event`) при `voided_at IS NULL` |
| Связанные события, % | ROUND((все неаннулированные − неаннулированные без `animal_id`) / все неаннулированные × 100); для пустого журнала 0 |
| Вопросы к данным на рабочем столе | COUNT(`herd_issue`) со статусом `open` |
| Распределение по группам | COUNT активных неархивных `herd_animal` по `group`; длина полосы относительно самой большой группы |
| В работе / мои / просрочено / без ответственного | `herd_worktask` со статусом `open` или `progress`; дополнительно текущий `assignee_id` / `due_date < сегодня` / `assignee_id IS NULL` |
| Средний контрольный удой | Среднее пригодных числовых `payload.milk_kg` в событиях дойки выбранной лактации; не полный надой лактации |
| Изменение удоя в контроле | (предыдущее − текущее) / предыдущее × 100, до 0,1%; только сопоставимые события одной известной лактации и допустимого интервала |
| Итоги в истории загрузок | Снимок `herd_importbatch.report`, рассчитанный при переносе; дальнейшие изменения базы его не пересчитывают |

Основные реализации: [api.py](backend/herd/api.py), [operations.py](backend/herd/operations.py), [insights.py](backend/herd/insights.py), [importer.py](backend/herd/importer.py). При изменении формулы нужно обновлять её серверную реализацию, объяснение в интерфейсе и этот раздел.

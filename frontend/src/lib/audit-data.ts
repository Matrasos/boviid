export type AuditValue =
  null | boolean | number | string | AuditValue[] | AuditRecord;
export type AuditRecord = { [key: string]: AuditValue };

export const isRecord = (value: unknown): value is AuditRecord =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const kinds: Record<string, string> = {
  milk: "Контрольная дойка",
  treatment: "Лечение",
  vet: "Ветмероприятие",
  calving: "Отёл",
  insemination: "Осеменение",
  movement: "Перемещение",
  departure: "Выбытие",
};
const rights: Record<string, string> = {
  "overview.view": "Просмотр рабочего стола",
  "animals.view": "Просмотр животных и паспортов",
  "events.view": "Просмотр истории событий",
  "issues.view": "Просмотр проверки данных",
  "holds.view": "Просмотр контроля молока",
  "animals.create": "Добавление животных",
  "animals.edit": "Изменение паспортов",
  "events.edit": "Исправление событий",
  "events.void": "Аннулирование и восстановление событий",
  "calves.create": "Регистрация телят",
  "issues.flag": "Отметка спорных данных и комментарии",
  "holds.manage": "Подтверждение дозы и допуска молока",
  "audit.view": "Просмотр истории действий",
  export: "Выгрузка реестра",
  "tasks.view": "Просмотр плана работ",
  "tasks.manage": "Создание и назначение задач",
  "tasks.complete": "Выполнение назначенных задач",
  "insights.view": "Просмотр производственного контроля",
  "passport.export": "Печать паспорта",
  "users.manage": "Управление сотрудниками и ролями",
  "issues.resolve": "Решение спорных данных",
  "imports.manage": "Управление исходными данными",
  "operations.configure": "Настройка производственного контроля",
  ...Object.fromEntries(
    Object.entries(kinds).map(([key, label]) => [
      `events.${key}`,
      `Внесение: ${label.toLowerCase()}`,
    ]),
  ),
};
const labels: Record<string, string> = {
  value: "Значение",
  bull: "Бык",
  sexed: "Сексированное семя",
  technician: "Техник",
  detection: "Выявление охоты",
  ultrasound_date: "Дата УЗИ",
  ultrasound_result: "Результат УЗИ",
  lactation: "Номер лактации",
  course: "Ход отёла",
  calf_sex: "Пол телёнка",
  weight: "Вес, кг",
  calf_inventory: "Номер телёнка",
  milk_kg: "Удой, кг/сут.",
  dim: "День лактации",
  route: "Способ введения",
  course_days: "Курс, дней",
  vet: "Ветврач",
  departure_type: "Вид выбытия",
  act: "Номер акта",
  before: "До изменения",
  after: "После изменения",
  id: "ID",
  version: "Версия",
  inventory: "Инвентарный номер",
  inj: "Бирка (ИНЖ)",
  name: "Название / кличка",
  birth_date: "Дата рождения",
  sex: "Пол",
  breed: "Порода",
  group: "Группа",
  status: "Статус",
  origin: "Происхождение",
  mother_id: "ID матери",
  father_id: "ID отца",
  role: "Код роли",
  role_name: "Роль",
  previous_role: "Предыдущая учётная запись",
  role_id: "ID роли",
  role_code: "Код роли",
  username: "Логин",
  full_name: "ФИО",
  is_active: "Вход в приложение",
  staff_id: "ID сотрудника",
  permissions: "Права доступа",
  overrides: "Индивидуальные права",
  write_kinds: "Доступные виды событий",
  password_changed: "Пароль изменён",
  reason: "Основание",
  note: "Комментарий",
  title: "Название",
  due_date: "Срок выполнения",
  assignee: "Ответственный",
  assignee_id: "ID ответственного",
  category: "Категория",
  priority: "Приоритет",
  description: "Подробности",
  outcome: "Результат",
  completed_by: "Выполнил",
  completed_at: "Время выполнения",
  completion_event_id: "ID подтверждающего события",
  created_by: "Создал",
  created_at: "Время создания",
  updated_at: "Время изменения",
  task_id: "Номер задачи",
  event_id: "ID события",
  issue_id: "Номер замечания",
  animal_id: "ID животного",
  animal_label: "Животное",
  date: "Дата события",
  kind: "Вид события",
  payload: "Данные события",
  source: "Источник",
  source_event_id: "ID исходного события",
  source_sheet: "Лист Excel",
  source_row: "Строка Excel",
  source_date: "Дата исходной записи",
  hold: "Ограничение по молоку",
  last_dose: "Последняя доза",
  days: "Срок ожидания, дней",
  released_at: "Время допуска",
  released_by: "Допуск подтвердил",
  release_note: "Основание допуска",
  voided_at: "Время аннулирования",
  void_reason: "Причина аннулирования",
  moved_events: "Перенесено событий",
  merge_id: "ID объединения",
  target_id: "ID основной карточки",
  source_id: "ID объединённой карточки",
  choices: "Выбранные значения",
  candidates: "Кандидаты на связь",
  batch: "ID загрузки",
  report: "Отчёт загрузки",
  rows: "Исходных строк",
  as_of: "Данные на дату",
  events: "Событий",
  animals: "Карточек животных",
  issues: "Вопросов к данным",
  sheets: "Листы Excel",
  linked_events: "Связанных событий",
  unlinked_events: "Событий без связи",
  issue_categories: "Категории замечаний",
  ultrasound_days: "Контроль УЗИ, дней",
  gestation_days: "Ориентир срока стельности, дней",
  precalving_days: "Подготовка до отёла, дней",
  milk_gap_days: "Интервал дойки, дней",
  milk_drop_percent: "Снижение удоя, %",
  scc_attention: "Соматические клетки, тыс./мл",
  yield_kg: "Удой, кг/сут.",
  fat: "Жир, %",
  protein: "Белок, %",
  scc: "Соматические клетки, тыс./мл",
  lactation_day: "День лактации",
  diagnosis: "Диагноз",
  drug: "Препарат / метод",
  dose: "Доза",
  withdrawal_days: "Ожидание по молоку, дней",
  procedure: "Мероприятие",
  result: "Результат",
  series: "Серия",
  bull_code: "Код быка",
  method: "Метод",
  from_group: "Откуда",
  to_group: "Куда",
};

export const auditLabel = (key: string) => rights[key] || labels[key] || key;

export function auditText(value: AuditValue | undefined, key: string): string {
  if (value === null || value === undefined || value === "")
    return "Не указано";
  if (typeof value === "boolean") return value ? "Да" : "Нет";
  if (typeof value === "number") return value.toLocaleString("ru-RU");
  if (typeof value !== "string") return "";
  if (key === "permissions") return auditLabel(value);
  if (key === "kind" || key === "write_kinds") return kinds[value] || value;
  if (key === "category")
    return (
      (
        {
          general: "Уточнение данных",
          reproduction: "Воспроизводство",
          calving: "Родильное отделение",
          milk: "Контрольная дойка / лаборатория",
          vet: "Ветеринарная работа",
          movement: "Перемещение",
          documents: "Документы / выбытие",
          identity: "Идентификация",
          link: "Связь события",
          parent: "Происхождение",
          calf: "Учёт телят",
          data: "Данные паспорта",
        } as Record<string, string>
      )[value] || value
    );
  if (key === "priority")
    return (
      (
        { normal: "Обычный", high: "Высокий", urgent: "Срочный" } as Record<
          string,
          string
        >
      )[value] || value
    );
  if (key === "sex")
    return (
      ({ female: "Самка", male: "Самец" } as Record<string, string>)[value] ||
      value
    );
  if (key === "status")
    return (
      (
        {
          open: "Открыта",
          in_progress: "В работе",
          completed: "Выполнена",
          cancelled: "Отменена",
          deferred: "Отложена",
          resolved: "Решено",
        } as Record<string, string>
      )[value] || value
    );
  if (/^\d{4}-\d{2}-\d{2}$/.test(value))
    return value.split("-").reverse().join(".");
  if (/^\d{4}-\d{2}-\d{2}T/.test(value) && !Number.isNaN(Date.parse(value)))
    return new Date(value).toLocaleString("ru-RU", {
      timeZone: "Asia/Qyzylorda",
    });
  return value;
}

export type AuditChange = {
  path: string[];
  before?: AuditValue;
  after?: AuditValue;
};
const equal = (
  a: AuditValue | undefined,
  b: AuditValue | undefined,
): boolean => {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b))
    return a.length === b.length && a.every((v, i) => equal(v, b[i]));
  if (isRecord(a) && isRecord(b))
    return (
      Object.keys(a).length === Object.keys(b).length &&
      Object.keys(a).every((k) => Object.hasOwn(b, k) && equal(a[k], b[k]))
    );
  return false;
};

// Compare both key sets: a removed value is an audit change too.
export function auditChanges(
  before: AuditRecord,
  after: AuditRecord,
  path: string[] = [],
): AuditChange[] {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].flatMap(
    (key) => {
      if (path.length === 0 && ["id", "version"].includes(key)) return [];
      if (
        path.length === 0 &&
        key === "role" &&
        (before.role_name || after.role_name)
      )
        return [];
      const a = before[key],
        b = after[key],
        next = [...path, key];
      if (equal(a, b)) return [];
      if (key === "permissions" && Array.isArray(a) && Array.isArray(b)) {
        return [...new Set([...a, ...b])]
          .filter(
            (v) => typeof v === "string" && a.includes(v) !== b.includes(v),
          )
          .map((v) => ({
            path: [...next, String(v)],
            before: a.includes(v),
            after: b.includes(v),
          }));
      }
      if (
        (isRecord(a) || a == null) &&
        (isRecord(b) || b == null) &&
        (isRecord(a) || isRecord(b))
      ) {
        const changes = auditChanges(
          isRecord(a) ? a : {},
          isRecord(b) ? b : {},
          next,
        );
        if (changes.length) return changes;
      }
      return [{ path: next, before: a, after: b }];
    },
  );
}

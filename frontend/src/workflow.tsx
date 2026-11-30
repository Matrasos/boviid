import { useState, useEffect } from "react";
import {
  ArrowUpRight,
  Search,
  Merge,
  MessageSquare,
  ShieldAlert,
} from "lucide-react";
import type { Animal, Issue, Page, User } from "./types";
import { useData, post, message, day, fmt } from "./api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import {
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
} from "@/components/ui/table";
import { Window, TextField, ErrorMessage, can } from "@/components/workflow-ui";

export const animalLabel = (a: Animal) => a.inj || `Инв. № ${a.inventory}`;
export function AnimalPicker({
  onChoose,
  exclude,
  label = "Найти животное по бирке",
  placeholder = "Бирка (ИНЖ), инвентарный номер или кличка",
}: {
  onChoose: (a: Animal) => void;
  exclude?: string;
  label?: string;
  placeholder?: string;
}) {
  const [q, setQ] = useState(""),
    [search, setSearch] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSearch(q), 250);
    return () => clearTimeout(timer);
  }, [q]);
  const { data, loading, error } = useData<Page<Animal>>(
    "/animals/?q=" + encodeURIComponent(search),
  );
  return (
    <div className="animal-picker">
      <label className="search">
        <Search size={18} />
        <Input
          aria-label={label}
          placeholder={placeholder}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </label>
      <ErrorMessage text={error} />
      {q && (
        <div className="picker-results">
          {loading || q !== search ? (
            <p role="status">Ищем животное…</p>
          ) : (
            data?.results
              .filter((a) => a.id !== exclude)
              .slice(0, 8)
              .map((a) => (
                <button type="button" key={a.id} onClick={() => onChoose(a)}>
                  <strong>{animalLabel(a)}</strong>
                  <span>
                    Инв. № {a.inventory} · {a.name || "Без клички"} ·{" "}
                    {day(a.birth_date)}
                  </span>
                  <span>
                    {a.status}
                    {a.needs_review && " · есть вопросы к данным"}
                  </span>
                </button>
              ))
          )}
          {!loading && !data?.results.length && (
            <p>
              Животное не найдено. Проверьте номер бирки или попробуйте прежний
              номер.
            </p>
          )}
          {(data?.count || 0) > 8 && (
            <p className="small muted">
              Найдено {data?.count}. Уточните номер для более точного поиска.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
export function ReportIssue({
  animal,
  onClose,
  onSave,
}: {
  animal: Animal;
  onClose: () => void;
  onSave: () => void;
}) {
  const [other, setOther] = useState<Animal | null>(null),
    [note, setNote] = useState(""),
    [duplicate, setDuplicate] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await post("/issues/", {
        animal_id: animal.id,
        other_id: duplicate ? other?.id : null,
        note,
      });
      onSave();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Window
      title="Отметить проблему"
      description={`Бирка ${animalLabel(animal)}. Администратор увидит замечание в разделе проверки данных.`}
      onClose={onClose}
    >
      <form onSubmit={save}>
        <label className="field">
          Что нужно проверить
          <NativeSelect
            aria-label="Вид проблемы"
            value={duplicate ? "duplicate" : "data"}
            onChange={(e) => setDuplicate(e.target.value === "duplicate")}
          >
            <NativeSelectOption value="data">
              Неполные или неверные данные
            </NativeSelectOption>
            <NativeSelectOption value="duplicate">
              Возможно, есть вторая карточка этой коровы
            </NativeSelectOption>
          </NativeSelect>
        </label>
        {duplicate && (
          <>
            <AnimalPicker
              exclude={animal.id}
              onChoose={setOther}
              label="Найти вторую карточку"
            />
            {other && (
              <p className="notice">
                Вторая карточка: {animalLabel(other)} · инв. № {other.inventory}
              </p>
            )}
          </>
        )}
        <TextField
          name="problem-note"
          label="Что обнаружили и что нужно уточнить"
          value={note}
          onChange={setNote}
          required
          minLength={8}
          maxLength={4000}
        />
        <ErrorMessage text={error} />
        <div className="modal-actions">
          <Button variant="outline" type="button" onClick={onClose}>
            Отмена
          </Button>
          <Button disabled={busy || (duplicate && !other)}>
            <ShieldAlert size={16} />
            {busy ? "Отправляем…" : "Отправить на проверку"}
          </Button>
        </div>
      </form>
    </Window>
  );
}
const mergeLabels: Record<string, string> = {
  inventory: "Инвентарный номер",
  inj: "Бирка (ИНЖ)",
  name: "Кличка",
  birth_date: "Дата рождения",
  sex: "Пол",
  breed: "Порода",
  group: "Группа",
  status: "Статус",
  origin: "Происхождение",
  mother_id: "Мать",
  father_id: "Отец",
};
function fieldValue(a: Animal, key: string) {
  if (key === "mother_id") return a.mother_label || "Не указана";
  if (key === "father_id") return a.father_label || "Не указан";
  const v = (a as unknown as Record<string, unknown>)[key];
  return key === "birth_date"
    ? day(v as string)
    : key === "sex"
      ? ["female", "Ж", "ж", "тёлка"].includes(String(v))
        ? "Самка"
        : "Самец"
      : fmt(v);
}
export function ReviewIssue({
  issue: i,
  user,
  onClose,
  onSave,
}: {
  issue: Issue;
  user: User;
  onClose: () => void;
  onSave: () => void;
}) {
  const [chosen, setChosen] = useState<Animal | null>(null),
    [targetId, setTargetId] = useState(i.candidates[0]?.id || ""),
    [sourceId, setSourceId] = useState(i.candidates[1]?.id || ""),
    [fields, setFields] = useState<Record<string, string>>({}),
    [note, setNote] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [merging, setMerging] = useState(false),
    [confirm, setConfirm] = useState(false);
  const chief = can(user, "issues.resolve"),
    active = ["open", "deferred"].includes(i.status);
  const target = i.candidates.find((a) => a.id === targetId),
    source = i.candidates.find((a) => a.id === sourceId);
  const conflicts =
    target && source
      ? Object.keys(mergeLabels).filter(
          (k) => (target as any)[k] !== (source as any)[k],
        )
      : [];
  const ready =
    target &&
    source &&
    target.id !== source.id &&
    conflicts.every((k) => fields[k]) &&
    note.trim().length >= 8;
  async function save(action: string) {
    setBusy(true);
    setError("");
    try {
      await post(`/issues/${i.id}/resolve/`, {
        action,
        animal_id: chosen?.id,
        target_id: targetId,
        source_id: sourceId,
        fields,
        versions: Object.fromEntries(
          i.candidates.map((a) => [a.id, a.version]),
        ),
        note,
        updated_at: i.updated_at,
      });
      onSave();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Window
      title={i.title}
      description="Исходные данные сохраняются. Решения о совпадениях принимает главный администратор."
      onClose={onClose}
    >
      <p>{i.message}</p>
      {i.resolution && (
        <p className="notice">
          Предыдущее решение: {i.resolution}
          {i.resolved_by && ` · ${i.resolved_by}`}
        </p>
      )}
      {i.event && (
        <div className="source-box">
          <strong>
            Событие · {day(i.event.date)} ·{" "}
            {i.event.source_sheet || i.event.author}
          </strong>
          <dl>
            {Object.entries(
              Object.keys(i.event.raw).length ? i.event.raw : i.event.payload,
            ).map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{fmt(v)}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      <div className="review-cards">
        {i.candidates.map((a) => (
          <article key={a.id}>
            <strong>{animalLabel(a)}</strong>
            <p>
              Инв. № {a.inventory} · {a.name || "Без клички"}
            </p>
            <p>
              {day(a.birth_date)} · {fieldValue(a, "sex")} · {a.status}
            </p>
            <a href={`#animals/${a.id}`} onClick={onClose}>
              Открыть паспорт <ArrowUpRight size={14} />
            </a>
            {chief && active && i.category === "link" && (
              <Button
                variant={chosen?.id === a.id ? "default" : "outline"}
                onClick={() => setChosen(a)}
              >
                {chosen?.id === a.id ? "Выбрана" : "Выбрать"}
              </Button>
            )}
          </article>
        ))}
      </div>
      {chief && active && i.category === "link" && (
        <>
          <AnimalPicker
            onChoose={setChosen}
            label="Найти карточку для события"
          />
          {chosen && (
            <p className="notice">Связать с биркой {animalLabel(chosen)}</p>
          )}
        </>
      )}
      {chief &&
        active &&
        i.category === "identity" &&
        i.candidates.length > 1 &&
        !merging && (
          <div className="modal-actions">
            <Button variant="outline" onClick={() => setMerging(true)}>
              <Merge size={16} />
              Сравнить для объединения
            </Button>
          </div>
        )}
      {merging && target && source && (
        <div className="merge-review">
          <h3>Как будет выглядеть общий паспорт</h3>
          <p className="small muted">
            События обеих карточек останутся в истории. Первая карточка станет
            основной; вторая сохранится как источник и будет открывать общий
            паспорт.
          </p>
          <div className="form-grid">
            <label className="field">
              Основная карточка
              <NativeSelect
                aria-label="Основная карточка"
                value={targetId}
                onChange={(e) => {
                  setTargetId(e.target.value);
                  setFields({});
                  setConfirm(false);
                }}
              >
                {i.candidates.map((a) => (
                  <NativeSelectOption key={a.id} value={a.id}>
                    {animalLabel(a)} · инв. {a.inventory}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </label>
            <label className="field">
              Присоединяемая карточка
              <NativeSelect
                aria-label="Присоединяемая карточка"
                value={sourceId}
                onChange={(e) => {
                  setSourceId(e.target.value);
                  setFields({});
                  setConfirm(false);
                }}
              >
                {i.candidates.map((a) => (
                  <NativeSelectOption key={a.id} value={a.id}>
                    {animalLabel(a)} · инв. {a.inventory}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </label>
          </div>
          {target.id === source.id ? (
            <p className="error">Выберите две разные карточки.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Различие</TableHead>
                  <TableHead>Оставить в общем паспорте</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {conflicts.map((k) => (
                  <TableRow key={k}>
                    <TableCell>{mergeLabels[k]}</TableCell>
                    <TableCell>
                      <NativeSelect
                        aria-label={`Итог: ${mergeLabels[k]}`}
                        value={fields[k] || ""}
                        onChange={(e) => {
                          setFields({ ...fields, [k]: e.target.value });
                          setConfirm(false);
                        }}
                      >
                        <NativeSelectOption value="">
                          Выберите значение
                        </NativeSelectOption>
                        <NativeSelectOption value="target">
                          {fieldValue(target, k)} · основная
                        </NativeSelectOption>
                        <NativeSelectOption value="source">
                          {fieldValue(source, k)} · присоединяемая
                        </NativeSelectOption>
                      </NativeSelect>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          {!conflicts.length && <p>Поля карточек совпадают.</p>}
        </div>
      )}
      {Array.isArray(i.evidence.comments) && (
        <div className="issue-comments">
          {i.evidence.comments.map((x: any, n) => (
            <blockquote key={n}>
              <p>{x.text}</p>
              <small>
                {x.username} · {new Date(x.date).toLocaleString("ru-RU")}
              </small>
            </blockquote>
          ))}
        </div>
      )}
      {(chief || can(user, "issues.flag")) && (
        <>
          <TextField
            name="review-note"
            label={
              chief
                ? "Основание решения / комментарий"
                : "Комментарий к замечанию"
            }
            value={note}
            onChange={(v) => {
              setNote(v);
              setConfirm(false);
            }}
            minLength={8}
            maxLength={4000}
            required
          />
          <ErrorMessage text={error} />
          {confirm && (
            <div className="notice">
              <strong>Подтверждаете, что это одно животное?</strong>
              <p>
                Все события перейдут в паспорт{" "}
                {target &&
                  (fields.inj === "source" && source ? source.inj : target.inj)}
                . Выбранные значения заменят текущие. Исходные карточки и
                решение сохранятся. Автоматического отменяющего объединение
                действия нет.
              </p>
            </div>
          )}
          <div className="modal-actions flex-wrap">
            <Button
              variant="outline"
              disabled={busy || note.trim().length < 8}
              onClick={() => save("comment")}
            >
              <MessageSquare size={15} />
              Комментарий
            </Button>
            {chief && active && (
              <>
                <Button
                  variant="outline"
                  disabled={busy || note.trim().length < 8}
                  onClick={() => save("defer")}
                >
                  Отложить
                </Button>
                {i.category === "link" && (
                  <Button
                    disabled={busy || !chosen || note.trim().length < 8}
                    onClick={() => save("link")}
                  >
                    Подтвердить связь
                  </Button>
                )}
                {i.category === "identity" &&
                  i.candidates.length > 1 &&
                  !merging && (
                    <Button
                      disabled={busy || note.trim().length < 8}
                      onClick={() => save("different")}
                    >
                      Это разные животные
                    </Button>
                  )}
                {((i.category !== "identity" && i.category !== "link") ||
                  (i.category === "identity" && i.candidates.length < 2)) && (
                  <Button
                    disabled={busy || note.trim().length < 8}
                    onClick={() => save("resolve")}
                  >
                    Данные проверены
                  </Button>
                )}
                {merging && (
                  <Button
                    disabled={busy || !ready}
                    onClick={() => (confirm ? save("merge") : setConfirm(true))}
                  >
                    {busy
                      ? "Объединяем…"
                      : confirm
                        ? "Подтвердить объединение"
                        : "Проверить объединение"}
                  </Button>
                )}
              </>
            )}
            {chief && !active && (
              <Button
                disabled={busy || note.trim().length < 8}
                onClick={() => save("reopen")}
              >
                Вернуть на проверку
              </Button>
            )}
          </div>
        </>
      )}
    </Window>
  );
}

export const actionLabels: Record<string, string> = {
  "task.created": "Создана задача",
  "task.edit": "Изменена задача",
  "task.start": "Задача взята в работу",
  "task.complete": "Задача выполнена",
  "task.cancel": "Задача отменена",
  "task.reopen": "Задача возвращена в работу",
  "operations.rules_updated": "Изменены параметры производственного контроля",
  "animal.created": "Добавлено животное",
  "animal.updated": "Изменён паспорт",
  "animal.merged": "Объединены карточки",
  "event.created": "Добавлено событие",
  "event.updated": "Исправлено событие",
  "event.voided": "Аннулировано событие",
  "event.restored": "Восстановлено событие",
  "calf.created": "Зарегистрирован телёнок",
  "animal.merge_reverted": "Отменено объединение",
  "import.link_reopened": "Связь перенесена на проверку после аудита",
  "issue.created": "Отмечена проблема",
  "issue.commented": "Добавлен комментарий",
  "issue.linked": "Подтверждена связь события",
  "issue.different": "Подтверждены разные животные",
  "issue.resolved": "Данные проверены",
  "issue.deferred": "Проверка отложена",
  "issue.reopened": "Замечание открыто повторно",
  "hold.dose_confirmed": "Подтверждена последняя доза",
  "hold.released": "Подтверждён допуск молока",
  "user.created": "Создан сотрудник",
  "user.updated": "Изменён доступ сотрудника",
  "role.created": "Создана роль",
  "role.updated": "Изменена роль",
  "session.login": "Вход в приложение",
  "session.logout": "Выход из приложения",
  "import.completed": "Загружены исходные данные",
};
export function AuditDetails({ details }: { details: Record<string, any> }) {
  const before = details.before,
    after = details.after;
  return (
    <>
      {(details.reason || details.note) && (
        <p>{details.reason || details.note}</p>
      )}
      {details.username && (
        <p>
          Сотрудник: <strong>{details.username}</strong>
        </p>
      )}
      {details.moved_events !== undefined && (
        <p>Перенесено событий: {details.moved_events}</p>
      )}
      {before && after && !before.source && (
        <dl>
          {Object.entries(after)
            .filter(
              ([k, v]) =>
                ![
                  "version",
                  "id",
                  "permissions",
                  "overrides",
                  "write_kinds",
                ].includes(k) &&
                JSON.stringify(before[k]) !== JSON.stringify(v),
            )
            .map(([k, v]) => (
              <div key={k}>
                <dt>
                  {mergeLabels[k] ||
                    (
                      {
                        role_name: "Роль",
                        is_active: "Активен",
                        full_name: "Имя",
                        name: "Название",
                        title: "Задача",
                        due_date: "Срок",
                        assignee: "Исполнитель",
                        assignee_id: "ID исполнителя",
                        category: "Вид работы",
                        priority: "Приоритет",
                        description: "Описание",
                        outcome: "Результат",
                        completed_by: "Выполнил",
                        completed_at: "Время выполнения",
                        completion_event_id: "Подтверждающее событие",
                        ultrasound_days: "Контроль УЗИ, дней",
                        gestation_days: "Ориентир срока стельности, дней",
                        precalving_days: "Подготовка до отёла, дней",
                        milk_gap_days: "Интервал дойки, дней",
                        milk_drop_percent: "Снижение удоя, %",
                        scc_attention: "Соматические клетки, тыс./мл",
                      } as Record<string, string>
                    )[k] ||
                    k}
                </dt>
                <dd>
                  {fmt(before[k])} → {fmt(v)}
                </dd>
              </div>
            ))}
        </dl>
      )}
      <details>
        <summary>Полная запись изменения</summary>
        <pre>{JSON.stringify(details, null, 2)}</pre>
      </details>
    </>
  );
}

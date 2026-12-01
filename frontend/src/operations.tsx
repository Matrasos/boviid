import { Pager } from "@/components/pager";
import { PageHeader } from "@/components/page-header";
import { useRef, useState } from "react";
import {
  CalendarDays,
  Plus,
  ArrowUpRight,
  CheckCircle2,
  Clock3,
  Search,
  Tag,
  Layers,
  FileSpreadsheet,
  ClipboardList,
  ShieldAlert,
} from "lucide-react";
import { api, post, useData, message, day, today } from "./api";
import type { User, Page, Event as HerdEvent } from "./types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { AppSelect, AppSelectOption } from "@/components/app-select";
import {
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Window,
  TextField,
  TextareaField,
  ErrorMessage,
  can,
} from "@/components/workflow-ui";
import { AnimalSelect, type AnimalSelection } from "@/components/animal-select";
import { FieldLabel } from "@/components/field-label";
import "./operations.css";

type AnimalRef = AnimalSelection;
type Task = {
  id: number;
  animal_id: string;
  animal_label: string;
  title: string;
  category: string;
  due_date: string;
  priority: string;
  status: string;
  assignee_id: number | null;
  assignee: string;
  description: string;
  outcome: string;
  version: number;
  overdue: boolean;
  completion_event_voided: boolean;
  completion_event_id: string | null;
  source_event_id: string | null;
  created_by: string;
  completed_by: string | null;
};
type Signal = {
  key: string;
  section: string;
  kind: string;
  title: string;
  due_date: string;
  animal_id: string;
  animal_label: string;
  inventory: string;
  group: string;
  needs_review: boolean;
  source_event_id: string | null;
  source_date: string | null;
  source_sheet: string;
  source_row: number | null;
  why: string;
  category: string;
  task: { id: number; status: string } | null;
};
type Directory = {
  people: {
    id: number;
    name: string;
    full_name: string;
    username: string;
    role_name: string;
  }[];
  categories: Record<string, string>;
};
const statusNames: Record<string, string> = {
  open: "Запланировано",
  progress: "В работе",
  done: "Выполнено",
  cancelled: "Отменено",
};
const eventNames: Record<string, string> = {
  calving: "Отёл",
  insemination: "Осеменение",
  milk: "Дойка",
  vet: "Ветмероприятие",
  treatment: "Лечение",
  movement: "Перемещение",
  departure: "Выбытие",
};
export function TaskForm({
  animal: initial,
  task,
  signal,
  onClose,
}: {
  animal?: AnimalRef;
  task?: Task;
  signal?: Signal;
  onClose: () => void;
}) {
  const [animal, setAnimal] = useState<AnimalRef | null>(
    initial ||
      (task
        ? {
            id: task.animal_id,
            inj: "",
            inventory: "",
            label: task.animal_label,
          }
        : signal
          ? {
              id: signal.animal_id,
              inj:
                signal.animal_label === signal.inventory
                  ? ""
                  : signal.animal_label,
              inventory: signal.inventory,
            }
          : null),
  );
  const [title, setTitle] = useState(task?.title || signal?.title || ""),
    [due, setDue] = useState(task?.due_date || signal?.due_date || today()),
    [category, setCategory] = useState(
      task?.category || signal?.category || "general",
    ),
    [assignee, setAssignee] = useState(String(task?.assignee_id || "")),
    [priority, setPriority] = useState(task?.priority || "normal"),
    [description, setDescription] = useState(
      task?.description || signal?.why || "",
    ),
    [reason, setReason] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const directory = useData<Directory>("/tasks/directory/");
  const titleInput = useRef<HTMLInputElement>(null);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!animal) {
      setError("Выберите животное для задачи.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const body = {
        animal_id: animal.id,
        title,
        due_date: due,
        category,
        assignee_id: assignee ? Number(assignee) : null,
        priority,
        description,
        reason,
        source_key: signal?.key,
        version: task?.version,
        action: "edit",
      };
      if (task)
        await api(`/tasks/${task.id}/`, {
          method: "PATCH",
          body: JSON.stringify(body),
        });
      else await post("/tasks/", body);
      onClose();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Window
      title={task ? "Изменить задачу" : "Новая задача"}
      description="Поручение сотруднику по конкретному животному: что сделать и к какому сроку."
      onClose={onClose}
      onOpenAutoFocus={(event) => {
        if (task || signal) {
          event.preventDefault();
          titleInput.current?.focus();
        }
      }}
    >
      <form className="task-form" onSubmit={save}>
        <AnimalSelect
          value={animal}
          onChange={setAnimal}
          readOnly={!!task || !!signal}
        />
        <TextField
          ref={titleInput}
          name="task-title"
          label="Что нужно сделать"
          value={title}
          onChange={setTitle}
          maxLength={180}
          placeholder="Например, проверить номер бирки"
          required
        />
        <div className="form-grid">
          <TextField
            name="task-due"
            label="Срок выполнения"
            type="date"
            value={due}
            onChange={setDue}
            required
          />
          <div className="field">
            <FieldLabel htmlFor="task-priority" label="Приоритет" />
            <AppSelect
              id="task-priority"
              aria-label="Приоритет"
              value={priority}
              onValueChange={setPriority}
            >
              <AppSelectOption value="normal">Обычный</AppSelectOption>
              <AppSelectOption value="high">Высокий</AppSelectOption>
            </AppSelect>
          </div>
          <div className="field">
            <FieldLabel htmlFor="task-category" label="Вид работы" />
            <AppSelect
              id="task-category"
              aria-label="Вид работы"
              value={category}
              onValueChange={(value) => setCategory(value)}
            >
              {Object.entries(
                directory.data?.categories || { general: "Уточнение данных" },
              ).map(([k, v]) => (
                <AppSelectOption key={k} value={k}>
                  {v}
                </AppSelectOption>
              ))}
            </AppSelect>
          </div>
          <div className="field">
            <FieldLabel htmlFor="task-assignee" label="Ответственный" />
            <AppSelect
              id="task-assignee"
              aria-label="Ответственный"
              value={assignee}
              onValueChange={(value) => setAssignee(value)}
            >
              <AppSelectOption value="">Пока не назначен</AppSelectOption>
              {directory.data?.people.map((p) => (
                <AppSelectOption
                  key={p.id}
                  value={p.id}
                  textValue={p.full_name || "ФИО не указано"}
                >
                  <span
                    className="employee-choice"
                    title={`${p.full_name || "ФИО не указано"} — ${p.role_name}`}
                  >
                    <span>{p.full_name || "ФИО не указано"}</span>
                    <span className="employee-choice-role">{p.role_name}</span>
                  </span>
                </AppSelectOption>
              ))}
            </AppSelect>
          </div>
        </div>
        <TextareaField
          name="task-description"
          label="Подробности и основание"
          value={description}
          onChange={setDescription}
          maxLength={4000}
        />
        {task && (
          <TextareaField
            name="task-edit-reason"
            label="Причина изменения задачи"
            value={reason}
            onChange={setReason}
            minLength={8}
            maxLength={4000}
            required
          />
        )}
        <ErrorMessage text={error || directory.error} />
        <div className="modal-actions">
          <Button type="button" variant="outline" onClick={onClose}>
            Отмена
          </Button>
          <Button disabled={busy || !directory.data || !animal}>
            {busy ? "Сохраняем…" : task ? "Сохранить задачу" : "Создать задачу"}
          </Button>
        </div>
      </form>
    </Window>
  );
}
function EventChoice({
  animal,
  value,
  onChange,
}: {
  animal: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const { data, error } = useData<Page<HerdEvent>>(`/events/?animal=${animal}`);
  return (
    <>
      <label className="field">
        Связать с недавним событием
        <AppSelect
          aria-label="Событие, подтверждающее выполнение"
          value={value}
          onValueChange={(value) => onChange(value)}
        >
          <AppSelectOption value="">Без связанного события</AppSelectOption>
          {data?.results.map((e) => (
            <AppSelectOption key={e.id} value={e.id}>
              {day(e.date)} · {eventNames[e.kind]} ·{" "}
              {String(Object.values(e.payload)[0] || "")}
            </AppSelectOption>
          ))}
        </AppSelect>
      </label>
      <ErrorMessage text={error} />
    </>
  );
}
function TaskAction({
  task: t,
  action,
  user,
  onClose,
}: {
  task: Task;
  action: string;
  user: User;
  onClose: () => void;
}) {
  const [reason, setReason] = useState(""),
    [event, setEvent] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const names: Record<string, string> = {
    start: "Взять задачу в работу",
    complete: "Завершить задачу",
    cancel: "Отменить задачу",
    reopen: "Вернуть задачу в работу",
  };
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api(`/tasks/${t.id}/`, {
        method: "PATCH",
        body: JSON.stringify({
          action,
          version: t.version,
          reason,
          completion_event_id: event || null,
        }),
      });
      onClose();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Window
      title={names[action]}
      description={`${t.animal_label} · ${t.title}`}
      onClose={onClose}
    >
      <form onSubmit={save}>
        {action === "complete" && (
          <p className="notice">
            Если процедура проведена, сначала внесите событие в паспорт и
            укажите его здесь. Закрытие задачи само по себе не подтверждает
            осмотр, прививку или отёл.
          </p>
        )}
        <TextareaField
          name="task-result"
          label="Результат или основание"
          value={reason}
          onChange={setReason}
          minLength={8}
          maxLength={4000}
          required
        />
        {action === "complete" && can(user, "events.view") && (
          <EventChoice animal={t.animal_id} value={event} onChange={setEvent} />
        )}
        <ErrorMessage text={error} />
        <div className="modal-actions">
          <Button variant="outline" type="button" onClick={onClose}>
            Назад
          </Button>
          <Button disabled={busy}>
            {busy ? "Сохраняем…" : "Подтвердить действие"}
          </Button>
        </div>
      </form>
    </Window>
  );
}
function TaskList({
  user,
  creating,
  setCreating,
}: {
  user: User;
  creating: boolean;
  setCreating: (value: boolean) => void;
}) {
  const [page, setPage] = useState(1),
    [q, setQ] = useState(
      new URLSearchParams(location.hash.split("?")[1] || "").get("q") || "",
    ),
    [status, setStatus] = useState("active"),
    [mine, setMine] = useState(
      new URLSearchParams(location.hash.split("?")[1] || "").get("mine") ===
        "1",
    ),
    [due, setDue] = useState(() => {
      const value = new URLSearchParams(location.hash.split("?")[1] || "").get(
        "due",
      );
      return value === "today" || value === "overdue" ? value : "";
    }),
    [selected, setSelected] = useState<{ task: Task; action: string } | null>(
      null,
    );
  const animal =
    new URLSearchParams(location.hash.split("?")[1] || "").get("animal") || "";
  const { data, error, loading } = useData<
    Page<Task> & {
      // /tasks/ считает herd_worktask: open + progress; mine — текущий assignee,
      // overdue — срок раньше локальной даты, unassigned — assignee_id IS NULL.
      // Эти итоги по хозяйству не меняются от фильтров списка; count/pages — меняются.
      totals: {
        active: number;
        mine: number;
        overdue: number;
        unassigned: number;
      };
    }
  >(
    "/tasks/?" +
      new URLSearchParams({
        page: String(page),
        q,
        status,
        mine: mine ? "1" : "0",
        due,
        animal,
      }),
  );
  const manager = can(user, "tasks.manage");
  return (
    <>
      <div className="operations-heading">
        <div>
          <h2>Работа на сегодня и ближайшие дни</h2>
          <p>У каждой задачи есть срок, ответственный и результат.</p>
        </div>
      </div>
      {data && (
        <div className="operations-stats">
          <span>
            В работе <b>{data.totals.active}</b>
          </span>
          <span>
            Мои <b>{data.totals.mine}</b>
          </span>
          <span>
            Просрочено <b>{data.totals.overdue}</b>
          </span>
          <span>
            Без ответственного <b>{data.totals.unassigned}</b>
          </span>
        </div>
      )}
      <div className="filters">
        <label className="search">
          <Search size={18} />
          <Input
            aria-label="Поиск задач"
            placeholder="Бирка, задача, исполнитель"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
          />
        </label>
        <AppSelect
          aria-label="Статус задач"
          value={status}
          onValueChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
        >
          {Object.entries({
            active: "Незавершённые",
            all: "Все статусы",
            ...statusNames,
          }).map(([k, v]) => (
            <AppSelectOption key={k} value={k}>
              {v}
            </AppSelectOption>
          ))}
        </AppSelect>
        <AppSelect
          aria-label="Срок задач"
          value={due}
          onValueChange={(value) => {
            setDue(value);
            setPage(1);
          }}
        >
          <AppSelectOption value="">Все сроки</AppSelectOption>
          <AppSelectOption value="today">На сегодня</AppSelectOption>
          <AppSelectOption value="overdue">Просроченные</AppSelectOption>
        </AppSelect>
        <AppSelect
          aria-label="Принадлежность задач"
          value={mine ? "mine" : ""}
          onValueChange={(value) => {
            setMine(value === "mine");
            setPage(1);
          }}
        >
          <AppSelectOption value="">Все задачи</AppSelectOption>
          <AppSelectOption value="mine">Только мои задачи</AppSelectOption>
        </AppSelect>
      </div>
      {animal && (
        <p className="notice">
          Задачи выбранного животного. <a href="#operations">Показать всех</a>
        </p>
      )}
      <ErrorMessage text={error} />
      {loading ? (
        <p role="status">Загружаем план…</p>
      ) : data?.results.length ? (
        data.results.map((t) => {
          const active = ["open", "progress"].includes(t.status),
            work =
              manager ||
              (can(user, "tasks.complete") && t.assignee_id === user.id);
          return (
            <article className="work-task" key={t.id}>
              <div className="operations-heading">
                <div>
                  <a className="text-btn" href={"#animals/" + t.animal_id}>
                    {t.animal_label}
                    <ArrowUpRight size={13} />
                  </a>
                  <h3>{t.title}</h3>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {t.priority === "high" && (
                    <Badge variant="outline">Высокий приоритет</Badge>
                  )}
                  <Badge variant="secondary">{statusNames[t.status]}</Badge>
                  {t.overdue && <Badge variant="destructive">Просрочено</Badge>}
                </div>
              </div>
              <p className="task-meta">
                <CalendarDays size={15} />
                {day(t.due_date)} · {t.assignee} · поставил {t.created_by}
              </p>
              {t.description && (
                <p className="whitespace-pre-wrap">{t.description}</p>
              )}
              {t.outcome && (
                <p className="whitespace-pre-wrap">
                  <b>Результат:</b> {t.outcome}
                  {t.completed_by && ` · ${t.completed_by}`}
                </p>
              )}
              {t.completion_event_voided && (
                <p className="notice">
                  Связанное событие аннулировано. Проверьте результат задачи.
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2 mt-2">
                {active && work && t.status === "open" && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setSelected({ task: t, action: "start" })}
                  >
                    В работу
                  </Button>
                )}
                {active && work && (
                  <Button
                    size="sm"
                    onClick={() => setSelected({ task: t, action: "complete" })}
                  >
                    Выполнено
                  </Button>
                )}
                {active && manager && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setSelected({ task: t, action: "edit" })}
                    >
                      Изменить
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setSelected({ task: t, action: "cancel" })}
                    >
                      Отменить
                    </Button>
                  </>
                )}
                {!active && manager && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setSelected({ task: t, action: "reopen" })}
                  >
                    Вернуть в работу
                  </Button>
                )}
              </div>
            </article>
          );
        })
      ) : (
        <div className="operations-empty">
          <CheckCircle2 />
          <h3>Задач по этому фильтру нет</h3>
          <p>
            Создайте задачу вручную или выберите подсказку во вкладках контроля.
          </p>
        </div>
      )}
      {data && (
        <Pager
          className="operations-pager"
          data={data}
          onChange={setPage}
          loading={loading}
        />
      )}{" "}
      {creating && <TaskForm onClose={() => setCreating(false)} />}{" "}
      {selected &&
        (selected.action === "edit" ? (
          <TaskForm task={selected.task} onClose={() => setSelected(null)} />
        ) : (
          <TaskAction
            {...selected}
            user={user}
            onClose={() => setSelected(null)}
          />
        ))}
    </>
  );
}
type RegisterRow = {
  animal_id: string;
  animal_label: string;
  group: string;
  state?: string;
  insemination_date?: string;
  ultrasound_date?: string;
  ultrasound_result?: string;
  expected_calving?: string;
  date?: string;
  milk_kg?: number;
  previous_kg?: number;
  scc?: number;
  drop_percent: number | null;
  fresh?: boolean;
  comparison_note?: string;
};
type InsightData = Page<Signal> & {
  as_of: string;
  latest_record: string | null;
  summary: Record<string, number>;
  register: RegisterRow[];
  active_females: number;
};
function ControlList({ section, user }: { section: string; user: User }) {
  const [page, setPage] = useState(1),
    [q, setQ] = useState(""),
    [signal, setSignal] = useState<Signal | null>(null),
    [registerPage, setRegisterPage] = useState(1);
  const { data, error, loading } = useData<InsightData>(
    "/operations/insights/?" +
      new URLSearchParams({ section, q, page: String(page) }),
  );
  const repro = section === "reproduction";
  const register =
    data?.register.filter((r) =>
      (r.animal_label + " " + r.group).toLowerCase().includes(q.toLowerCase()),
    ) || [];
  return (
    <>
      <div className="operations-intro">
        <h2>
          {repro
            ? "Воспроизводство и подготовка к отёлам"
            : "Контрольные дойки и лаборатория"}
        </h2>
        <p>
          {repro
            ? "Последнее осеменение, записанный результат УЗИ и расчётный ориентир отёла."
            : "Пропуски измерений, изменение удоя внутри известной лактации и результаты лаборатории."}
        </p>
      </div>
      {data && (
        <div className="notice">
          <span>
            Контроль на <b>{day(data.as_of)}</b>. Последняя запись хозяйства:{" "}
            <b>{day(data.latest_record)}</b>. Подсказки основаны на учёте; перед
            выполнением сверьте состояние животного.{" "}
            {repro
              ? "Расчётная дата не подтверждает стельность и не заменяет осмотр."
              : "Снижение удоя или превышение порога — повод проверить данные, а не готовый диагноз."}
          </span>
        </div>
      )}
      <Input
        aria-label="Поиск подсказок"
        placeholder="Бирка, группа или проблема"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setPage(1);
          setRegisterPage(1);
        }}
      />
      <ErrorMessage text={error} />
      {loading ? (
        <p role="status">Сверяем записи…</p>
      ) : data?.results.length ? (
        data.results.map((s) => (
          <article className="work-task control-signal" key={s.key}>
            <div className="control-signal-heading">
              <h3>{s.title}</h3>
              <span className="control-signal-due">
                <CalendarDays size={16} aria-hidden="true" />
                <span>Срок</span>
                <time dateTime={s.due_date}>{day(s.due_date)}</time>
              </span>
            </div>
            <div className="control-signal-meta">
              <a href={"#animals/" + s.animal_id} className="text-btn">
                <Tag size={16} aria-hidden="true" />
                {s.animal_label === s.inventory ? "Инв. № " : "Бирка "}
                {s.animal_label}
                <ArrowUpRight size={14} aria-hidden="true" />
              </a>
              <span>
                <Layers size={16} aria-hidden="true" />
                {s.group || "Группа не указана"}
              </span>
            </div>
            <p className="control-signal-description">{s.why}</p>
            {s.needs_review && (
              <p className="control-signal-review">
                <ShieldAlert size={16} aria-hidden="true" />В паспорте есть
                спорные сведения — проверьте их перед назначением.
              </p>
            )}
            <div className="control-signal-footer">
              <div className="control-signal-source">
                {s.source_sheet ? (
                  <FileSpreadsheet size={18} aria-hidden="true" />
                ) : (
                  <ClipboardList size={18} aria-hidden="true" />
                )}
                <div>
                  <span>Основание</span>
                  <p>
                    {s.source_date
                      ? `Запись от ${day(s.source_date)}`
                      : "Текущая группа паспорта"}
                  </p>
                  {s.source_sheet && (
                    <span>
                      {s.source_sheet} · строка {s.source_row}
                    </span>
                  )}
                </div>
              </div>
              {s.task ? (
                <Button variant="outline" asChild>
                  <a href={`#operations?animal=${s.animal_id}`}>
                    Задача №{s.task.id} · {statusNames[s.task.status]}
                    <ArrowUpRight size={16} aria-hidden="true" />
                  </a>
                </Button>
              ) : (
                can(user, "tasks.manage") && (
                  <Button variant="outline" onClick={() => setSignal(s)}>
                    <Plus size={16} aria-hidden="true" />
                    Назначить задачу
                  </Button>
                )
              )}
            </div>
          </article>
        ))
      ) : (
        <div className="operations-empty">
          <CheckCircle2 />
          <p>
            Подсказок по этим условиям нет. Это не подтверждает полноту исходных
            сведений.
          </p>
        </div>
      )}
      {data && (
        <Pager
          className="operations-pager"
          data={data}
          onChange={setPage}
          loading={loading}
        />
      )}
      {!!register.length && (
        <details className="operations-register">
          <summary>
            {repro
              ? "Реестр последнего осеменения"
              : "Последние контрольные измерения"}{" "}
            · {register.length}
          </summary>
          <div className="table-wrap">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Животное</TableHead>
                  <TableHead>{repro ? "Осеменение" : "Дойка"}</TableHead>
                  <TableHead>
                    {repro ? "Результат УЗИ" : "Удой / предыдущий"}
                  </TableHead>
                  <TableHead>
                    {repro ? "Расчётный отёл" : "Соматические клетки"}
                  </TableHead>
                  <TableHead>Пояснение</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {register
                  .slice((registerPage - 1) * 30, registerPage * 30)
                  .map((r) => (
                    <TableRow key={r.animal_id}>
                      <TableCell>
                        <a href={"#animals/" + r.animal_id}>{r.animal_label}</a>
                      </TableCell>
                      <TableCell>
                        {day(repro ? r.insemination_date : r.date)}
                      </TableCell>
                      <TableCell>
                        {repro
                          ? r.ultrasound_result || "Нет записи"
                          : `${r.milk_kg ?? "—"} / ${r.previous_kg ?? "—"} кг/сут.`}
                      </TableCell>
                      <TableCell>
                        {repro
                          ? day(r.expected_calving)
                          : `${r.scc ?? "—"} тыс./мл`}
                      </TableCell>
                      <TableCell>
                        {repro ? (
                          r.state
                        ) : (
                          <>
                            {r.fresh ? "" : "Данные устарели. "}
                            {r.comparison_note}
                            {/* herd_event, две дойки одной известной лактации:
                                (предыдущий − текущий) / предыдущий × 100, до 0,1%.
                                Сервер insights.py проверяет даты и допустимый интервал. */}
                            {r.drop_percent !== null &&
                              ` · изменение: ${r.drop_percent > 0 ? "−" : "+"}${Math.abs(r.drop_percent)}%`}
                          </>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          </div>
          <Pager
            className="operations-pager"
            data={{
              page: registerPage,
              pages: Math.max(1, Math.ceil(register.length / 30)),
              count: register.length,
            }}
            onChange={setRegisterPage}
          />
        </details>
      )}
      {signal && <TaskForm signal={signal} onClose={() => setSignal(null)} />}
    </>
  );
}
type RuleData = {
  values: Record<string, number>;
  version: number;
  labels: Record<string, string>;
  bounds: Record<string, [number, number]>;
};
function RulesForm({ data, onClose }: { data: RuleData; onClose: () => void }) {
  const [values, setValues] = useState(data.values),
    [reason, setReason] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api("/operations/rules/", {
        method: "PATCH",
        body: JSON.stringify({ values, version: data.version, reason }),
      });
      onClose();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Window
      title="Настроить контроль хозяйства"
      description="Это параметры отбора записей для проверки и ориентиры планирования. Они не назначают лечение и не подтверждают состояние животных."
      onClose={onClose}
    >
      <form onSubmit={save}>
        <div className="form-grid">
          {Object.entries(values).map(([key, value]) => (
            <TextField
              key={key}
              name={key}
              label={data.labels[key]}
              type="number"
              value={String(value)}
              onChange={(v) => setValues({ ...values, [key]: Number(v) })}
              required
            />
          ))}
        </div>
        <TextareaField
          name="rules-reason"
          label="Основание настройки"
          value={reason}
          onChange={setReason}
          minLength={8}
          required
        />
        <ErrorMessage text={error} />
        <div className="modal-actions">
          <Button type="button" variant="outline" onClick={onClose}>
            Отмена
          </Button>
          <Button disabled={busy}>Сохранить параметры</Button>
        </div>
      </form>
    </Window>
  );
}
function RulePanel() {
  const { data, error } = useData<RuleData>("/operations/rules/");
  const [edit, setEdit] = useState(false);
  return (
    <>
      <h2>Правила контроля</h2>
      <p>
        Начальные параметры — ориентиры прототипа. Установите рабочие значения,
        согласованные со специалистами хозяйства.
      </p>
      <ErrorMessage text={error} />
      {data && (
        <>
          <dl className="rules-list">
            {Object.entries(data.values).map(([k, v]) => (
              <div key={k}>
                <dt>{data.labels[k]}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <Button onClick={() => setEdit(true)}>Изменить параметры</Button>
          {edit && <RulesForm data={data} onClose={() => setEdit(false)} />}
        </>
      )}
    </>
  );
}
export function OperationsPage({ user }: { user: User }) {
  const [activeTab, setActiveTab] = useState("tasks"),
    [creating, setCreating] = useState(false);
  return (
    <>
      <PageHeader title="План и контроль">
        {activeTab === "tasks" && can(user, "tasks.manage") && (
          <Button onClick={() => setCreating(true)}>
            <Plus size={16} />
            Новая задача
          </Button>
        )}
      </PageHeader>
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="operations-tabs justify-start">
          <TabsTrigger value="tasks">План работ</TabsTrigger>
          {can(user, "insights.view") && (
            <>
              <TabsTrigger value="reproduction">Воспроизводство</TabsTrigger>
              <TabsTrigger value="milk">Контроль доек</TabsTrigger>
            </>
          )}
          {can(user, "operations.configure") && (
            <TabsTrigger value="rules">Настройки</TabsTrigger>
          )}
        </TabsList>
        <section className="panel">
          <TabsContent value="tasks" className="task-plan">
            <TaskList
              user={user}
              creating={creating}
              setCreating={setCreating}
            />
          </TabsContent>
          <TabsContent value="reproduction">
            <ControlList section="reproduction" user={user} />
          </TabsContent>
          <TabsContent value="milk">
            <ControlList section="milk" user={user} />
          </TabsContent>
          <TabsContent value="rules">
            <RulePanel />
          </TabsContent>
        </section>
      </Tabs>
    </>
  );
}
export function OperationsSummary() {
  const { data } = useData<
    Page<Task> & {
      totals: { mine: number; overdue: number; unassigned: number };
    }
  >("/tasks/?mine=1");
  return (
    <a href="#operations" className="operations-summary">
      <Clock3 size={20} />
      <span>
        <b>План и контроль</b>
        <small>
          {data
            ? `Мои задачи: ${data.totals.mine} · Просрочено по хозяйству: ${data.totals.overdue} · Без ответственного: ${data.totals.unassigned}`
            : "Открыть задачи и производственные подсказки"}
        </small>
      </span>
      <ArrowUpRight size={18} />
    </a>
  );
}

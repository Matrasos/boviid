import React, { useState, useEffect, useId, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutDashboard,
  Tag,
  ClipboardList,
  ShieldAlert,
  Upload,
  History,
  LogOut,
  Search,
  Plus,
  ArrowUpRight,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  Printer,
  Menu,
  Check,
  AlertCircle,
  Milk,
  FileSpreadsheet,
  LoaderCircle,
  ArrowRight,
  Leaf,
  Pencil,
  CalendarDays,
  Users,
} from "lucide-react";
import { api, post, useData, message, fmt, day, num, today } from "./api";
import type {
  User,
  Animal,
  Event,
  Issue,
  Hold,
  Page,
  Passport,
  Merge,
} from "./types";
import { Button as UiButton } from "@/components/ui/button";
import { Badge as UiBadge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { ThemeProvider } from "@/components/theme-provider";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";
import "@fontsource/golos-text/400.css";
import "@fontsource/golos-text/500.css";
import "@fontsource/golos-text/600.css";
import "./theme.css";
import "./style.css";
import "./workflow.css";
import {
  CalfFields,
  newCalf,
  RegisterCalves,
  ChangeEventStatus,
  EventVersions,
  UndoMergeDialog,
} from "./event-controls";
import type { CalfDraft } from "./event-controls";
import { StaffPage } from "./management";
import { OperationsPage, OperationsSummary, TaskForm } from "./operations";
import {
  AnimalPicker,
  ReportIssue,
  ReviewIssue,
  AuditDetails,
  actionLabels,
} from "./workflow";
import { can, Window } from "@/components/workflow-ui";

const kinds: Record<string, string> = {
  insemination: "Осеменение",
  calving: "Отёл",
  milk: "Контрольная дойка",
  treatment: "Лечение",
  vet: "Ветмероприятие",
  movement: "Перемещение",
  departure: "Выбытие",
};
const categories: Record<string, string> = {
  link: "Связи событий",
  identity: "Идентификация",
  parent: "Происхождение",
  calf: "Учёт телят",
  data: "Данные паспорта",
};
const labels: Record<string, string> = {
  bull: "Бык",
  sexed: "Сексированное семя",
  technician: "Техник",
  detection: "Выявление охоты",
  ultrasound_date: "Дата УЗИ",
  ultrasound_result: "Результат УЗИ",
  lactation: "№ лактации",
  course: "Ход отёла",
  calf_sex: "Пол телёнка",
  weight: "Вес, кг",
  calf_inventory: "Номер телёнка",
  note: "Примечание",
  milk_kg: "Молоко, кг/сут.",
  fat: "Жир, %",
  protein: "Белок, %",
  scc: "Соматические клетки, тыс./мл",
  dim: "День лактации",
  diagnosis: "Диагноз",
  drug: "Препарат / метод",
  dose: "Доза",
  route: "Способ введения",
  course_days: "Курс, дней",
  withdrawal_days: "Ожидание по молоку, дней",
  vet: "Ветврач",
  procedure: "Мероприятие",
  series: "Серия",
  result: "Результат",
  from_group: "Откуда",
  to_group: "Куда",
  reason: "Основание / причина",
  departure_type: "Вид выбытия",
  act: "Номер акта",
  last_dose: "Фактическая последняя доза",
};
const nav = [
  ["overview", "Рабочий стол", LayoutDashboard],
  ["operations", "План и контроль", CalendarDays],
  ["animals", "Животные", Tag],
  ["events", "Журнал событий", ClipboardList],
  ["issues", "Проверка данных", ShieldAlert],
  ["holds", "Контроль молока", Milk],
  ["audit", "История действий", History],
  ["staff", "Сотрудники и роли", Users],
  ["imports", "Исходные данные", Upload],
] as const;
const navAccess: Record<string, string> = {
  overview: "overview.view",
  operations: "tasks.view",
  animals: "animals.view",
  events: "events.view",
  issues: "issues.view",
  holds: "holds.view",
  audit: "audit.view",
  staff: "users.manage",
  imports: "imports.manage",
};
const go = (route: string) => {
  location.hash = route;
};
function useRoute() {
  const [route, set] = useState(location.hash.slice(1) || "overview");
  useEffect(() => {
    const fn = () => set(location.hash.slice(1) || "overview");
    addEventListener("hashchange", fn);
    return () => removeEventListener("hashchange", fn);
  }, []);
  return route;
}
function ErrorBox({ text }: { text: string }) {
  return text ? (
    <div role="alert" className="error">
      <AlertCircle size={17} />
      {text}
    </div>
  ) : null;
}
function Loading() {
  return (
    <div className="loading" role="status">
      <LoaderCircle className="spin" size={20} /> Загружаем данные…
    </div>
  );
}
function Empty({
  text = "Записей пока нет",
  hint,
}: {
  text?: string;
  hint?: string;
}) {
  return (
    <div className="empty">
      <ClipboardList size={28} />
      <strong>{text}</strong>
      {hint && <p>{hint}</p>}
    </div>
  );
}
function Badge({
  children,
  tone = "neutral",
}: {
  children: React.ReactNode;
  tone?: string;
}) {
  return (
    <UiBadge
      variant="secondary"
      className={cn(
        "badge border-transparent",
        tone === "green" && "bg-[var(--success-bg)] text-[var(--success-text)]",
        tone === "amber" && "bg-[var(--warning-bg)] text-[var(--warning-text)]",
      )}
    >
      {children}
    </UiBadge>
  );
}
function Button({
  children,
  secondary = false,
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { secondary?: boolean }) {
  return (
    <UiButton
      variant={secondary ? "outline" : "default"}
      className={cn("button min-h-[42px]", secondary && "secondary", className)}
      {...props}
    >
      {children}
    </UiButton>
  );
}
function Pager({
  data,
  onChange,
}: {
  data: { page: number; pages: number; count: number };
  onChange: (n: number) => void;
}) {
  return (
    <div className="pager">
      <span>Всего {num(data.count)} записей</span>
      <div>
        <UiButton
          variant="ghost"
          size="icon"
          className="icon-btn"
          aria-label="Предыдущая страница"
          disabled={data.page <= 1}
          onClick={() => onChange(data.page - 1)}
        >
          <ChevronLeft size={18} />
        </UiButton>
        <span>
          {data.page} / {data.pages}
        </span>
        <UiButton
          variant="ghost"
          size="icon"
          className="icon-btn"
          aria-label="Следующая страница"
          disabled={data.page >= data.pages}
          onClick={() => onChange(data.page + 1)}
        >
          <ChevronRight size={18} />
        </UiButton>
      </div>
    </div>
  );
}
function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  const opener = useRef(document.activeElement as HTMLElement | null);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        className="modal max-h-[calc(100dvh-2rem)] overflow-y-auto bg-card sm:max-w-[640px] gap-0"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (opener.current?.isConnected) opener.current.focus();
        }}
      >
        <DialogHeader className="mb-6 pr-8 text-left">
          <DialogTitle className="leading-snug">{title}</DialogTitle>
          <DialogDescription className="sr-only">
            Заполните поля формы. Обязательные поля отмечены звёздочкой.
          </DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}
function Field({
  name,
  label,
  type = "text",
  required = false,
  value,
  onChange,
  options,
}: {
  name: string;
  label: string;
  type?: string;
  required?: boolean;
  value: string;
  onChange: (v: string) => void;
  options?: { value: string; label: string }[];
}) {
  const id = useId();
  return (
    <div className="field">
      <Label htmlFor={id}>
        {label}
        {required && " *"}
      </Label>
      {options ? (
        <NativeSelect
          id={id}
          name={name}
          value={value}
          required={required}
          onChange={(e) => onChange(e.target.value)}
        >
          <NativeSelectOption value="">Выберите…</NativeSelectOption>
          {options.map((o) => (
            <NativeSelectOption key={o.value} value={o.value}>
              {o.label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      ) : (
        <Input
          id={id}
          name={name}
          type={type}
          value={value}
          maxLength={2000}
          required={required}
          step={type === "number" ? "any" : undefined}
          min={type === "number" ? "0" : undefined}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </div>
  );
}

function Login({ onLogin }: { onLogin: (u: User) => void }) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const f = new FormData(e.currentTarget);
    try {
      await api("/csrf/");
      await post("/login/", Object.fromEntries(f));
      onLogin(await api<User>("/me/"));
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="login">
      <div className="login-story">
        <div className="brand">
          <span className="brand-mark">
            <Leaf size={24} />
          </span>
          BoviID
        </div>
        <div>
          <span className="eyebrow">ЦИФРОВОЙ ПАСПОРТ СТАДА</span>
          <h1>
            У каждой коровы
            <br />
            своя история.
            <br />
            <em>Теперь — в одном месте.</em>
          </h1>
          <p>
            Происхождение, продуктивность и здоровье.
            <br />
            От первой записи до последнего события.
          </p>
        </div>
        <span className="login-caption">Кейс 01 · Рабочий прототип</span>
      </div>
      <div className="login-form">
        <div className="login-theme-control">
          <ThemeToggle />
        </div>
        <div>
          <Badge tone="green">Единый учёт</Badge>
          <h2>Вход в хозяйство</h2>
          <p className="muted">Войдите под своей учётной записью сотрудника.</p>
          <form onSubmit={submit}>
            <div className="field">
              <Label htmlFor="login-username">Логин</Label>
              <Input
                id="login-username"
                name="username"
                autoComplete="username"
                required
              />
            </div>
            <div className="field">
              <Label htmlFor="login-password">Пароль</Label>
              <Input
                id="login-password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
              />
            </div>
            <ErrorBox text={error} />
            <Button disabled={busy}>
              {busy ? "Входим…" : "Войти"}
              <ArrowRight size={18} />
            </Button>
          </form>
          <p className="small muted">
            Для получения доступа обратитесь к администратору хозяйства.
          </p>
        </div>
      </div>
    </main>
  );
}

function DailyActions({ user, onSaved }: { user: User; onSaved: () => void }) {
  const [selecting, setSelecting] = useState(false),
    [animal, setAnimal] = useState<Animal | null>(null),
    [saved, setSaved] = useState(false);
  return (
    <section className="panel daily-actions">
      <div className="section-head">
        <div>
          <h2>Что нужно сделать?</h2>
          <p>Найдите бирку, чтобы открыть паспорт и историю животного.</p>
        </div>
        {user.write_kinds.length > 0 && (
          <Button
            onClick={() => {
              setSelecting(true);
              setSaved(false);
            }}
          >
            <Plus size={17} />
            Внести событие
          </Button>
        )}
      </div>
      <AnimalPicker onChoose={(a) => go("animals/" + a.id)} />
      {saved && (
        <p role="status" className="success">
          Событие сохранено в истории животного и журнале действий.
        </p>
      )}
      {selecting && (
        <Window
          title="Для какого животного внести событие?"
          description="Найдите животное по номеру бирки и выберите его."
          onClose={() => setSelecting(false)}
        >
          <AnimalPicker
            onChoose={(a) => {
              setAnimal(a);
              setSelecting(false);
            }}
          />
        </Window>
      )}
      {animal && (
        <EventForm
          animal={animal}
          user={user}
          onClose={() => setAnimal(null)}
          onSave={() => {
            setAnimal(null);
            setSaved(true);
            onSaved();
          }}
        />
      )}
    </section>
  );
}
function Overview({ user }: { user: User }) {
  const [rev, setRev] = useState(0);
  const { data: d, error, loading } = useData<any>("/dashboard/", rev);
  if (loading && !d) return <Loading />;
  if (error) return <ErrorBox text={error} />;
  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">ХОЗЯЙСТВО / ОБЗОР</div>
          <h1>Рабочий стол</h1>
          <p>Найти животное, внести событие и проверить состояние стада.</p>
        </div>
        <Button onClick={() => go("animals")}>
          <Tag size={17} /> Открыть реестр
        </Button>
      </div>
      {can(user, "animals.view") && (
        <DailyActions user={user} onSaved={() => setRev((x) => x + 1)} />
      )}
      {can(user, "tasks.view") && <OperationsSummary />}
      <div className="stats">
        {[
          [
            "Карточки в реестре",
            d.animals,
            "Включая выбывших животных",
            "animals",
          ],
          [
            "Активные карточки",
            d.active,
            "По текущему статусу в учёте",
            "animals",
          ],
          ["На проверке", d.issues, "Неоднозначности не скрыты", "issues"],
          [
            "События в истории",
            d.events,
            `${num(d.unlinked)} пока без связи с карточкой`,
            "events",
          ],
        ].map(([title, n, sub, path], i) => (
          <button
            key={String(title)}
            className={"stat " + (i === 2 ? "attention" : "")}
            onClick={() => go(String(path))}
          >
            <div>
              {title}
              <ArrowUpRight size={17} />
            </div>
            <strong>{num(Number(n))}</strong>
            <small>{sub}</small>
          </button>
        ))}
      </div>
      <div className="grid-two">
        <section className="panel">
          <div className="section-head">
            <div>
              <h2>Распределение по группам</h2>
              <p>Активные карточки из реестра</p>
            </div>
            <Badge>{d.groups.length} групп</Badge>
          </div>
          {d.groups.length ? (
            d.groups.map((g: any) => (
              <div className="group-row" key={g.group}>
                <span>{g.group || "Группа не указана"}</span>
                <div className="bar">
                  <div
                    style={{
                      width: `${Math.max(2, (g.count / Math.max(...d.groups.map((x: any) => x.count))) * 100)}%`,
                    }}
                  />
                </div>
                <strong>{num(g.count)}</strong>
              </div>
            ))
          ) : (
            <Empty hint="Добавьте животных в реестр или обратитесь к администратору." />
          )}
          <div className="panel-note">
            Повторяющиеся идентификаторы ещё требуют сверки. Число карточек
            может отличаться от фактического поголовья.
          </div>
        </section>
        <section className="panel">
          <div className="section-head">
            <div>
              <h2>Что требует внимания</h2>
              <p>Проверяем причины, сохраняем оригиналы</p>
            </div>
            <ShieldAlert size={20} />
          </div>
          {d.issue_categories.map((x: any) => (
            <button
              className="issue-summary"
              key={x.category}
              onClick={() => go("issues?category=" + x.category)}
            >
              <span>{categories[x.category] || x.category}</span>
              <Badge tone="amber">{num(x.count)}</Badge>
              <ChevronRight size={17} />
            </button>
          ))}
          {!d.issue_categories.length && (
            <Empty text="Открытых замечаний нет" />
          )}
          <div className="panel-note">
            Связи и совпадения подтверждает главный администратор. Исправления
            остаются в истории действий.
          </div>
        </section>
      </div>
      <section className="panel">
        <div className="section-head">
          <div>
            <h2>Последние добавленные события</h2>
            <p>Новые записи сотрудников и ранее собранная история</p>
          </div>
          <UiButton
            variant="link"
            className="text-btn h-auto px-0 py-1 text-xs"
            onClick={() => go("events")}
          >
            Весь журнал <ArrowRight size={16} />
          </UiButton>
        </div>
        <EventRows events={d.recent_events} user={user} />
      </section>
    </>
  );
}

function AnimalTable({ animals }: { animals: Animal[] }) {
  return (
    <div className="table-wrap">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Животное</TableHead>
            <TableHead>Инвентарный №</TableHead>
            <TableHead>Дата рождения</TableHead>
            <TableHead>Группа</TableHead>
            <TableHead>Статус</TableHead>
            <TableHead aria-label="Проверка" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {animals.map((a) => (
            <TableRow key={a.id}>
              <TableCell>
                <button
                  className="animal-link"
                  onClick={() => go("animals/" + a.id)}
                >
                  <span className="animal-avatar">
                    <Tag size={17} />
                  </span>
                  <span>
                    <strong>{a.inj || "Бирка не указана"}</strong>
                    <small>{a.name || "Без клички"}</small>
                  </span>
                </button>
              </TableCell>
              <TableCell className="mono">{a.inventory}</TableCell>
              <TableCell>{day(a.birth_date)}</TableCell>
              <TableCell>{a.group || "—"}</TableCell>
              <TableCell>
                <Badge
                  tone={
                    a.status.toLowerCase() === "в стаде" ? "green" : "neutral"
                  }
                >
                  {a.status}
                </Badge>
              </TableCell>
              <TableCell>
                {a.needs_review && (
                  <span
                    className="review-mark"
                    title="Идентификаторы требуют проверки"
                  >
                    <AlertCircle size={17} />
                    <span className="sr-only">Нужна проверка</span>
                  </span>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
function Animals({ user }: { user: User }) {
  const [q, setQ] = useState(""),
    [search, setSearch] = useState(""),
    [status, setStatus] = useState(""),
    [group, setGroup] = useState(""),
    [review, setReview] = useState(false),
    [n, setN] = useState(1),
    [create, setCreate] = useState(false),
    [rev, setRev] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(q);
      setN(1);
    }, 250);
    return () => clearTimeout(t);
  }, [q]);
  const params = new URLSearchParams({
      q: search,
      status,
      group,
      review: review ? "1" : "0",
      page: String(n),
    }),
    { data, error, loading } = useData<Page<Animal>>(
      "/animals/?" + params,
      rev,
    ),
    refs = useData<any>("/references/", rev).data;
  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">УЧЁТ / РЕЕСТР</div>
          <h1>
            Животные{" "}
            <span className="count">{data ? num(data.count) : "…"}</span>
          </h1>
          <p>
            Поиск по бирке (ИНЖ), инвентарному номеру, кличке и прежним номерам.
          </p>
        </div>
        <div className="actions">
          {can(user, "export") && (
            <a className="button secondary" href={"/api/export/?" + params}>
              <Download size={17} /> CSV
            </a>
          )}
          {can(user, "animals.create") && (
            <Button onClick={() => setCreate(true)}>
              <Plus size={18} /> Новая карточка
            </Button>
          )}
        </div>
      </div>
      <section className="panel no-pad">
        <div className="filters">
          <label className="search">
            <Search size={18} />
            <Input
              aria-label="Поиск животных"
              placeholder="Бирка, номер или кличка"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
          <NativeSelect
            aria-label="Статус"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setN(1);
            }}
          >
            <NativeSelectOption value="">Все статусы</NativeSelectOption>
            {refs?.statuses.map((x: string) => (
              <NativeSelectOption key={x}>{x}</NativeSelectOption>
            ))}
          </NativeSelect>
          <NativeSelect
            aria-label="Группа"
            value={group}
            onChange={(e) => {
              setGroup(e.target.value);
              setN(1);
            }}
          >
            <NativeSelectOption value="">Все группы</NativeSelectOption>
            {refs?.groups.map((x: string) => (
              <NativeSelectOption key={x}>{x}</NativeSelectOption>
            ))}
          </NativeSelect>
          <div className="check">
            <Checkbox
              id="review-filter"
              checked={review}
              onCheckedChange={(checked) => {
                setReview(checked === true);
                setN(1);
              }}
            />
            <Label htmlFor="review-filter">Нужна проверка</Label>
          </div>
        </div>
        <ErrorBox text={error} />
        {loading ? (
          <Loading />
        ) : data?.results.length ? (
          <AnimalTable animals={data.results} />
        ) : (
          <Empty
            text="Карточки не найдены"
            hint="Измените фильтры или загрузите данные хозяйства."
          />
        )}
        {data && !loading && <Pager data={data} onChange={setN} />}
      </section>
      {create && (
        <AnimalForm
          onClose={() => setCreate(false)}
          onSave={(a) => {
            setRev(rev + 1);
            setCreate(false);
            go("animals/" + a.id);
          }}
        />
      )}
    </>
  );
}

function AnimalForm({
  animal,
  onClose,
  onSave,
}: {
  animal?: Animal;
  onClose: () => void;
  onSave: (a: Animal) => void;
}) {
  const [v, setV] = useState<Record<string, string>>({
      inventory: animal?.inventory || "",
      inj: animal?.inj || "",
      name: animal?.name || "",
      birth_date: animal?.birth_date || "",
      sex: animal?.sex || "female",
      breed: animal?.breed || "Голштинская",
      group: animal?.group || "",
      origin: animal?.origin || "",
      mother_inventory: "",
      father_code: "",
      reason: "",
    }),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const a = await api<Animal>(
        animal ? `/animals/${animal.id}/` : "/animals/",
        {
          method: animal ? "PATCH" : "POST",
          body: JSON.stringify({ ...v, version: animal?.version }),
        },
      );
      onSave(a);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      title={animal ? "Исправить карточку" : "Новая карточка"}
      onClose={onClose}
    >
      <form onSubmit={submit}>
        <div className="form-grid">
          {[
            ["inventory", "Инвентарный номер", "text"],
            ["inj", "Номер бирки (ИНЖ)", "text"],
            ["name", "Кличка", "text"],
            ["birth_date", "Дата рождения", "date"],
            ["sex", "Пол", "text"],
            ["breed", "Порода", "text"],
            ["group", "Группа", "text"],
            ["origin", "Происхождение", "text"],
            [
              "mother_inventory",
              "Мать: инвентарный номер (необязательно)",
              "text",
            ],
            ["father_code", "Отец: код из справочника быков", "text"],
          ].map(([key, label, type]) => (
            <Field
              key={key}
              name={key}
              label={label}
              type={type}
              required={[
                "inventory",
                "birth_date",
                "sex",
                ...(!animal ? ["inj"] : []),
              ].includes(key)}
              value={v[key]}
              onChange={(x) => setV({ ...v, [key]: x })}
              options={
                key === "sex"
                  ? [
                      { value: "female", label: "Самка" },
                      { value: "male", label: "Самец" },
                      { value: "Ж", label: "Ж (исходное)" },
                      { value: "М", label: "М (исходное)" },
                    ]
                  : undefined
              }
            />
          ))}
        </div>
        {animal && (
          <Field
            name="reason"
            label="Причина исправления"
            required
            value={v.reason}
            onChange={(x) => setV({ ...v, reason: x })}
          />
        )}
        <p className="small muted">
          Номер бирки — основной идентификатор животного. При замене номера его
          прежнее значение остаётся в истории и поиске.
        </p>
        <ErrorBox text={error} />
        <div className="modal-actions">
          <Button secondary type="button" onClick={onClose}>
            Отмена
          </Button>
          <Button disabled={busy}>
            {busy ? "Сохраняем…" : "Сохранить карточку"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function EventActions({ event: e, user }: { event: Event; user: User }) {
  const [action, setAction] = useState(""),
    [animal, setAnimal] = useState<Animal | null>(null),
    [error, setError] = useState("");
  const writes = user.write_kinds.includes(e.kind) && !!e.animal_id;
  async function edit() {
    setError("");
    try {
      const a = await api<Animal>(`/animals/${e.animal_id}/`);
      setAnimal(a);
      setAction("edit");
    } catch (x) {
      setError(message(x));
    }
  }
  return (
    <>
      <div className="event-actions">
        <UiButton
          variant="ghost"
          size="sm"
          onClick={() => setAction("versions")}
        >
          Изменения записи
        </UiButton>
        {writes && can(user, "events.edit") && !e.voided_at && (
          <UiButton variant="outline" size="sm" onClick={edit}>
            Исправить событие
          </UiButton>
        )}
        {writes && can(user, "events.void") && (
          <UiButton
            variant="ghost"
            size="sm"
            onClick={() => setAction("status")}
          >
            {e.voided_at ? "Восстановить" : "Аннулировать"}
          </UiButton>
        )}
        {writes &&
          e.kind === "calving" &&
          !e.voided_at &&
          !e.calves?.length &&
          can(user, "calves.create") && (
            <UiButton
              variant="outline"
              size="sm"
              onClick={() => setAction("calves")}
            >
              Зарегистрировать телят
            </UiButton>
          )}
      </div>
      <ErrorBox text={error} />
      {action === "edit" && animal && (
        <EventForm
          animal={animal}
          user={user}
          eventToEdit={e}
          onClose={() => setAction("")}
          onSave={() => setAction("")}
        />
      )}
      {action === "status" && (
        <ChangeEventStatus event={e} onClose={() => setAction("")} />
      )}
      {action === "versions" && (
        <EventVersions event={e} onClose={() => setAction("")} />
      )}
      {action === "calves" && (
        <RegisterCalves event={e} onClose={() => setAction("")} />
      )}
    </>
  );
}
function EventRows({ events, user }: { events: Event[]; user: User }) {
  const [open, setOpen] = useState<string | null>(null);
  if (!events.length) return <Empty text="Событий по этому фильтру нет" />;
  return (
    <div className="event-list">
      {events.map((e) => (
        <div className="event-row" key={e.id}>
          <div className={"event-dot " + e.kind}>
            <CalendarDays size={17} />
          </div>
          <div className="event-body">
            <div className="event-title">
              <strong>{kinds[e.kind]}</strong>
              {e.voided_at && <Badge>Аннулировано</Badge>}
              {e.version > 1 && (
                <span className="small muted">Версия {e.version}</span>
              )}
              <span>{day(e.date)}</span>
            </div>
            <p>
              {Object.entries(e.payload)
                .filter(
                  ([k, v]) =>
                    !["calf_id"].includes(k) && v !== null && v !== "",
                )
                .slice(0, 3)
                .map(([k, v]) => `${labels[k] || k}: ${fmt(v)}`)
                .join(" · ")}
            </p>
            <div className="event-meta">
              <span>
                {e.source_sheet
                  ? `${e.source_sheet} · строка ${e.source_row}`
                  : e.author}
              </span>
              {!e.animal_id && <Badge tone="amber">Связь не определена</Badge>}
              <UiButton
                variant="link"
                className="text-btn h-auto px-0 py-1 text-xs"
                onClick={() => setOpen(open === e.id ? null : e.id)}
              >
                {open === e.id ? "Свернуть" : "Подробности"}
              </UiButton>
              {e.animal_id && (
                <UiButton
                  variant="link"
                  className="text-btn h-auto px-0 py-1 text-xs"
                  onClick={() => go("animals/" + e.animal_id)}
                >
                  {e.animal_label || "Паспорт"} <ArrowUpRight size={13} />
                </UiButton>
              )}
            </div>
            {e.voided_at && <p className="notice">Причина: {e.void_reason}</p>}
            {!!e.calves?.length && (
              <div className="inline">
                Телята:{" "}
                {e.calves.map((c) => (
                  <a key={c.id} href={"#animals/" + c.id} className="text-btn">
                    {c.inj || c.inventory}
                  </a>
                ))}
              </div>
            )}
            <EventActions event={e} user={user} />
            {open === e.id && (
              <div className="event-details">
                <dl>
                  {Object.entries(e.payload)
                    .filter(([k]) => k !== "calf_id")
                    .map(([k, v]) => (
                      <div key={k}>
                        <dt>{labels[k] || k}</dt>
                        <dd>{fmt(v)}</dd>
                      </div>
                    ))}
                </dl>
                {Object.keys(e.raw).length > 0 && (
                  <details>
                    <summary>Исходная строка Excel</summary>
                    <dl>
                      {Object.entries(e.raw).map(([k, v]) => (
                        <div key={k}>
                          <dt>{k}</dt>
                          <dd>{fmt(v)}</dd>
                        </div>
                      ))}
                    </dl>
                  </details>
                )}
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
function EventList({
  animal,
  rev = 0,
  user,
}: {
  animal?: string;
  rev?: number;
  user: User;
}) {
  const [kind, setKind] = useState(""),
    [n, setN] = useState(1),
    [includeVoided, setIncludeVoided] = useState(false);
  const { data, error, loading } = useData<Page<Event>>(
    `/events/?animal=${animal || ""}&kind=${kind}&page=${n}&include_voided=${includeVoided ? "1" : "0"}`,
    rev,
  );
  return (
    <>
      <div className="tabs scroll">
        {[["", "Все события"], ...Object.entries(kinds)].map(([k, v]) => (
          <button
            key={k}
            className={kind === k ? "active" : ""}
            onClick={() => {
              setKind(k);
              setN(1);
            }}
          >
            {v}
          </button>
        ))}
      </div>
      <label className="checkline">
        <Checkbox
          checked={includeVoided}
          onCheckedChange={(v) => {
            setIncludeVoided(v === true);
            setN(1);
          }}
        />
        Показать аннулированные
      </label>
      <ErrorBox text={error} />
      {loading ? (
        <Loading />
      ) : (
        data && (
          <>
            <EventRows events={data.results} user={user} />
            <Pager data={data} onChange={setN} />
          </>
        )
      )}
    </>
  );
}

const formFields: Record<string, [string, string, boolean][]> = {
  insemination: [
    ["bull", "text", true],
    ["sexed", "text", false],
    ["technician", "text", false],
    ["detection", "text", false],
    ["ultrasound_date", "date", false],
    ["ultrasound_result", "text", false],
  ],
  calving: [
    ["lactation", "number", true],
    ["course", "text", false],
    ["calf_sex", "text", true],
    ["weight", "number", false],
    ["calf_inventory", "text", false],
    ["note", "text", false],
  ],
  milk: [
    ["milk_kg", "number", true],
    ["fat", "number", false],
    ["protein", "number", false],
    ["scc", "number", false],
    ["dim", "number", false],
  ],
  treatment: [
    ["diagnosis", "text", true],
    ["drug", "text", true],
    ["dose", "text", true],
    ["route", "text", false],
    ["course_days", "number", true],
    ["withdrawal_days", "number", true],
    ["last_dose", "datetime-local", false],
  ],
  vet: [
    ["procedure", "text", true],
    ["drug", "text", false],
    ["series", "text", false],
    ["result", "text", false],
  ],
  movement: [
    ["from_group", "text", false],
    ["to_group", "text", true],
    ["reason", "text", false],
  ],
  departure: [
    ["departure_type", "text", true],
    ["reason", "text", true],
    ["weight", "number", false],
    ["act", "text", false],
  ],
};
function EventForm({
  animal,
  user,
  onClose,
  onSave,
  eventToEdit,
}: {
  animal: Animal;
  eventToEdit?: Event;
  user: User;
  onClose: () => void;
  onSave: () => void;
}) {
  const [kind, setKind] = useState(
      eventToEdit?.kind || user.write_kinds[0] || "milk",
    ),
    [date, setDate] = useState(eventToEdit?.date || today()),
    [v, setV] = useState<Record<string, string>>(
      Object.fromEntries(
        Object.entries(eventToEdit?.payload || {}).map(([k, v]) => [
          k,
          v == null
            ? ""
            : k === "last_dose" && v
              ? new Date(
                  new Date(String(v)).getTime() -
                    new Date(String(v)).getTimezoneOffset() * 60000,
                )
                  .toISOString()
                  .slice(0, 16)
              : String(v),
        ]),
      ),
    ),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [reason, setReason] = useState(""),
    [withCalves, setWithCalves] = useState(false),
    [calves, setCalves] = useState<CalfDraft[]>([newCalf()]);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const p: Record<string, unknown> = { ...v };
      if (p.last_dose)
        p.last_dose = new Date(String(p.last_dose)).toISOString();
      if (kind === "calving" && withCalves) {
        p.calf_sex =
          new Set(calves.map((c) => c.sex)).size > 1
            ? "Разнополые"
            : calves[0].sex === "female"
              ? "Самка"
              : "Самец";
        p.calf_inventory = calves.map((c) => c.inventory).join(", ");
      }
      if (eventToEdit)
        await api(`/events/${eventToEdit.id}/`, {
          method: "PATCH",
          body: JSON.stringify({
            action: "edit",
            version: eventToEdit.version,
            date,
            payload: p,
            reason,
          }),
        });
      else
        await post("/events/", {
          animal_id: animal.id,
          kind,
          date,
          payload: p,
          calves: kind === "calving" && withCalves ? calves : undefined,
        });
      onSave();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      title={`${eventToEdit ? "Исправить событие" : "Новое событие"} · ${animal.inj || animal.inventory}`}
      onClose={onClose}
    >
      <form onSubmit={submit}>
        <div className="form-grid">
          <Field
            name="kind"
            label="Вид события"
            required
            value={kind}
            onChange={(k) => {
              setKind(k);
              setV({});
            }}
            options={(eventToEdit ? [eventToEdit.kind] : user.write_kinds).map(
              (k) => ({
                value: k,
                label: kinds[k],
              }),
            )}
          />
          <Field
            name="date"
            label="Дата события"
            required
            type="date"
            value={date}
            onChange={setDate}
          />
          {formFields[kind]
            .filter(
              ([k]) =>
                !(
                  kind === "calving" &&
                  withCalves &&
                  ["calf_sex", "calf_inventory"].includes(k)
                ),
            )
            .map(([k, type, required]) => (
              <Field
                key={k}
                name={k}
                label={labels[k]}
                type={type}
                required={required}
                value={v[k] || ""}
                onChange={(x) => setV({ ...v, [k]: x })}
              />
            ))}
        </div>
        {kind === "treatment" && (
          <div className="notice">
            Ожидание отсчитывается от подтверждённой последней дозы. Если
            лечение ещё идёт, оставьте её пустой. Допуск молока подтверждает
            ветврач.
          </div>
        )}
        {kind === "milk" && (
          <p className="small muted">
            Это суточный удой в день контрольного измерения, а не молоко за
            месяц.
          </p>
        )}
        {!eventToEdit && kind === "calving" && can(user, "calves.create") && (
          <>
            <label className="checkline">
              <Checkbox
                checked={withCalves}
                onCheckedChange={(v) => setWithCalves(v === true)}
              />
              Сразу создать паспорта телят
            </label>
            {withCalves && <CalfFields rows={calves} onChange={setCalves} />}
          </>
        )}
        {eventToEdit && (
          <>
            <Field
              name="event-edit-reason"
              label="Причина исправления"
              required
              value={reason}
              onChange={setReason}
            />
            {kind === "treatment" && (
              <p className="notice">
                После исправления лечения допуск молока сбрасывается и требует
                повторного подтверждения. Если последняя доза не указана, её
                нужно подтвердить отдельно.
              </p>
            )}
          </>
        )}
        <ErrorBox text={error} />
        <div className="modal-actions">
          <Button secondary type="button" onClick={onClose}>
            Отмена
          </Button>
          <Button disabled={busy}>
            {busy
              ? "Сохраняем…"
              : eventToEdit
                ? "Сохранить исправление"
                : "Записать событие"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function MilkChart({ data }: { data: Passport }) {
  const [selected, setSelected] = useState("all");
  const calvings = data.calvings;
  const records = data.milk.filter((p) => {
    if (selected === "all") return true;
    const idx = Number(selected);
    return (
      p.date >= calvings[idx].date &&
      (!calvings[idx + 1] || p.date < calvings[idx + 1].date)
    );
  });
  const points = records.filter(
    (p) =>
      p.milk_kg !== null &&
      p.milk_kg !== "" &&
      Number.isFinite(Number(p.milk_kg)),
  );
  const vals = points.map((p) => Number(p.milk_kg)),
    max = Math.max(10, ...vals) * 1.15,
    minTime = points.length ? new Date(points[0].date).getTime() : 0,
    maxTime = points.length ? new Date(points.at(-1)!.date).getTime() : 0;
  const xy = points.map((p) => [
    48 +
      ((new Date(p.date).getTime() - minTime) /
        Math.max(1, maxTime - minTime)) *
        690,
    185 - (Number(p.milk_kg) / max) * 155,
  ]);
  return (
    <>
      <div className="section-head">
        <div>
          <h2>Контрольные дойки</h2>
          <p>Измеренный суточный удой, кг</p>
        </div>
        <NativeSelect
          aria-label="Лактация"
          value={selected}
          onChange={(e) => setSelected(e.target.value)}
        >
          <NativeSelectOption value="all">Вся история</NativeSelectOption>
          {calvings.map((c, i) => (
            <NativeSelectOption key={i} value={i}>
              Лактация {fmt(c.lactation)} · с {day(c.date)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      {records.length !== points.length && (
        <p className="notice">
          Измерений без корректного числового удоя:{" "}
          {records.length - points.length}. Они остаются в журнале и не включены
          в график.
        </p>
      )}
      {points.length ? (
        <>
          <svg
            viewBox="0 0 780 230"
            className="milk-chart"
            role="img"
            aria-label={`График ${points.length} контрольных доек, от ${day(points[0].date)} до ${day(points.at(-1)!.date)}`}
          >
            {[0, 0.25, 0.5, 0.75, 1].map((n) => (
              <g key={n}>
                <line
                  x1="48"
                  x2="748"
                  y1={185 - n * 155}
                  y2={185 - n * 155}
                  stroke="var(--border)"
                />
                <text x="36" y={190 - n * 155} textAnchor="end">
                  {Math.round(max * n)}
                </text>
              </g>
            ))}
            <polyline
              points={xy.map((p) => p.join(",")).join(" ")}
              fill="none"
              stroke="var(--chart-line)"
              strokeWidth="2.5"
            />
            {xy.map(([x, y], i) => (
              <circle key={i} cx={x} cy={y} r="3.5" fill="var(--chart-line)">
                <title>
                  {day(points[i].date)}: {vals[i]} кг/сут.
                </title>
              </circle>
            ))}
            <text x="48" y="218">
              {day(points[0].date)}
            </text>
            <text x="748" y="218" textAnchor="end">
              {day(points.at(-1)!.date)}
            </text>
          </svg>
          <div className="milk-summary">
            <span>
              <strong>{points.length}</strong> измерений
            </span>
            <span>
              <strong>
                {(vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1)}
              </strong>{" "}
              кг/сут. в среднем по измерениям
            </span>
          </div>
        </>
      ) : (
        <Empty text="Контрольных измерений нет" />
      )}
      <p className="panel-note">
        Лактации разделены по зарегистрированным отёлам. Сумма этих измерений не
        является надоем за лактацию. Полный надой без согласованного метода не
        рассчитывается.
      </p>
    </>
  );
}
function AnimalPage({ id, user }: { id: string; user: User }) {
  const [rev, setRev] = useState(0),
    [tab, setTab] = useState("history"),
    [edit, setEdit] = useState(false),
    [event, setEvent] = useState(false),
    [report, setReport] = useState(false),
    [planning, setPlanning] = useState(false),
    [undoMerge, setUndoMerge] = useState<Merge | null>(null);
  const { data: a, error, loading } = useData<Passport>(`/animals/${id}/`, rev);
  useEffect(() => {
    if (a?.merged_into_id) go("animals/" + a.merged_into_id);
  }, [a?.merged_into_id]);
  if (loading || a?.merged_into_id) return <Loading />;
  if (error || !a) return <ErrorBox text={error} />;
  return (
    <>
      <UiButton
        variant="link"
        className="back text-btn h-auto px-0 py-1 text-xs"
        onClick={() => go("animals")}
      >
        <ArrowLeft size={16} /> Реестр животных
      </UiButton>
      <div className="page-head">
        <div>
          <div className="eyebrow">ЦИФРОВОЙ ПАСПОРТ</div>
          <h1>
            {a.inj || "Бирка не указана"}{" "}
            <span className="muted">{a.name}</span>
          </h1>
          <div className="inline">
            <Badge
              tone={a.status.toLowerCase() === "в стаде" ? "green" : "neutral"}
            >
              {a.status}
            </Badge>
            <span className="mono">Инв. № {a.inventory}</span>
            {a.needs_review && (
              <Badge tone="amber">Проверить идентификацию</Badge>
            )}
          </div>
        </div>
        <div className="actions">
          {can(user, "passport.export") && (
            <UiButton
              variant="ghost"
              size="icon"
              className="icon-btn"
              title="Печатать паспорт"
              onClick={() =>
                window.open(
                  `/api/animals/${a.id}/report/`,
                  "_blank",
                  "noopener,noreferrer",
                )
              }
            >
              <Printer size={19} />
            </UiButton>
          )}
          {can(user, "tasks.manage") && (
            <Button secondary onClick={() => setPlanning(true)}>
              <CalendarDays size={16} />
              Запланировать
            </Button>
          )}
          {can(user, "tasks.view") && (
            <a className="text-btn" href={`#operations?animal=${a.id}`}>
              Задачи животного
            </a>
          )}
          {can(user, "animals.edit") && (
            <UiButton
              variant="ghost"
              size="icon"
              className="icon-btn"
              title="Исправить карточку"
              onClick={() => setEdit(true)}
            >
              <Pencil size={18} />
            </UiButton>
          )}
          {can(user, "issues.flag") && (
            <Button secondary onClick={() => setReport(true)}>
              <ShieldAlert size={16} />
              Отметить проблему
            </Button>
          )}
          {user.write_kinds.length > 0 && (
            <Button onClick={() => setEvent(true)}>
              <Plus size={18} /> Добавить событие
            </Button>
          )}
        </div>
      </div>
      <div className="passport-facts">
        {[
          ["Дата рождения", day(a.birth_date)],
          ["Порода", a.breed],
          ["Группа", a.group],
          ["Происхождение", a.origin],
        ].map(([k, v]) => (
          <div key={k}>
            <span>{k}</span>
            <strong>{v || "—"}</strong>
          </div>
        ))}
      </div>
      {a.issues.length > 0 && (
        <div className="notice">
          <AlertCircle size={18} />
          <span>
            В истории есть вопросы: {a.issues.length}
            {a.issues.length === 30 ? "+" : ""}. Неопределённые связи не
            подставляются автоматически.
          </span>
          <UiButton
            variant="link"
            className="text-btn h-auto px-0 py-1 text-xs"
            onClick={() => go("issues?animal=" + a.id)}
          >
            Проверка данных <ArrowRight size={15} />
          </UiButton>
        </div>
      )}
      {a.holds.filter((h) => !["released", "cancelled"].includes(h.state))
        .length > 0 && (
        <div className="error">
          <Milk size={18} /> Есть незакрытое ограничение по молоку.{" "}
          <UiButton
            variant="link"
            className="text-btn h-auto px-0 py-1 text-xs"
            onClick={() => go("holds")}
          >
            Открыть контроль
          </UiButton>
        </div>
      )}
      <Tabs value={tab} onValueChange={setTab} className="passport-tabs">
        <TabsList
          variant="line"
          className="passport-tab-list"
          aria-label="Раздел паспорта"
        >
          <TabsTrigger value="history">История событий</TabsTrigger>
          <TabsTrigger value="milk">Продуктивность</TabsTrigger>
          <TabsTrigger value="family">Происхождение</TabsTrigger>
          <TabsTrigger value="source">Данные и изменения</TabsTrigger>
        </TabsList>
        <section className="panel">
          <TabsContent value="history" className="m-0">
            <>
              <div className="event-counts">
                {a.counts.map((c) => (
                  <span key={c.kind}>
                    {kinds[c.kind]} <strong>{c.count}</strong>
                  </span>
                ))}
              </div>
              {can(user, "events.view") ? (
                <EventList animal={id} rev={rev} user={user} />
              ) : (
                <p className="muted">Доступ к истории событий не выдан.</p>
              )}
            </>
          </TabsContent>
          <TabsContent value="milk" className="m-0">
            {can(user, "events.view") ? (
              <MilkChart data={a} />
            ) : (
              <p className="muted">Доступ к продуктивности не выдан.</p>
            )}
          </TabsContent>
          <TabsContent value="family" className="m-0">
            <>
              <h2>Родители</h2>
              <div className="family">
                <div>
                  <span className="muted">Мать</span>
                  {a.mother ? (
                    <UiButton
                      variant="link"
                      className="text-btn h-auto px-0 py-1 text-xs"
                      onClick={() => go("animals/" + a.mother!.id)}
                    >
                      № {a.mother.inventory} {a.mother.name}{" "}
                      <ArrowUpRight size={15} />
                    </UiButton>
                  ) : (
                    <p>
                      Связь не установлена
                      <br />
                      <small className="muted">
                        В исходнике: {fmt(a.raw["Мать"])}
                      </small>
                    </p>
                  )}
                </div>
                <div>
                  <span className="muted">Отец</span>
                  <p>
                    {a.father
                      ? `${a.father.code} · ${a.father.name}`
                      : `Связь не установлена. В исходнике: ${fmt(a.raw["Отец"])}`}
                  </p>
                </div>
              </div>
              <h2>Потомство в реестре</h2>
              {a.offspring.length ? (
                <AnimalTable animals={a.offspring} />
              ) : (
                <Empty text="Подтверждённых связей с потомством нет" />
              )}
            </>
          </TabsContent>
          <TabsContent value="source" className="m-0">
            <>
              <h2>Идентификаторы</h2>
              <div className="identifier-list">
                {a.identifiers.map((i, n) => (
                  <div key={n}>
                    <span>{i.kind === "inj" ? "ИНЖ" : "Инвентарный №"}</span>
                    <strong className="mono">{i.value}</strong>
                    <Badge>{i.current ? "Текущий" : "Предыдущий"}</Badge>
                  </div>
                ))}
              </div>
              <details>
                <summary>
                  Исходная строка реестра {a.source_row && `№ ${a.source_row}`}
                </summary>
                <dl>
                  {Object.entries(a.raw).map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{fmt(v)}</dd>
                    </div>
                  ))}
                </dl>
              </details>
              {a.merged_sources?.length > 0 && (
                <>
                  <h2>Присоединённые карточки</h2>
                  {a.merged_sources.map((source) => (
                    <details key={source.id}>
                      <summary>
                        {source.inj || "Без бирки"} · инв. № {source.inventory}{" "}
                        · исходная строка{" "}
                        {source.source_row || "внесена сотрудником"}
                      </summary>
                      <dl>
                        {Object.entries(source.raw).map(([k, v]) => (
                          <div key={k}>
                            <dt>{k}</dt>
                            <dd>{fmt(v)}</dd>
                          </div>
                        ))}
                      </dl>
                    </details>
                  ))}
                </>
              )}
              {!!a.merges?.length && (
                <>
                  <h2>Объединения карточек</h2>
                  {a.merges.map((m) => (
                    <div className="audit-item" key={m.id}>
                      <strong>
                        {m.reverted_at
                          ? "Объединение отменено"
                          : "Объединение карточек"}{" "}
                        · {m.source_label}
                      </strong>
                      <p>
                        {m.user} ·{" "}
                        {new Date(m.created_at).toLocaleString("ru-RU")} ·{" "}
                        {m.reason}
                      </p>
                      {m.reverted_at ? (
                        <p>{m.revert_reason}</p>
                      ) : (
                        <>
                          {can(user, "issues.resolve") && (
                            <Button
                              secondary
                              disabled={!m.can_undo}
                              onClick={() => setUndoMerge(m)}
                            >
                              Отменить объединение
                            </Button>
                          )}
                          {m.blocked_reason && (
                            <p className="muted small">{m.blocked_reason}</p>
                          )}
                        </>
                      )}
                    </div>
                  ))}
                </>
              )}
              <h2>Изменения карточки</h2>
              {a.audit.length ? (
                a.audit.map((x, i) => (
                  <div className="audit-item" key={i}>
                    <strong>
                      {actionLabels[String(x.action)] || fmt(x.action)}
                    </strong>
                    <span>
                      {fmt(x.user__username)} · {day(String(x.created_at))}
                    </span>
                    <AuditDetails
                      details={x.details as Record<string, unknown>}
                    />
                  </div>
                ))
              ) : (
                <p className="muted">После миграции карточка не изменялась.</p>
              )}
            </>
          </TabsContent>
        </section>
      </Tabs>
      {undoMerge && (
        <UndoMergeDialog
          merge={undoMerge}
          version={a.version}
          onClose={() => setUndoMerge(null)}
        />
      )}
      {planning && (
        <TaskForm
          animal={a}
          onClose={() => {
            setPlanning(false);
            setRev((x) => x + 1);
          }}
        />
      )}
      {report && (
        <ReportIssue
          animal={a}
          onClose={() => setReport(false)}
          onSave={() => {
            setReport(false);
            setRev((x) => x + 1);
          }}
        />
      )}
      {edit && (
        <AnimalForm
          animal={a}
          onClose={() => setEdit(false)}
          onSave={() => {
            setEdit(false);
            setRev(rev + 1);
          }}
        />
      )}
      {event && (
        <EventForm
          animal={a}
          user={user}
          onClose={() => setEvent(false)}
          onSave={() => {
            setEvent(false);
            setRev(rev + 1);
          }}
        />
      )}
    </>
  );
}

function Issues({
  user,
  initial,
  animal = "",
}: {
  user: User;
  initial: string;
  animal?: string;
}) {
  const [category, setCategory] = useState(initial),
    [status, setStatus] = useState("open"),
    [n, setN] = useState(1),
    [selected, setSelected] = useState<Issue | null>(null),
    [rev, setRev] = useState(0);
  const { data, error, loading } = useData<Page<Issue>>(
    `/issues/?category=${category}&status=${status}&page=${n}&animal=${animal}`,
    rev,
  );
  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">КАЧЕСТВО УЧЁТА</div>
          <h1>Проверка данных</h1>
          <p>
            Ни одна спорная запись не потеряна. Здесь можно уточнить её связь.
          </p>
        </div>
        <Badge tone="amber">{data ? num(data.count) : "…"} замечаний</Badge>
      </div>
      <div className="notice">
        Сотрудники отмечают вопросы к данным и дополняют паспорта. Главный
        администратор сравнивает карточки, подтверждает объединение или
        отмечает, что это разные животные. Каждое решение сохраняется.
      </div>
      <section className="panel no-pad">
        <div className="filters">
          <NativeSelect
            aria-label="Категория проблемы"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setN(1);
            }}
          >
            <NativeSelectOption value="">Все категории</NativeSelectOption>
            {Object.entries(categories).map(([k, v]) => (
              <NativeSelectOption key={k} value={k}>
                {v}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <NativeSelect
            aria-label="Статус проверки"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setN(1);
            }}
          >
            <NativeSelectOption value="open">Открытые</NativeSelectOption>
            <NativeSelectOption value="resolved">Решены</NativeSelectOption>
            <NativeSelectOption value="deferred">Отложены</NativeSelectOption>
          </NativeSelect>
        </div>
        <ErrorBox text={error} />
        {loading ? (
          <Loading />
        ) : data?.results.length ? (
          <div className="issues-list">
            {data.results.map((i) => (
              <button
                className="issue-card"
                key={i.id}
                onClick={() => setSelected(i)}
              >
                <span className="issue-icon">
                  <ShieldAlert size={20} />
                </span>
                <div>
                  <div className="inline">
                    <strong>{i.title}</strong>
                    <Badge>{categories[i.category]}</Badge>
                  </div>
                  <p>{i.message}</p>
                  <small>
                    {i.event
                      ? `${i.event.source_sheet} · строка ${i.event.source_row} · ${day(i.event.date)}`
                      : `${fmt(i.evidence.sheet || "Реестр")} · ${fmt(i.evidence.row || i.evidence.rows || i.evidence.value)}`}
                  </small>
                </div>
                <ChevronRight size={18} />
              </button>
            ))}
          </div>
        ) : (
          <Empty text="Замечаний по этому фильтру нет" />
        )}
        {data && !loading && <Pager data={data} onChange={setN} />}
      </section>
      {selected && (
        <ReviewIssue
          issue={selected}
          user={user}
          onClose={() => setSelected(null)}
          onSave={() => {
            setSelected(null);
            setRev(rev + 1);
          }}
        />
      )}
    </>
  );
}

function Imports({ user }: { user: User }) {
  const [rev, setRev] = useState(0),
    [file, setFile] = useState<File | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [success, setSuccess] = useState("");
  const { data, loading } = useData<any[]>("/imports/", rev);
  async function upload() {
    if (!file) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const f = new FormData();
      f.append("file", file);
      const r = await api("/imports/", { method: "POST", body: f });
      setSuccess(
        r.repeated
          ? "Этот файл уже загружен. Дубликаты не созданы."
          : `Импорт завершён: ${num(r.report.rows)} строк сохранено.`,
      );
      setRev(rev + 1);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">ИСТОЧНИКИ / МИГРАЦИЯ</div>
          <h1>Импорт Excel</h1>
          <p>Девять таблиц из кейса превращаются в общую историю стада.</p>
        </div>
      </div>
      <div className="grid-two">
        <section className="panel">
          <FileSpreadsheet className="large-icon" size={35} />
          <h2>Первичная загрузка</h2>
          <p className="muted">
            Один XLSX: реестр, быки и семь журналов событий. Проверяем названия
            листов, столбцы, даты и связи.
          </p>
          {can(user, "imports.manage") ? (
            <>
              <label className="upload">
                <Upload size={25} />
                <strong>{file ? file.name : "Выберите файл кейса"}</strong>
                <span>XLSX · до 10 МБ</span>
                <Input
                  aria-label="Excel для импорта"
                  type="file"
                  accept=".xlsx"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                />
              </label>
              <ErrorBox text={error} />
              {success && (
                <div className="success">
                  <Check size={18} />
                  {success}
                </div>
              )}
              <Button disabled={!file || busy} onClick={upload}>
                {busy ? (
                  <>
                    <LoaderCircle size={18} className="spin" /> Проверяем и
                    импортируем…
                  </>
                ) : (
                  <>
                    Загрузить данные <ArrowRight size={17} />
                  </>
                )}
              </Button>
            </>
          ) : (
            <div className="notice">
              Загрузка исходных данных доступна главному администратору.
            </div>
          )}
        </section>
        <section className="panel">
          <h2>Как работает загрузка</h2>
          <ol className="steps">
            <li>
              <strong>Проверка структуры</strong>
              <p>Если шаблон или даты неверны, миграция целиком отменяется.</p>
            </li>
            <li>
              <strong>Сопоставление записей</strong>
              <p>
                Учитываем идентификаторы и даты жизни. Спорные связи оставляем
                на проверку.
              </p>
            </li>
            <li>
              <strong>Сохранение источников</strong>
              <p>
                У каждого события остаются лист, строка и исходные значения.
              </p>
            </li>
          </ol>
          <div className="notice">
            Повтор того же файла безопасен. Замена новым Excel пока отключена:
            правила обновления нужно согласовать с хозяйством. Дальнейшие
            события вносятся через паспорт.
          </div>
        </section>
      </div>
      <section className="panel">
        <h2>История загрузок</h2>
        {loading ? (
          <Loading />
        ) : data?.length ? (
          data.map((b) => (
            <div key={b.id}>
              <div className="section-head">
                <div>
                  <strong>{b.filename}</strong>
                  <p>
                    {day(b.created_at)} · {num(b.report.rows)} исходных строк
                  </p>
                </div>
                <Badge tone="green">Импорт завершён</Badge>
              </div>
              <div className="import-counts">
                <span>
                  Карточек <strong>{num(b.report.animals)}</strong>
                </span>
                <span>
                  Связанных событий{" "}
                  <strong>{num(b.report.linked_events)}</strong>
                </span>
                <span>
                  Без связи <strong>{num(b.report.unlinked_events)}</strong>
                </span>
              </div>
              <dl>
                {Object.entries(b.report.sheets).map(([s, c]) => (
                  <div key={s}>
                    <dt>{s}</dt>
                    <dd>{num(Number(c))}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))
        ) : (
          <Empty text="Данные ещё не загружены" />
        )}
      </section>
    </>
  );
}
function Holds({ user }: { user: User }) {
  const [rev, setRev] = useState(0),
    [selected, setSelected] = useState<Hold | null>(null);
  const { data, error, loading } = useData<Hold[]>("/holds/", rev);
  const states: Record<string, string> = {
    missing: "Нужна последняя доза",
    waiting: "Период ожидания",
    review: "Нужен допуск ветврача",
    released: "Допуск подтверждён",
    cancelled: "Лечение или ожидание отменено",
  };
  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">ВЕТЕРИНАРНЫЙ КОНТРОЛЬ</div>
          <h1>Ограничения по молоку</h1>
          <p>От фактической последней дозы — до подтверждения ветврача.</p>
        </div>
      </div>
      <div className="notice">
        <Milk size={20} />
        <span>
          Ограничения создаются для новых записей лечения с ожиданием больше
          нуля. Исторический Excel не содержит фактической последней дозы: по
          нему нельзя подтвердить текущий допуск молока.
        </span>
      </div>
      <ErrorBox text={error} />
      <section className="panel">
        {loading ? (
          <Loading />
        ) : data?.length ? (
          <div className="table-wrap">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Животное</TableHead>
                  <TableHead>Препарат</TableHead>
                  <TableHead>Ожидание</TableHead>
                  <TableHead>Расчётная граница</TableHead>
                  <TableHead>Состояние</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.map((h) => (
                  <TableRow key={h.id}>
                    <TableCell>
                      <UiButton
                        variant="link"
                        className="text-btn h-auto px-0 py-1 text-xs"
                        onClick={() => go("animals/" + h.animal_id)}
                      >
                        № {h.inventory}
                      </UiButton>
                    </TableCell>
                    <TableCell>{h.drug}</TableCell>
                    <TableCell>{h.days} дн.</TableCell>
                    <TableCell>
                      {h.due
                        ? new Date(h.due).toLocaleString("ru-RU")
                        : "Не определена"}
                    </TableCell>
                    <TableCell>
                      <Badge tone={h.state === "released" ? "green" : "amber"}>
                        {states[h.state]}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {can(user, "holds.manage") &&
                        !["released", "cancelled"].includes(h.state) && (
                          <UiButton
                            variant="link"
                            className="text-btn h-auto px-0 py-1 text-xs"
                            onClick={() => setSelected(h)}
                          >
                            Уточнить
                          </UiButton>
                        )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <Empty
            text="Новых ограничений пока нет"
            hint="Это не означает, что всё молоко допущено: исторические курсы лечения требуют отдельной сверки."
          />
        )}
      </section>
      {selected && (
        <HoldForm
          hold={selected}
          onClose={() => setSelected(null)}
          onSave={() => {
            setSelected(null);
            setRev(rev + 1);
          }}
        />
      )}
    </>
  );
}
function HoldForm({
  hold: h,
  onClose,
  onSave,
}: {
  hold: Hold;
  onClose: () => void;
  onSave: () => void;
}) {
  const [date, setDate] = useState(""),
    [note, setNote] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function save(action: string) {
    setBusy(true);
    setError("");
    try {
      await post(`/holds/${h.id}/`, {
        action,
        last_dose: date ? new Date(date).toISOString() : null,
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
    <Modal title={`Ограничение · № ${h.inventory}`} onClose={onClose}>
      <p>
        {h.drug} · ожидание {h.days} дней
      </p>
      <Field
        name="last_dose"
        label="Фактическая последняя доза"
        type="datetime-local"
        value={date}
        onChange={setDate}
      />
      <Button secondary disabled={!date || busy} onClick={() => save("dose")}>
        Подтвердить последнюю дозу
      </Button>
      <hr />
      <Field
        name="note"
        label="Основание ветеринарного допуска"
        value={note}
        onChange={setNote}
      />
      <p className="small muted">
        Завершение расчётного срока не снимает ограничение автоматически.
      </p>
      <ErrorBox text={error} />
      <div className="modal-actions">
        <Button
          disabled={h.state !== "review" || busy}
          onClick={() => save("release")}
        >
          Подтвердить допуск
        </Button>
      </div>
    </Modal>
  );
}
function AuditLog() {
  const [n, setN] = useState(1),
    [q, setQ] = useState(""),
    [action, setAction] = useState(""),
    [from, setFrom] = useState(""),
    [to, setTo] = useState("");
  const { data, error, loading } = useData<Page<any>>(
    "/audit/?" + new URLSearchParams({ page: String(n), q, action, from, to }),
  );
  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">ПРОЗРАЧНОСТЬ УЧЁТА</div>
          <h1>История действий</h1>
          <p>Кто, когда и на каком основании изменил данные.</p>
        </div>
      </div>
      <section className="panel">
        <div className="filters">
          <Input
            aria-label="Поиск по сотруднику или бирке"
            placeholder="Сотрудник или бирка"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setN(1);
            }}
          />
          <NativeSelect
            aria-label="Действие"
            value={action}
            onChange={(e) => {
              setAction(e.target.value);
              setN(1);
            }}
          >
            <NativeSelectOption value="">Все действия</NativeSelectOption>
            {Object.entries(actionLabels).map(([k, v]) => (
              <NativeSelectOption key={k} value={k}>
                {v}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <Input
            type="date"
            aria-label="С даты"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              setN(1);
            }}
          />
          <Input
            type="date"
            aria-label="По дату"
            value={to}
            onChange={(e) => {
              setTo(e.target.value);
              setN(1);
            }}
          />
        </div>
        <ErrorBox text={error} />
        {loading ? (
          <Loading />
        ) : data?.results.length ? (
          <>
            {data.results.map((x) => (
              <div className="audit-item" key={x.id}>
                <div className="inline">
                  <Badge>{x.username}</Badge>
                  <strong>{actionLabels[x.action] || x.action}</strong>
                  <span className="muted">
                    {new Date(x.created_at).toLocaleString("ru-RU")}
                  </span>
                </div>
                {x.animal_id && (
                  <a href={"#animals/" + x.animal_id} className="text-btn">
                    Паспорт: {x.animal_label || x.animal_id}
                  </a>
                )}
                <AuditDetails details={x.details} />
              </div>
            ))}
            <Pager data={data} onChange={setN} />
          </>
        ) : (
          <Empty text="Изменений ещё нет" />
        )}
      </section>
    </>
  );
}

function App() {
  const [user, setUser] = useState<User | null>(null),
    [ready, setReady] = useState(false),
    [mobile, setMobile] = useState(false),
    [logoutError, setLogoutError] = useState("");
  const route = useRoute(),
    [path, query = ""] = route.split("?"),
    section = path.split("/")[0];
  useEffect(() => {
    api<User>("/me/")
      .then(setUser)
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);
  useEffect(() => {
    setMobile(false);
    window.scrollTo(0, 0);
  }, [route]);
  useEffect(() => {
    if (!user) return;
    const refresh = () => {
      api<User>("/me/")
        .then(setUser)
        .catch(() => {});
    };
    const timer = setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    window.addEventListener("boviid-access-updated", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("boviid-access-updated", refresh);
    };
  }, [user?.id]);
  useEffect(() => {
    if (user && section === "overview" && !can(user, "overview.view")) {
      const first = nav.find(([key]) => can(user, navAccess[key]));
      if (first) go(first[0]);
    }
  }, [user, section]);
  if (!ready) return <Loading />;
  if (!user) return <Login onLogin={setUser} />;
  return (
    <div className="app">
      <aside className={mobile ? "sidebar open" : "sidebar"}>
        <a href="#overview" className="brand">
          <span className="brand-mark">
            <Leaf size={23} />
          </span>
          BoviID
          <span className="brand-dot" />
        </a>
        <div className="farm">
          <span className="farm-symbol">Х</span>
          <div>
            <strong>Хозяйство</strong>
            <small>Единый учёт стада</small>
          </div>
          <Badge>01</Badge>
        </div>
        <div className="nav-caption">РАБОЧЕЕ ПРОСТРАНСТВО</div>
        <nav>
          {nav
            .filter(([key]) => can(user, navAccess[key]))
            .map(([key, title, Icon]) => (
              <a
                href={"#" + key}
                key={key}
                className={section === key ? "active" : ""}
              >
                <Icon size={19} />
                {title}
              </a>
            ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="pilot">
            <span className="pilot-dot" /> Рабочий прототип
            <span>Кейс BoviID</span>
          </div>
          <div className="user">
            <span className="user-avatar">
              {user.username[0].toUpperCase()}
            </span>
            <div>
              <strong>{user.role_name}</strong>
              <small>{user.username}</small>
            </div>
            <UiButton
              variant="ghost"
              size="icon"
              title="Выйти"
              className="icon-btn"
              onClick={async () => {
                try {
                  await post("/logout/", {});
                  setUser(null);
                } catch (e) {
                  setLogoutError(message(e));
                }
              }}
            >
              <LogOut size={17} />
            </UiButton>
          </div>
        </div>
      </aside>
      {mobile && (
        <button
          className="scrim"
          aria-label="Закрыть меню"
          onClick={() => setMobile(false)}
        />
      )}
      <div className="workspace">
        <header>
          <UiButton
            variant="ghost"
            size="icon"
            className="icon-btn mobile-menu hidden max-[720px]:inline-flex"
            aria-label="Открыть меню"
            onClick={() => setMobile(!mobile)}
          >
            <Menu size={21} />
          </UiButton>
          <span>
            {nav.find((n) => n[0] === section)?.[1] || "Паспорт животного"}
          </span>
          <div>
            <span className="header-date">
              {new Date().toLocaleDateString("ru-RU", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </span>
            <Badge tone="green">{user.role_name}</Badge>
            <ThemeToggle />
          </div>
        </header>
        <main className="content">
          <ErrorBox text={logoutError} />
          {!can(user, navAccess[section] || "") ? (
            <section className="panel">
              <h1>Раздел недоступен</h1>
              <p>Администратор может изменить вашу роль или права.</p>
              <div className="modal-actions">
                {nav
                  .filter(([key]) => can(user, navAccess[key]))
                  .map(([key, title]) => (
                    <Button secondary key={key} onClick={() => go(key)}>
                      {title}
                    </Button>
                  ))}
              </div>
            </section>
          ) : section === "overview" ? (
            <Overview user={user} />
          ) : section === "operations" ? (
            <OperationsPage key={query} user={user} />
          ) : section === "animals" ? (
            path.split("/")[1] ? (
              <AnimalPage key={path} id={path.split("/")[1]} user={user} />
            ) : (
              <Animals user={user} />
            )
          ) : section === "events" ? (
            <>
              <div className="page-head">
                <div>
                  <div className="eyebrow">УЧЁТ / СОБЫТИЯ</div>
                  <h1>Журнал событий</h1>
                  <p>Для новой записи откройте паспорт нужного животного.</p>
                </div>
                <Button onClick={() => go("animals")}>
                  Выбрать животное <ArrowRight size={17} />
                </Button>
              </div>
              <section className="panel">
                <EventList user={user} />
              </section>
            </>
          ) : section === "issues" ? (
            <Issues
              key={query}
              user={user}
              initial={new URLSearchParams(query).get("category") || ""}
              animal={new URLSearchParams(query).get("animal") || ""}
            />
          ) : section === "staff" ? (
            <StaffPage current={user} />
          ) : section === "imports" ? (
            <Imports user={user} />
          ) : section === "holds" ? (
            <Holds user={user} />
          ) : section === "audit" ? (
            <AuditLog />
          ) : (
            <Empty text="Страница не найдена" />
          )}
          <footer>
            BoviID <span>История животного начинается с точной записи.</span>
          </footer>
        </main>
      </div>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ThemeProvider>
      <App />
    </ThemeProvider>
  </React.StrictMode>,
);

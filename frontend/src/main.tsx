import { Pager } from "@/components/pager";
import { PageHeader } from "@/components/page-header";
import { FieldLabel } from "@/components/field-label";
import { AnimalSelect, type AnimalSelection } from "@/components/animal-select";
import { ParentPicker, type ParentSelection } from "@/components/parent-picker";
import { BrandMark } from "@/components/brand-mark";
import { CsvExportButton } from "@/components/csv-export-button";
import { ExcelImport } from "@/components/excel-import";
import { IssueListItem } from "@/components/issue-list-item";
import {
  ReviewRolePicker,
  type ReviewStatus,
} from "@/components/review-role-picker";
import { Toaster } from "@/components/ui/sonner";
import React, { useState, useEffect, useId, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Tag,
  ClipboardList,
  ShieldAlert,
  Search,
  Plus,
  ArrowUpRight,
  ArrowLeft,
  ChevronRight,
  Printer,
  AlertCircle,
  Milk,
  FileSpreadsheet,
  LoaderCircle,
  ArrowRight,
  Pencil,
  CalendarDays,
  List,
  LayoutGrid,
  MoreHorizontal,
  Stethoscope,
  Syringe,
  Truck,
  Baby,
  Dna,
  History,
  Ban,
  RotateCcw,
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
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DatePicker } from "@/components/date-picker";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { AppSelect, AppSelectOption } from "@/components/app-select";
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
import "./redesign.css";
import "./audit.css";
import { AppShell, nav, navAccess } from "@/components/app-shell";
import type { DashboardData } from "@/components/dashboard-view";
const DashboardView = React.lazy(() =>
  import("@/components/dashboard-view").then((m) => ({
    default: m.DashboardView,
  })),
);
import { PassportIdentity, AnimalCards } from "@/components/passport-identity";
const MilkTrend = React.lazy(() =>
  import("@/components/milk-trend").then((m) => ({ default: m.MilkTrend })),
);
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  CalfFields,
  newCalf,
  RegisterCalves,
  ChangeEventStatus,
  EventVersions,
  UndoMergeDialog,
} from "./event-controls";
import type { CalfDraft } from "./event-controls";
const StaffPage = React.lazy(() =>
  import("./management").then((m) => ({ default: m.StaffPage })),
);
const AuditLog = React.lazy(() =>
  import("./audit-log").then((m) => ({ default: m.AuditLog })),
);
const AuditReport = React.lazy(() =>
  import("./audit-report").then((m) => ({ default: m.AuditReport })),
);
const OperationsPage = React.lazy(() =>
  import("./operations").then((m) => ({ default: m.OperationsPage })),
);
const TaskForm = React.lazy(() =>
  import("./operations").then((m) => ({ default: m.TaskForm })),
);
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
  hint,
}: {
  name: string;
  label: string;
  type?: string;
  required?: boolean;
  value: string;
  onChange: (v: string) => void;
  options?: { value: string; label: string }[];
  hint?: string;
}) {
  const id = useId();
  return (
    <div className={cn("field", type === "textarea" && "field-multiline")}>
      <FieldLabel htmlFor={id} label={label} required={required} hint={hint} />
      {options ? (
        <AppSelect
          id={id}
          name={name}
          value={value}
          required={required}
          onValueChange={(value) => onChange(value)}
        >
          <AppSelectOption value="">Выберите…</AppSelectOption>
          {options.map((o) => (
            <AppSelectOption key={o.value} value={o.value}>
              {o.label}
            </AppSelectOption>
          ))}
        </AppSelect>
      ) : type === "textarea" ? (
        <Textarea
          id={id}
          name={name}
          value={value}
          rows={4}
          maxLength={2000}
          required={required}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : type === "date" || type === "datetime-local" ? (
        <DatePicker
          id={id}
          name={name}
          aria-label={label}
          value={value}
          onValueChange={onChange}
          withTime={type === "datetime-local"}
          required={required}
        />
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

function Login({
  onLogin,
  review,
}: {
  onLogin: (u: User) => void;
  review: ReviewStatus | null;
}) {
  const [passwordLogin, setPasswordLogin] = useState(false);
  const showRoles = review?.enabled && !passwordLogin;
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
          <BrandMark className="brand-mark" size={38} />
          Стадо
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
        <div className="login-passport-stack" aria-hidden="true">
          <div className="login-passport-back" />
          <div className="login-passport-front">
            <Tag size={28} />
            <span>Цифровой паспорт</span>
            <strong>
              Вся история.
              <br />
              Одна карточка.
            </strong>
            <div>
              <span>Происхождение</span>
              <span>Здоровье</span>
              <span>Продуктивность</span>
            </div>
          </div>
        </div>
        <span className="login-caption">Стадо · Единый учёт животных</span>
      </div>
      <div className="login-form">
        <div className="login-theme-control">
          <ThemeToggle />
        </div>
        <div>
          <Badge tone="green">
            {review?.enabled ? "Проверка прототипа" : "Единый учёт"}
          </Badge>
          <h2>{showRoles ? "Выберите роль" : "Вход в хозяйство"}</h2>
          <p className="muted">
            {showRoles
              ? "Вход без пароля. Роль можно сменить в боковом меню."
              : "Войдите под своей учётной записью сотрудника."}
          </p>
          {showRoles ? (
            <>
              <ReviewRolePicker review={review} onSwitch={onLogin} />
              <UiButton
                variant="ghost"
                className="mt-4 w-full whitespace-normal"
                onClick={() => {
                  setError("");
                  setPasswordLogin(true);
                }}
              >
                Войти по логину и паролю
              </UiButton>
            </>
          ) : (
            <>
              <form onSubmit={submit}>
                <div className="field">
                  <Label htmlFor="login-username">Логин</Label>
                  <Input
                    id="login-username"
                    name="username"
                    autoComplete="username"
                    autoFocus={passwordLogin}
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
              {review?.enabled ? (
                <UiButton
                  variant="ghost"
                  className="mt-4 w-full whitespace-normal"
                  disabled={busy}
                  onClick={() => {
                    setError("");
                    setPasswordLogin(false);
                  }}
                >
                  Вернуться к выбору роли
                </UiButton>
              ) : (
                <p className="small muted">
                  Для получения доступа обратитесь к администратору хозяйства.
                </p>
              )}
            </>
          )}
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
    <section className="dashboard-toolbar" aria-label="Быстрые действия">
      <h2>Найти животное</h2>
      <AnimalPicker
        onChoose={(a) => go("animals/" + a.id)}
        placeholder="Бирка, номер или кличка"
      />
      <div className="dashboard-toolbar-actions">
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
        <UiButton variant="outline" asChild>
          <a href="#animals">
            Все животные <ArrowRight size={16} />
          </a>
        </UiButton>
      </div>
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
  const [rev, setRev] = useState(0),
    [creatingTask, setCreatingTask] = useState(false);
  const { data, error, loading } = useData<DashboardData>("/dashboard/", rev);
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox text={error} />;
  if (!data) return null;
  return (
    <React.Suspense fallback={<Loading />}>
      <DashboardView
        data={data}
        user={user}
        revision={rev}
        onCreateTask={() => setCreatingTask(true)}
        daily={
          <DailyActions user={user} onSaved={() => setRev((x) => x + 1)} />
        }
        events={
          <EventRows events={data.recent_events.slice(0, 4)} user={user} />
        }
      />
      {creatingTask && can(user, "tasks.manage") && (
        <TaskForm
          onClose={() => {
            setCreatingTask(false);
            setRev((x) => x + 1);
          }}
        />
      )}
    </React.Suspense>
  );
}

function openAnimalRow(
  event: React.MouseEvent<HTMLTableRowElement>,
  id: string,
) {
  if (
    (event.button !== 0 && event.button !== 1) ||
    event.defaultPrevented ||
    (event.target instanceof Element &&
      event.target.closest(
        "a, button, input, select, textarea, [role=button]",
      )) ||
    window.getSelection()?.toString()
  )
    return;
  event.preventDefault();
  if (event.button === 1 || event.ctrlKey || event.metaKey || event.shiftKey) {
    window.open("#animals/" + id, "_blank", "noopener");
  } else {
    go("animals/" + id);
  }
}

function AnimalTable({ animals }: { animals: Animal[] }) {
  return (
    <div className="table-wrap">
      <Table className="animal-table">
        <TableHeader>
          <TableRow>
            <TableHead>Животное</TableHead>
            <TableHead>Инвентарный №</TableHead>
            <TableHead>Дата рождения</TableHead>
            <TableHead>Группа</TableHead>
            <TableHead>Статус</TableHead>
            <TableHead>Проверка данных</TableHead>
            <TableHead>Паспорт</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {animals.map((a) => (
            <TableRow
              key={a.id}
              className="animal-row"
              onMouseDown={(event) => {
                if (
                  event.button === 1 &&
                  !(
                    event.target instanceof Element && event.target.closest("a")
                  )
                )
                  event.preventDefault();
              }}
              onClick={(event) => openAnimalRow(event, a.id)}
              onAuxClick={(event) => openAnimalRow(event, a.id)}
            >
              <TableCell>
                <div className="animal-link">
                  <span className="animal-avatar">
                    <Tag size={17} aria-hidden="true" />
                  </span>
                  <span>
                    <strong>{a.inj || "Бирка не указана"}</strong>
                    <small>{a.name || "Без клички"}</small>
                  </span>
                </div>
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
                {a.needs_review ? (
                  <span
                    className="review-mark"
                    title="Идентификаторы требуют проверки"
                  >
                    <AlertCircle size={16} aria-hidden="true" />
                    Нужна проверка
                  </span>
                ) : (
                  <span aria-label="Проверка не отмечена">—</span>
                )}
              </TableCell>
              <TableCell>
                <a
                  className="animal-row-open"
                  href={"#animals/" + a.id}
                  aria-label={`Открыть паспорт · ${a.inj || `инв. № ${a.inventory}`}${a.name ? ` · ${a.name}` : ""}`}
                >
                  Открыть паспорт
                  <ArrowUpRight size={17} aria-hidden="true" />
                </a>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
function Animals({ user }: { user: User }) {
  const initial = new URLSearchParams(location.hash.split("?")[1] || "");
  const [view, setView] = useState("table");
  const [q, setQ] = useState(initial.get("q") || ""),
    [search, setSearch] = useState(initial.get("q") || ""),
    [status, setStatus] = useState(initial.get("status") || ""),
    [group, setGroup] = useState(initial.get("group") || ""),
    [review, setReview] = useState(initial.get("review") === "1"),
    [n, setN] = useState(1),
    [create, setCreate] = useState(false),
    [rev, setRev] = useState(0);
  useEffect(() => {
    if (q === search) return;
    const t = setTimeout(() => {
      setSearch(q);
      setN(1);
    }, 250);
    return () => clearTimeout(t);
  }, [q, search]);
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
      <PageHeader
        title="Животные"
        count={data ? num(data.count) : "…"}
        countLabel="Карточек"
      >
        {can(user, "export") && (
          <CsvExportButton
            query={params.toString()}
            disabled={loading || q !== search}
          />
        )}
        {can(user, "animals.create") && (
          <Button onClick={() => setCreate(true)}>
            <Plus size={18} /> Новая карточка
          </Button>
        )}
      </PageHeader>
      <section className="panel no-pad registry-panel">
        <div className="registry-toolbar">
          <div>
            <strong>Реестр животных</strong>
            <span>Карточки и история вашего стада</span>
          </div>
          <div className="view-switch" role="group" aria-label="Вид реестра">
            <UiButton
              variant="ghost"
              size="sm"
              aria-pressed={view === "table"}
              onClick={() => setView("table")}
            >
              <List size={16} />
              Таблица
            </UiButton>
            <UiButton
              variant="ghost"
              size="sm"
              aria-pressed={view === "cards"}
              onClick={() => setView("cards")}
            >
              <LayoutGrid size={16} />
              Карточки
            </UiButton>
          </div>
        </div>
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
          <AppSelect
            aria-label="Статус"
            value={status}
            onValueChange={(value) => {
              setStatus(value);
              setN(1);
            }}
          >
            <AppSelectOption value="">Все статусы</AppSelectOption>
            {refs?.statuses.map((x: string) => (
              <AppSelectOption key={x} value={x}>
                {x}
              </AppSelectOption>
            ))}
          </AppSelect>
          <AppSelect
            aria-label="Группа"
            value={group}
            onValueChange={(value) => {
              setGroup(value);
              setN(1);
            }}
          >
            <AppSelectOption value="">Все группы</AppSelectOption>
            {refs?.groups.map((x: string) => (
              <AppSelectOption key={x} value={x}>
                {x}
              </AppSelectOption>
            ))}
          </AppSelect>
          <AppSelect
            aria-label="Проверка данных"
            value={review ? "review" : ""}
            onValueChange={(value) => {
              setReview(value === "review");
              setN(1);
            }}
          >
            <AppSelectOption value="">Все записи</AppSelectOption>
            <AppSelectOption value="review">Нужна проверка</AppSelectOption>
          </AppSelect>
        </div>
        {(q || status || group || review) && (
          <div className="active-filters">
            <span>
              Фильтры:{" "}
              {[q && `Поиск: ${q}`, status, group, review && "Нужна проверка"]
                .filter(Boolean)
                .join(" · ")}
            </span>
            <UiButton
              variant="ghost"
              size="sm"
              onClick={() => {
                setQ("");
                setSearch("");
                setStatus("");
                setGroup("");
                setReview(false);
                setN(1);
              }}
            >
              Сбросить
            </UiButton>
          </div>
        )}
        <ErrorBox text={error} />
        {loading ? (
          <Loading />
        ) : data?.results.length ? (
          view === "cards" ? (
            <AnimalCards animals={data.results} />
          ) : (
            <AnimalTable animals={data.results} />
          )
        ) : (
          <Empty
            text="Карточки не найдены"
            hint="Измените фильтры или загрузите данные хозяйства."
          />
        )}
        {data && <Pager data={data} onChange={setN} loading={loading} />}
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
      reason: "",
    }),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [mother, setMother] = useState<ParentSelection | null>(
    animal?.mother_id
      ? { id: animal.mother_id, label: animal.mother_label || "Выбранная мать" }
      : null,
  );
  const [father, setFather] = useState<ParentSelection | null>(
    animal?.father_id
      ? {
          id: String(animal.father_id),
          label: animal.father_label || "Выбранный бык",
        }
      : null,
  );
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const a = await api<Animal>(
        animal ? `/animals/${animal.id}/` : "/animals/",
        {
          method: animal ? "PATCH" : "POST",
          body: JSON.stringify({
            ...v,
            version: animal?.version,
            ...((mother?.id || null) !== (animal?.mother_id || null)
              ? { mother_id: mother?.id || null }
              : {}),
            ...((father?.id || null) !==
            (animal?.father_id ? String(animal.father_id) : null)
              ? { father_id: father?.id || null }
              : {}),
          }),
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
          ].map(([key, label, type]) => (
            <Field
              key={key}
              name={key}
              label={label}
              type={type}
              hint={
                key === "inj"
                  ? "Номер бирки — основной идентификатор животного. При замене номера его прежнее значение остаётся в истории и поиске."
                  : undefined
              }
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
          <ParentPicker
            kind="mother"
            value={mother}
            onChange={setMother}
            animalId={animal?.id}
            birthDate={v.birth_date}
          />
          <ParentPicker
            kind="father"
            value={father}
            onChange={setFather}
            birthDate={v.birth_date}
          />
        </div>
        {animal && (
          <Field
            name="reason"
            label="Причина исправления"
            type="textarea"
            required
            value={v.reason}
            onChange={(x) => setV({ ...v, reason: x })}
          />
        )}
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
      <div className="modal-actions event-actions">
        <UiButton variant="outline" onClick={() => setAction("versions")}>
          <History size={16} />
          История изменений
        </UiButton>
        {writes && can(user, "events.edit") && !e.voided_at && (
          <UiButton variant="outline" onClick={edit}>
            <Pencil size={16} />
            Исправить событие
          </UiButton>
        )}
        {writes && can(user, "events.void") && (
          <UiButton variant="outline" onClick={() => setAction("status")}>
            {e.voided_at ? <RotateCcw size={16} /> : <Ban size={16} />}
            {e.voided_at ? "Восстановить" : "Аннулировать"}
          </UiButton>
        )}
        {writes &&
          e.kind === "calving" &&
          !e.voided_at &&
          !e.calves?.length &&
          can(user, "calves.create") && (
            <UiButton variant="outline" onClick={() => setAction("calves")}>
              <Baby size={16} />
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
  const detailsTrigger = useRef<HTMLButtonElement | null>(null);
  const selected = events.find((e) => e.id === open);
  if (!events.length) return <Empty text="Событий по этому фильтру нет" />;
  return (
    <>
      <div className="event-list">
        {events.map((e) => (
          <Card
            className="event-card"
            key={e.id}
            role="article"
            aria-labelledby={`event-title-${e.id}`}
          >
            <CardContent className="event-card-content">
              <div
                className={"event-dot event-card-icon " + e.kind}
                aria-hidden="true"
              >
                {React.createElement(
                  (
                    {
                      milk: Milk,
                      treatment: Stethoscope,
                      vet: Syringe,
                      movement: Truck,
                      departure: ArrowUpRight,
                      calving: Baby,
                      insemination: Dna,
                    } as Record<string, typeof CalendarDays>
                  )[e.kind] || CalendarDays,
                  { size: 17 },
                )}
              </div>
              <div className="event-card-heading">
                <div className="event-card-title">
                  <h3 id={`event-title-${e.id}`}>
                    {kinds[e.kind] || "Событие"}
                  </h3>
                  {e.voided_at && <Badge>Аннулировано</Badge>}
                </div>
                <div className="event-card-context">
                  <span className="event-card-date">
                    <CalendarDays size={14} aria-hidden="true" />
                    <time dateTime={e.date}>{day(e.date)}</time>
                  </span>
                  <EventAnimalLink event={e} user={user} />
                </div>
              </div>
              <dl className="event-card-metrics">
                {eventSummary(e).map(([key, value]) => (
                  <div key={key}>
                    <dt>{metricLabels[key] || labels[key] || key}</dt>
                    <dd>
                      {eventValue(key, value)}
                      {metricUnits[key] && ` ${metricUnits[key]}`}
                    </dd>
                  </div>
                ))}
              </dl>
              <UiButton
                variant="outline"
                className="event-card-open"
                aria-label={`Подробности: ${kinds[e.kind]}, ${day(e.date)}, ${e.animal_label || "без связи с животным"}`}
                onClick={(event) => {
                  detailsTrigger.current = event.currentTarget;
                  setOpen(e.id);
                }}
              >
                Подробности <ChevronRight size={16} />
              </UiButton>
            </CardContent>
          </Card>
        ))}
      </div>
      {selected && (
        <EventDetails
          event={selected}
          user={user}
          onClose={() => setOpen(null)}
          onCloseAutoFocus={(event) => {
            if (detailsTrigger.current?.isConnected) {
              event.preventDefault();
              detailsTrigger.current.focus();
            }
          }}
        />
      )}
    </>
  );
}

const summaryFields: Record<string, string[]> = {
  milk: ["milk_kg", "fat", "protein", "scc", "dim"],
  treatment: ["diagnosis", "drug", "dose", "withdrawal_days"],
  vet: ["procedure", "result", "vet"],
  movement: ["from_group", "to_group", "reason"],
  departure: ["departure_type", "reason", "act"],
  calving: ["lactation", "course", "calf_sex", "weight"],
  insemination: ["bull", "technician", "ultrasound_result"],
};
const metricLabels: Record<string, string> = {
  milk_kg: "Удой",
  fat: "Жир",
  protein: "Белок",
  scc: "Соматические клетки",
  weight: "Вес",
  course_days: "Курс",
  withdrawal_days: "Ожидание по молоку",
};
const metricUnits: Record<string, string> = {
  milk_kg: "кг/сут.",
  fat: "%",
  protein: "%",
  scc: "тыс./мл",
  weight: "кг",
  course_days: "дн.",
  withdrawal_days: "дн.",
};
function eventSummary(e: Event) {
  return [
    ...new Set([...(summaryFields[e.kind] || []), ...Object.keys(e.payload)]),
  ]
    .filter(
      (key) =>
        key !== "calf_id" &&
        e.payload[key] !== undefined &&
        e.payload[key] !== null &&
        e.payload[key] !== "",
    )
    .slice(0, 4)
    .map((key) => [key, e.payload[key]] as const);
}
function eventValue(key: string, value: unknown) {
  if (key === "ultrasound_date" && typeof value === "string") return day(value);
  if (typeof value === "number")
    return value.toLocaleString("ru-RU", { maximumFractionDigits: 20 });
  if (typeof value === "boolean") return value ? "Да" : "Нет";
  return fmt(value);
}
function EventAnimalLink({
  event: e,
  user,
  onNavigate,
}: {
  event: Event;
  user: User;
  onNavigate?: () => void;
}) {
  if (!e.animal_id) return <Badge tone="amber">Связь не определена</Badge>;
  const text = `Животное ${e.animal_label || "без номера"}`;
  return can(user, "animals.view") ? (
    <a
      className="event-animal-link"
      href={`#animals/${e.animal_id}`}
      onClick={onNavigate}
    >
      <Tag size={14} aria-hidden="true" />
      {text}
      <ArrowUpRight size={13} aria-hidden="true" />
    </a>
  ) : (
    <span>{text}</span>
  );
}
function EventDetails({
  event: e,
  user,
  onClose,
  onCloseAutoFocus,
}: {
  event: Event;
  user: User;
  onClose: () => void;
  onCloseAutoFocus: React.ComponentProps<
    typeof DialogContent
  >["onCloseAutoFocus"];
}) {
  return (
    <Window
      title={kinds[e.kind] || "Событие"}
      description={`Событие от ${day(e.date)} · версия ${e.version}`}
      onClose={onClose}
      onCloseAutoFocus={onCloseAutoFocus}
    >
      <div className="event-detail-content">
        <div className="event-detail-context">
          <EventAnimalLink event={e} user={user} onNavigate={onClose} />
          {e.voided_at && <Badge>Аннулировано</Badge>}
        </div>
        {e.voided_at && (
          <p className="notice">Причина аннулирования: {e.void_reason}</p>
        )}
        <section>
          <h3>Данные события</h3>
          {Object.keys(e.payload).some((key) => key !== "calf_id") ? (
            <dl className="event-detail-fields">
              {Object.entries(e.payload)
                .filter(([key]) => key !== "calf_id")
                .map(([key, value]) => (
                  <div key={key}>
                    <dt>{labels[key] || key}</dt>
                    <dd>{eventValue(key, value)}</dd>
                  </div>
                ))}
            </dl>
          ) : (
            <p className="muted">Дополнительные данные не указаны.</p>
          )}
        </section>
        {!!e.calves?.length && (
          <section>
            <h3>Паспорта телят</h3>
            <div className="event-detail-calves">
              {e.calves.map((calf) => (
                <a
                  key={calf.id}
                  className="event-animal-link"
                  href={`#animals/${calf.id}`}
                  onClick={onClose}
                >
                  <Baby size={16} />
                  {calf.inj || `Инв. № ${calf.inventory}`}
                  <ArrowUpRight size={14} />
                </a>
              ))}
            </div>
          </section>
        )}
        <section>
          <h3>Об этой записи</h3>
          <dl className="event-detail-fields">
            <div>
              <dt>Источник</dt>
              <dd>
                {e.source_sheet
                  ? `${e.source_sheet}${e.source_row ? ` · строка ${num(e.source_row)}` : ""}`
                  : "Внесено в приложении"}
              </dd>
            </div>
            <div>
              <dt>Автор</dt>
              <dd>{e.author || "—"}</dd>
            </div>
            {e.updated_by && (
              <div>
                <dt>Последнее изменение</dt>
                <dd>{e.updated_by}</dd>
              </div>
            )}
          </dl>
        </section>
        {Object.keys(e.raw).length > 0 && (
          <details className="event-source-details">
            <summary>
              <FileSpreadsheet size={16} />
              Исходная строка Excel
              <ChevronRight size={16} className="event-source-chevron" />
            </summary>
            <dl className="event-detail-fields">
              {Object.entries(e.raw).map(([key, value]) => (
                <div key={key}>
                  <dt>{key}</dt>
                  <dd>{fmt(value)}</dd>
                </div>
              ))}
            </dl>
          </details>
        )}
        <EventActions event={e} user={user} />
      </div>
    </Window>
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
        data && <EventRows events={data.results} user={user} />
      )}
      {data && <Pager data={data} onChange={setN} loading={loading} />}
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
    ["course", "textarea", false],
    ["calf_sex", "text", true],
    ["weight", "number", false],
    ["calf_inventory", "text", false],
    ["note", "textarea", false],
  ],
  milk: [
    ["milk_kg", "number", true],
    ["fat", "number", false],
    ["protein", "number", false],
    ["scc", "number", false],
    ["dim", "number", false],
  ],
  treatment: [
    ["diagnosis", "textarea", true],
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
    ["result", "textarea", false],
  ],
  movement: [
    ["from_group", "text", false],
    ["to_group", "text", true],
    ["reason", "textarea", false],
  ],
  departure: [
    ["departure_type", "text", true],
    ["reason", "textarea", true],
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
              type="textarea"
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
  // API паспорта берёт milk/calvings из herd_event этого животного, без voided_at.
  // Лактация ограничена датами соседних отёлов; средний удой — сумма пригодных
  // milk_kg / число измерений выбранного периода, а не суммарный надой за лактацию.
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
  const vals = points.map((p) => Number(p.milk_kg));
  return (
    <>
      <div className="section-head">
        <div>
          <h2>Контрольные дойки</h2>
          <p>Измеренный суточный удой, кг</p>
        </div>
        <AppSelect
          aria-label="Лактация"
          value={selected}
          onValueChange={(value) => setSelected(value)}
        >
          <AppSelectOption value="all">Вся история</AppSelectOption>
          {calvings.map((c, i) => (
            <AppSelectOption key={i} value={i}>
              Лактация {fmt(c.lactation)} · с {day(c.date)}
            </AppSelectOption>
          ))}
        </AppSelect>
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
          <React.Suspense fallback={<Loading />}>
            <MilkTrend points={points} />
          </React.Suspense>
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
      <PageHeader
        className="passport-page-head"
        title={a.name || a.inj || "Животное без бирки"}
      >
        {user.write_kinds.length > 0 && (
          <UiButton size="lg" onClick={() => setEvent(true)}>
            <Plus size={18} />
            Добавить событие
          </UiButton>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <UiButton
              variant="outline"
              size="lg"
              aria-label="Действия с паспортом"
            >
              <MoreHorizontal size={18} />
              Действия
            </UiButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-60">
            {can(user, "animals.edit") && (
              <DropdownMenuItem onSelect={() => setEdit(true)}>
                <Pencil size={16} />
                Исправить карточку
              </DropdownMenuItem>
            )}
            {can(user, "tasks.manage") && (
              <DropdownMenuItem onSelect={() => setPlanning(true)}>
                <CalendarDays size={16} />
                Запланировать задачу
              </DropdownMenuItem>
            )}
            {can(user, "tasks.view") && (
              <DropdownMenuItem
                onSelect={() => go(`operations?animal=${a.id}`)}
              >
                <ClipboardList size={16} />
                Задачи животного
              </DropdownMenuItem>
            )}
            {can(user, "passport.export") && (
              <DropdownMenuItem
                onSelect={() =>
                  window.open(
                    `/api/animals/${a.id}/report/`,
                    "_blank",
                    "noopener,noreferrer",
                  )
                }
              >
                <Printer size={16} />
                Печатать паспорт
              </DropdownMenuItem>
            )}
            {can(user, "issues.flag") && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => setReport(true)}>
                  <ShieldAlert size={16} />
                  Отметить проблему
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </PageHeader>
      <PassportIdentity animal={a} />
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
            onClick={() => go("issues?animal=" + a.id + "&status=unresolved")}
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

function Issues({ user, query }: { user: User; query: string }) {
  const issueTrigger = useRef<HTMLButtonElement | null>(null);
  const params = new URLSearchParams(query);
  const animal = params.get("animal") || "",
    category = params.get("category") || "",
    status = params.get("status") || (animal ? "unresolved" : "open"),
    search = params.get("q") || "",
    n = Math.max(1, parseInt(params.get("page") || "1", 10) || 1);
  const [q, setQ] = useState(search),
    [chosenAnimal, setChosenAnimal] = useState<AnimalSelection | null>(null),
    [selected, setSelected] = useState<Issue | null>(null),
    [rev, setRev] = useState(0);
  function updateFilters(changes: Record<string, string>, resetPage = true) {
    const next = new URLSearchParams({
      q: search,
      category,
      status,
      animal,
      page: String(n),
      ...changes,
    });
    if (resetPage) next.set("page", "1");
    for (const [key, value] of [...next.entries()])
      if (!value) next.delete(key);
    window.history.replaceState(null, "", `#issues?${next}`);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  }
  useEffect(() => setQ(search), [search]);
  useEffect(() => setSelected(null), [query]);
  useEffect(() => {
    if (q.trim() === search) return;
    const timer = setTimeout(() => updateFilters({ q: q.trim() }), 250);
    return () => clearTimeout(timer);
  }, [q, search, query]);
  const filters = new URLSearchParams({
    q: search,
    category,
    status,
    animal,
    page: String(n),
  }).toString();
  const { data, error, loading } = useData<
    Page<Issue> & { filter_animal: AnimalSelection | null }
  >(`/issues/?${filters}`, rev);
  const activeAnimal = animal
    ? chosenAnimal?.id === animal
      ? chosenAnimal
      : data?.filter_animal?.id === animal
        ? data.filter_animal
        : null
    : null;
  const pending = loading || q.trim() !== search;
  const statusLabels: Record<string, string> = {
    open: "Открытые",
    unresolved: "Открытые и отложенные",
    resolved: "Решены",
    deferred: "Отложены",
    all: "Все статусы",
  };
  const hasFilters = !!(q || category || animal || status !== "open");
  return (
    <>
      <PageHeader title="Проверка данных">
        <Badge tone="amber">
          {data && !pending && !error ? num(data.count) : "…"} замечаний
        </Badge>
      </PageHeader>
      <div className="notice">
        Сотрудники отмечают вопросы к данным и дополняют паспорта. Главный
        администратор сравнивает карточки, подтверждает объединение или
        отмечает, что это разные животные. Каждое решение сохраняется.
      </div>
      <section className="panel no-pad issues-panel">
        <div className="filters">
          <label className="search">
            <Search size={18} aria-hidden="true" />
            <Input
              aria-label="Поиск замечаний"
              placeholder="Бирка, номер, кличка или текст замечания"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
          {can(user, "animals.view") && (
            <AnimalSelect
              filter
              value={activeAnimal}
              placeholder={animal ? "Выбранное животное" : "Все животные"}
              onChange={(value) => {
                setChosenAnimal(value);
                updateFilters({ animal: value.id });
              }}
              onClear={() => {
                setChosenAnimal(null);
                updateFilters({ animal: "" });
              }}
            />
          )}
          <AppSelect
            aria-label="Категория проблемы"
            value={category}
            onValueChange={(value) => {
              updateFilters({ category: value });
            }}
          >
            <AppSelectOption value="">Все категории</AppSelectOption>
            {Object.entries(categories).map(([k, v]) => (
              <AppSelectOption key={k} value={k}>
                {v}
              </AppSelectOption>
            ))}
          </AppSelect>
          <AppSelect
            aria-label="Статус проверки"
            value={status}
            onValueChange={(value) => {
              updateFilters({ status: value });
            }}
          >
            {Object.entries(statusLabels).map(([key, label]) => (
              <AppSelectOption key={key} value={key}>
                {label}
              </AppSelectOption>
            ))}
          </AppSelect>
        </div>
        {hasFilters && (
          <div className="active-filters issue-active-filters">
            <span>
              {[
                animal &&
                  (activeAnimal
                    ? `Животное: ${[activeAnimal.inj && `Бирка ${activeAnimal.inj}`, activeAnimal.inventory && `Инв. № ${activeAnimal.inventory}`, activeAnimal.name].filter(Boolean).join(" · ")}`
                    : "Животное: выбранная карточка"),
                search && `Поиск: ${search}`,
                category && categories[category],
                statusLabels[status],
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
            <div className="issue-filter-actions">
              {animal && (
                <UiButton
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setChosenAnimal(null);
                    updateFilters({ animal: "" });
                  }}
                >
                  Все животные
                </UiButton>
              )}
              <UiButton
                variant="ghost"
                size="sm"
                onClick={() => {
                  setQ("");
                  setChosenAnimal(null);
                  updateFilters({
                    q: "",
                    category: "",
                    status: "open",
                    animal: "",
                  });
                }}
              >
                Сбросить фильтры
              </UiButton>
            </div>
          </div>
        )}
        <ErrorBox text={error} />
        {pending ? (
          <Loading />
        ) : error ? null : data?.results.length ? (
          <ul className="issue-entries" aria-label="Замечания к данным">
            {data.results.map((i) => (
              <IssueListItem
                key={i.id}
                issue={i}
                categoryLabel={categories[i.category] || i.category}
                showStatus={status === "all" || status === "unresolved"}
                onOpen={(trigger) => {
                  issueTrigger.current = trigger;
                  setSelected(i);
                }}
              />
            ))}
          </ul>
        ) : (
          <Empty text="Замечаний по этому фильтру нет" />
        )}
        {data && !error && (
          <Pager
            data={data}
            onChange={(page) => updateFilters({ page: String(page) }, false)}
            loading={pending}
          />
        )}
      </section>
      {selected && (
        <ReviewIssue
          issue={selected}
          user={user}
          onClose={() => setSelected(null)}
          onCloseAutoFocus={(event) => {
            if (issueTrigger.current?.isConnected) {
              event.preventDefault();
              issueTrigger.current.focus();
            }
          }}
          onSave={() => {
            setSelected(null);
            setRev(rev + 1);
          }}
        />
      )}
    </>
  );
}

function Imports() {
  // herd_importbatch.report хранит снимок первоначального переноса: число
  // созданных herd_animal и herd_event, разделённых по наличию animal_id.
  // Сумма строк листов — исходные строки Excel, а не текущий размер базы.
  const { data, error, loading } = useData<any[]>("/imports/");
  return (
    <>
      <PageHeader title="Исходные данные" />
      <ExcelImport />
      <section className="panel">
        <h2 className="mb-5">История загрузок</h2>
        {loading ? (
          <Loading />
        ) : error ? (
          <ErrorBox text={error} />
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
                <Card className="import-metric">
                  <span>Карточек</span>
                  <strong>{num(b.report.animals)}</strong>
                </Card>
                <Card className="import-metric">
                  <span>Связанных событий</span>
                  <strong>{num(b.report.linked_events)}</strong>
                </Card>
                <Card className="import-metric">
                  <span>Без связи</span>
                  <strong>{num(b.report.unlinked_events)}</strong>
                </Card>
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
      <PageHeader title="Ограничения по молоку" />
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
        type="textarea"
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
function App() {
  const [review, setReview] = useState<ReviewStatus | null>(null);
  const [user, setUser] = useState<User | null>(null),
    [ready, setReady] = useState(false),
    [logoutError, setLogoutError] = useState("");
  const route = useRoute(),
    [path, query = ""] = route.split("?"),
    section = path.split("/")[0];
  useEffect(() => {
    Promise.all([
      api<User>("/me/")
        .then(setUser)
        .catch(() => {}),
      api<ReviewStatus>("/review/")
        .then(setReview)
        .catch(() => {}),
    ]).finally(() => setReady(true));
  }, []);
  useEffect(() => {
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
  if (!user) return <Login onLogin={setUser} review={review} />;
  return (
    <AppShell
      key={user.id}
      user={user}
      route={route}
      reviewControl={
        review?.enabled
          ? (compact) => (
              <ReviewRolePicker
                review={review}
                user={user}
                compact={compact}
                onSwitch={(next) => {
                  setLogoutError("");
                  setUser(next);
                  go("overview");
                }}
              />
            )
          : undefined
      }
      onLogout={async () => {
        try {
          await post("/logout/", {});
          setUser(null);
        } catch (e) {
          setLogoutError(message(e));
        }
      }}
    >
      <ErrorBox text={logoutError} />
      <React.Suspense fallback={<Loading />}>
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
            <Animals key={query} user={user} />
          )
        ) : section === "events" ? (
          <>
            <PageHeader title="Журнал событий">
              <Button onClick={() => go("animals")}>
                Выбрать животное <ArrowRight size={17} />
              </Button>
            </PageHeader>
            <section className="panel">
              <EventList user={user} />
            </section>
          </>
        ) : section === "issues" ? (
          <Issues user={user} query={query} />
        ) : section === "staff" ? (
          <StaffPage current={user} />
        ) : section === "imports" ? (
          <Imports />
        ) : section === "holds" ? (
          <Holds user={user} />
        ) : section === "audit" ? (
          path.split("/")[1] ? (
            <AuditReport
              key={path}
              id={path.split("/")[1]}
              query={query}
              user={user}
            />
          ) : (
            <AuditLog key={query} initialQuery={query} />
          )
        ) : (
          <Empty text="Страница не найдена" />
        )}
      </React.Suspense>
    </AppShell>
  );
}
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ThemeProvider>
      <App />
      <Toaster />
    </ThemeProvider>
  </React.StrictMode>,
);

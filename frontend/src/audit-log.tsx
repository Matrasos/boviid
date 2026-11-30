import { useRef, useState } from "react";
import {
  ArrowUpRight,
  CalendarDays,
  ChevronRight,
  History,
  LoaderCircle,
  Search,
  UserRound,
} from "lucide-react";
import { useData } from "./api";
import type { Page } from "./types";
import { actionLabels } from "./workflow";
import { isRecord, type AuditRecord } from "@/lib/audit-data";
import { AuditDetails } from "@/components/audit-details";
import { PageHeader } from "@/components/page-header";
import { Pager } from "@/components/pager";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AppSelect, AppSelectOption } from "@/components/app-select";
import { DatePicker } from "@/components/date-picker";
import { ErrorMessage, Window } from "@/components/workflow-ui";

type AuditEntry = {
  id: number;
  action: string;
  username: string;
  full_name?: string;
  created_at: string;
  details: AuditRecord;
  animal_id: string | null;
  animal_label: string | null;
};
const timestamp = (entry: AuditEntry) =>
  new Date(entry.created_at).toLocaleString("ru-RU", {
    timeZone: "Asia/Qyzylorda",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
const actor = (entry: AuditEntry) => entry.full_name?.trim() || entry.username;
function subject(entry: AuditEntry): string {
  const d = entry.details,
    after = isRecord(d.after) ? d.after : {},
    before = isRecord(d.before) ? d.before : {};
  if (entry.action.startsWith("user."))
    return `Сотрудник: ${after.full_name || before.full_name || d.username || after.username || "ФИО не указано"}`;
  if (entry.action.startsWith("role."))
    return `Роль: ${after.name || d.name || before.name || "Без названия"}`;
  if (entry.animal_id) return `Животное: ${entry.animal_label || "Без номера"}`;
  if (entry.action.startsWith("task."))
    return String(after.title || before.title || d.title || "План работ");
  if (entry.action.startsWith("session.")) return "Учётная запись сотрудника";
  if (entry.action.startsWith("import.")) return "Исходные данные";
  if (entry.action.startsWith("operations."))
    return "Производственный контроль";
  return "Запись хозяйства";
}

export function AuditLog() {
  const [n, setN] = useState(1),
    [q, setQ] = useState(""),
    [action, setAction] = useState(""),
    [from, setFrom] = useState(""),
    [to, setTo] = useState("");
  const [selected, setSelected] = useState<AuditEntry | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const { data, error, loading } = useData<Page<AuditEntry>>(
    "/audit/?" + new URLSearchParams({ page: String(n), q, action, from, to }),
  );
  return (
    <>
      <PageHeader title="История действий" />
      <section className="panel audit-panel">
        <div className="filters">
          <label className="search">
            <Search size={18} aria-hidden="true" />
            <Input
              aria-label="Поиск по сотруднику или бирке"
              placeholder="Сотрудник или бирка"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setN(1);
              }}
            />
          </label>
          <AppSelect
            aria-label="Действие"
            value={action}
            onValueChange={(v) => {
              setAction(v);
              setN(1);
            }}
          >
            <AppSelectOption value="">Все действия</AppSelectOption>
            {Object.entries(actionLabels).map(([key, label]) => (
              <AppSelectOption key={key} value={key}>
                {label}
              </AppSelectOption>
            ))}
          </AppSelect>
          <DatePicker
            aria-label="С даты"
            placeholder="С даты"
            value={from}
            onValueChange={(v) => {
              setFrom(v);
              setN(1);
            }}
          />
          <DatePicker
            aria-label="По дату"
            placeholder="По дату"
            value={to}
            onValueChange={(v) => {
              setTo(v);
              setN(1);
            }}
          />
        </div>
        <ErrorMessage text={error} />
        {loading ? (
          <div className="audit-empty" role="status">
            <LoaderCircle
              size={24}
              className="animate-spin"
              aria-hidden="true"
            />
            Загрузка истории…
          </div>
        ) : (
          !error &&
          (data?.results.length ? (
            <ul className="audit-entries" aria-label="Записи истории действий">
              {data.results.map((entry) => (
                <li className="audit-entry" key={entry.id}>
                  <div className="audit-entry-icon" aria-hidden="true">
                    <History size={20} />
                  </div>
                  <div className="audit-entry-body">
                    <h2>{actionLabels[entry.action] || entry.action}</h2>
                    <p className="audit-subject">{subject(entry)}</p>
                    <div className="audit-entry-meta">
                      <span>
                        <UserRound size={15} aria-hidden="true" />
                        {actor(entry)}
                      </span>
                      <time dateTime={entry.created_at}>
                        <CalendarDays size={15} aria-hidden="true" />
                        {timestamp(entry)}
                      </time>
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    className="audit-open"
                    aria-label={`Подробности записи №${entry.id}`}
                    onClick={(e) => {
                      trigger.current = e.currentTarget;
                      setSelected(entry);
                    }}
                  >
                    Подробности
                    <ChevronRight size={16} aria-hidden="true" />
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="audit-empty">
              <History size={26} aria-hidden="true" />
              <strong>
                {q || action || from || to
                  ? "По этим фильтрам записей нет"
                  : "История действий пока пуста"}
              </strong>
            </div>
          ))
        )}
        {data && !error && (
          <Pager data={data} onChange={setN} loading={loading} />
        )}
      </section>
      {selected && (
        <Window
          title={actionLabels[selected.action] || selected.action}
          description={`Запись журнала №${selected.id}`}
          onClose={() => setSelected(null)}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            trigger.current?.focus();
          }}
        >
          <dl className="audit-modal-meta">
            <div>
              <dt>
                <UserRound size={16} aria-hidden="true" />
                Кто выполнил
              </dt>
              <dd>{actor(selected)}</dd>
            </div>
            <div>
              <dt>
                <CalendarDays size={16} aria-hidden="true" />
                Дата и время
              </dt>
              <dd>{timestamp(selected)}</dd>
            </div>
            <div className="audit-modal-subject">
              <dt>Объект изменения</dt>
              <dd>{subject(selected)}</dd>
            </div>
          </dl>
          <AuditDetails details={selected.details} />
          <div className="modal-actions">
            <Button variant="outline" onClick={() => setSelected(null)}>
              Закрыть
            </Button>
            {selected.animal_id && (
              <Button asChild>
                <a
                  href={`#animals/${selected.animal_id}`}
                  onClick={() => setSelected(null)}
                >
                  Паспорт животного
                  <ArrowUpRight size={16} aria-hidden="true" />
                </a>
              </Button>
            )}
          </div>
        </Window>
      )}
    </>
  );
}

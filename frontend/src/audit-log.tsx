import { useRef, useState } from "react";
import {
  ArrowRight,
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
import {
  auditActor,
  auditSubject,
  auditTimestamp,
  type AuditEntry,
} from "@/lib/audit-entry";
import { AuditSummary } from "@/components/audit-summary";
import { AuditMetadata } from "@/components/audit-metadata";
import { PageHeader } from "@/components/page-header";
import { Pager } from "@/components/pager";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AppSelect, AppSelectOption } from "@/components/app-select";
import { DatePicker } from "@/components/date-picker";
import { ErrorMessage, Window } from "@/components/workflow-ui";

export function AuditLog({ initialQuery = "" }: { initialQuery?: string }) {
  const initial = new URLSearchParams(initialQuery);
  const [n, setN] = useState(
      Math.max(1, parseInt(initial.get("page") || "1", 10) || 1),
    ),
    [q, setQ] = useState(initial.get("q") || ""),
    [action, setAction] = useState(initial.get("action") || ""),
    [from, setFrom] = useState(initial.get("from") || ""),
    [to, setTo] = useState(initial.get("to") || "");
  const filters = new URLSearchParams({
    page: String(n),
    q,
    action,
    from,
    to,
  }).toString();
  const [selected, setSelected] = useState<AuditEntry | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const { data, error, loading } = useData<Page<AuditEntry>>(
    "/audit/?" + filters,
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
                    <p className="audit-subject">{auditSubject(entry)}</p>
                    <div className="audit-entry-meta">
                      <span>
                        <UserRound size={15} aria-hidden="true" />
                        {auditActor(entry)}
                      </span>
                      <time dateTime={entry.created_at}>
                        <CalendarDays size={15} aria-hidden="true" />
                        {auditTimestamp(entry)}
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
          <AuditMetadata entry={selected} />
          <AuditSummary details={selected.details} />
          <div className="modal-actions">
            <Button variant="outline" onClick={() => setSelected(null)}>
              Закрыть
            </Button>
            <Button asChild>
              <a
                href={`#audit/${selected.id}?${filters}`}
                onClick={(e) => {
                  if (
                    e.button === 0 &&
                    !e.ctrlKey &&
                    !e.metaKey &&
                    !e.shiftKey &&
                    !e.altKey
                  ) {
                    window.history.replaceState(null, "", `#audit?${filters}`);
                    setSelected(null);
                  }
                }}
              >
                Полный отчёт <ArrowRight size={16} aria-hidden="true" />
              </a>
            </Button>
          </div>
        </Window>
      )}
    </>
  );
}

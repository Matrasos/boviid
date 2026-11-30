import { ArrowRight } from "lucide-react";
import {
  auditChanges,
  auditLabel,
  auditText,
  isRecord,
  type AuditRecord,
  type AuditValue,
} from "@/lib/audit-data";

const shorten = (text: string, limit: number) =>
  text.length > limit ? text.slice(0, limit - 1).trimEnd() + "…" : text;
function shortValue(value: AuditValue | undefined, key: string) {
  if (Array.isArray(value)) return `Значений: ${value.length}`;
  if (isRecord(value)) return `Полей: ${Object.keys(value).length}`;
  return shorten(auditText(value, key), 64);
}

export function AuditSummary({ details }: { details: AuditRecord }) {
  const comparable = isRecord(details.before) && isRecord(details.after);
  const changes = comparable
    ? auditChanges(details.before as AuditRecord, details.after as AuditRecord)
    : [];
  const record = isRecord(details.after)
    ? details.after
    : isRecord(details.report)
      ? details.report
      : details;
  const fields = Object.entries(record).filter(
    ([key, value]) =>
      ![
        "before",
        "after",
        "reason",
        "note",
        "password_changed",
        "id",
        "version",
        "username",
      ].includes(key) &&
      !(key === "role" && record.role_name) &&
      value !== null &&
      value !== "",
  );
  const rows = comparable
    ? changes.map((change) => ({
        label: shorten(change.path.map(auditLabel).join(" · "), 100),
        before: shortValue(change.before, change.path.at(-1) || ""),
        after: shortValue(change.after, change.path.at(-1) || ""),
      }))
    : fields.map(([key, value]) => ({
        label: auditLabel(key),
        before: undefined,
        after: shortValue(value, key),
      }));
  const reason =
    typeof (details.reason || details.note) === "string"
      ? String(details.reason || details.note)
      : "";
  return (
    <section className="audit-summary" aria-label="Краткая запись">
      <h3>Кратко о записи</h3>
      {details.password_changed === true && <p>Пароль сотрудника изменён.</p>}
      {!!rows.length && (
        <dl className="audit-summary-fields">
          {rows.slice(0, 3).map((row, i) => (
            <div key={i}>
              <dt>{row.label}</dt>
              <dd>
                {row.before !== undefined && (
                  <>
                    <span className="audit-summary-before">{row.before}</span>
                    <ArrowRight size={14} aria-label="изменено на" />
                  </>
                )}
                <span>{row.after}</span>
              </dd>
            </div>
          ))}
        </dl>
      )}
      {!rows.length && (
        <p className="muted">
          {comparable
            ? "Значения полей не изменились."
            : "Дополнительных сведений у этой записи нет."}
        </p>
      )}
      {reason && (
        <p className="audit-summary-reason">
          <span className="muted">Основание: </span>
          {shorten(reason, 180)}
        </p>
      )}
      {rows.length > 3 && (
        <p className="muted">
          Ещё {rows.length - 3} {comparable ? "изменений" : "полей"} — в полном
          отчёте.
        </p>
      )}
    </section>
  );
}

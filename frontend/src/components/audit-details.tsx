import { ChevronDown } from "lucide-react";
import {
  auditChanges,
  auditLabel,
  auditText,
  isRecord,
  type AuditRecord,
  type AuditValue,
} from "@/lib/audit-data";

function Value({
  value,
  field = "",
}: {
  value: AuditValue | undefined;
  field?: string;
}) {
  if (Array.isArray(value))
    return value.length ? (
      <ul className="audit-value-list">
        {value.map((item, i) => (
          <li key={i}>
            <Value value={item} field={field} />
          </li>
        ))}
      </ul>
    ) : (
      <span className="muted">Нет значений</span>
    );
  if (isRecord(value))
    return Object.keys(value).length ? (
      <RecordFields data={value} />
    ) : (
      <span className="muted">Нет значений</span>
    );
  return <span className="audit-value">{auditText(value, field)}</span>;
}

export function RecordFields({ data }: { data: AuditRecord }) {
  return (
    <dl className="audit-record-fields">
      {Object.entries(data).map(([key, value]) => (
        <div key={key}>
          <dt>{auditLabel(key)}</dt>
          <dd>
            <Value value={value} field={key} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function AuditDetails({
  details: rawDetails,
  showFullRecord = true,
  showSavedData = true,
}: {
  details: Record<string, unknown>;
  showFullRecord?: boolean;
  showSavedData?: boolean;
}) {
  const details: AuditRecord = isRecord(rawDetails) ? rawDetails : {};
  const before = details.before,
    after = details.after;
  const comparable = isRecord(before) && isRecord(after);
  const changes = comparable ? auditChanges(before, after) : [];
  const notes = Object.fromEntries(
    Object.entries(details).filter(
      ([key, value]) =>
        ["reason", "note", "moved_events"].includes(key) &&
        value !== "" &&
        value !== null,
    ),
  );
  const passwordChanged = details.password_changed === true;
  const hasDetails = Object.keys(details).length > 0;
  return (
    <div className="audit-detail-content">
      {Object.keys(notes).length > 0 && (
        <div className="audit-note">
          <RecordFields data={notes} />
        </div>
      )}
      {passwordChanged && (
        <p className="audit-notice">Пароль сотрудника изменён.</p>
      )}
      {changes.length > 0 && (
        <section className="audit-changes" aria-label="Изменённые поля">
          <h3>Что изменилось</h3>
          <div className="audit-change-head" aria-hidden="true">
            <span>Поле</span>
            <span>Было</span>
            <span>Стало</span>
          </div>
          {changes.map((change) => (
            <div className="audit-change" key={change.path.join("/")}>
              <div className="audit-change-label">
                {change.path.map(auditLabel).join(" · ")}
              </div>
              <div className="audit-before">
                <span className="audit-mobile-label">Было</span>
                <Value value={change.before} field={change.path.at(-1)} />
              </div>
              <div className="audit-after">
                <span className="audit-mobile-label">Стало</span>
                <Value value={change.after} field={change.path.at(-1)} />
              </div>
            </div>
          ))}
        </section>
      )}
      {comparable && changes.length === 0 && !passwordChanged && (
        <p className="muted">Значения полей не изменились.</p>
      )}
      {showSavedData && !comparable && isRecord(after) && (
        <section className="audit-created">
          <h3>Сохранённые данные</h3>
          <RecordFields data={after} />
        </section>
      )}
      {!hasDetails && (
        <p className="muted">Дополнительных сведений у этой записи нет.</p>
      )}
      {showFullRecord && hasDetails && (
        <details
          className="audit-full-record"
          open={!comparable && !isRecord(after)}
        >
          <summary>
            Полная запись <ChevronDown size={16} aria-hidden="true" />
          </summary>
          <RecordFields data={details} />
        </details>
      )}
    </div>
  );
}

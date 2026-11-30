import { CalendarDays, UserRound } from "lucide-react";
import {
  auditActor,
  auditSubject,
  auditTimestamp,
  type AuditEntry,
} from "@/lib/audit-entry";

export function AuditMetadata({ entry }: { entry: AuditEntry }) {
  return (
    <dl className="audit-modal-meta">
      <div>
        <dt>
          <UserRound size={16} aria-hidden="true" />
          Кто выполнил
        </dt>
        <dd>{auditActor(entry)}</dd>
      </div>
      <div>
        <dt>
          <CalendarDays size={16} aria-hidden="true" />
          Дата и время
        </dt>
        <dd>
          <time dateTime={entry.created_at}>{auditTimestamp(entry)}</time>
        </dd>
      </div>
      <div className="audit-modal-subject">
        <dt>Объект изменения</dt>
        <dd>{auditSubject(entry)}</dd>
      </div>
    </dl>
  );
}

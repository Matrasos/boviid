import { ArrowLeft, ArrowUpRight, LoaderCircle } from "lucide-react";
import { useData } from "./api";
import { actionLabels } from "./workflow";
import type { User } from "./types";
import { isRecord } from "@/lib/audit-data";
import { auditListQuery, type AuditEntry } from "@/lib/audit-entry";
import { AuditDetails, RecordFields } from "@/components/audit-details";
import { AuditMetadata } from "@/components/audit-metadata";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { ErrorMessage, can } from "@/components/workflow-ui";

export function AuditReport({
  id,
  query,
  user,
}: {
  id: string;
  query: string;
  user: User;
}) {
  const recordId = /^[1-9]\d*$/.test(id) ? id : "0";
  const { data, error, loading } = useData<AuditEntry>(`/audit/${recordId}/`);
  const backQuery = auditListQuery(query);
  const details = data?.details || {};
  const extra = Object.fromEntries(
    Object.entries(details).filter(
      ([key, value]) =>
        !["before", "after"].includes(key) &&
        !(
          ["reason", "note", "moved_events"].includes(key) &&
          value !== "" &&
          value !== null
        ) &&
        !(key === "password_changed" && value === true),
    ),
  );
  const hasComparison = isRecord(details.before) && isRecord(details.after);
  return (
    <>
      <PageHeader title={`Запись журнала №${recordId}`}>
        <Button variant="outline" asChild>
          <a href={backQuery ? `#audit?${backQuery}` : "#audit"}>
            <ArrowLeft size={16} aria-hidden="true" />К истории действий
          </a>
        </Button>
        {data?.animal_id && can(user, "animals.view") && (
          <Button asChild>
            <a href={`#animals/${data.animal_id}`}>
              Паспорт животного
              <ArrowUpRight size={16} aria-hidden="true" />
            </a>
          </Button>
        )}
      </PageHeader>
      {loading ? (
        <div className="audit-empty" role="status">
          <LoaderCircle size={24} className="animate-spin" aria-hidden="true" />
          Загрузка отчёта…
        </div>
      ) : error ? (
        <section className="panel">
          <ErrorMessage text={error} />
        </section>
      ) : (
        data && (
          <div className="audit-report">
            <section
              className="panel audit-report-overview"
              aria-label="Сведения о действии"
            >
              <h2>{actionLabels[data.action] || data.action}</h2>
              <AuditMetadata entry={data} />
            </section>
            {(hasComparison ||
              details.reason ||
              details.note ||
              details.moved_events !== undefined ||
              details.password_changed === true) && (
              <section className="panel audit-report-changes">
                <h2>Изменения и основание</h2>
                <AuditDetails
                  details={details}
                  showFullRecord={false}
                  showSavedData={false}
                />
              </section>
            )}
            {(details.before !== undefined || details.after !== undefined) && (
              <div className="audit-snapshots">
                {(["before", "after"] as const).map((key) => {
                  const value = details[key];
                  if (value === undefined) return null;
                  return (
                    <section
                      className="panel audit-snapshot"
                      key={key}
                      aria-label={
                        key === "before" ? "До изменения" : "После изменения"
                      }
                    >
                      <h2>
                        {key === "before" ? "До изменения" : "После изменения"}
                      </h2>
                      {value === null ? (
                        <p className="muted">Данные не сохранены.</p>
                      ) : (
                        <RecordFields
                          data={isRecord(value) ? value : { value }}
                        />
                      )}
                    </section>
                  );
                })}
              </div>
            )}
            {Object.keys(extra).length > 0 && (
              <section className="panel audit-report-extra">
                <h2>Дополнительные сведения</h2>
                <RecordFields data={extra} />
              </section>
            )}
            {Object.keys(details).length === 0 && (
              <section className="panel">
                <p className="muted">
                  Дополнительных сведений у этой записи нет.
                </p>
              </section>
            )}
          </div>
        )
      )}
    </>
  );
}

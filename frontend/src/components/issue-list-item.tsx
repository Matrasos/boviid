import {
  Baby,
  CalendarDays,
  ChevronRight,
  ClipboardList,
  Dna,
  FileSearch,
  FileSpreadsheet,
  Link2,
  Tag,
} from "lucide-react";
import type { Issue } from "@/types";
import { day } from "@/api";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";

const categoryIcons = {
  identity: Tag,
  link: Link2,
  parent: Dna,
  calf: Baby,
  data: FileSearch,
};

function sourceLabel(issue: Issue) {
  const evidence = issue.evidence;
  const sheet = issue.event?.source_sheet || evidence.sheet;
  const rows = issue.event?.source_row ?? evidence.row ?? evidence.rows;
  const rowNumbers = (Array.isArray(rows) ? rows : [rows]).filter(
    (row) => typeof row === "number" || (typeof row === "string" && row.trim()),
  );
  const imported = Boolean(sheet || rowNumbers.length);
  return {
    imported,
    label: imported
      ? [
          typeof sheet === "string" && sheet ? sheet : "Реестр",
          rowNumbers.length
            ? `${rowNumbers.length > 1 ? "строки" : "строка"} ${rowNumbers.join(", ")}`
            : "",
        ]
          .filter(Boolean)
          .join(" · ")
      : "Сообщение сотрудника",
  };
}

export function IssueListItem({
  issue,
  categoryLabel,
  showStatus,
  onOpen,
}: {
  issue: Issue;
  categoryLabel: string;
  showStatus: boolean;
  onOpen: (trigger: HTMLButtonElement) => void;
}) {
  const Icon =
    categoryIcons[issue.category as keyof typeof categoryIcons] || FileSearch;
  const source = sourceLabel(issue);
  const SourceIcon = source.imported ? FileSpreadsheet : ClipboardList;

  return (
    <li>
      <button
        type="button"
        className="issue-entry"
        aria-label={`Подробности: ${issue.title}`}
        onClick={(event) => onOpen(event.currentTarget)}
      >
        <span className="issue-entry-icon" aria-hidden="true">
          <Icon size={20} />
        </span>
        <span className="issue-entry-body">
          <span className="issue-entry-heading">
            <strong className="issue-entry-title">{issue.title}</strong>
            <span className="issue-entry-badges">
              <Badge variant="secondary">{categoryLabel}</Badge>
              {showStatus && (
                <Badge
                  variant="secondary"
                  className={cn(
                    issue.status === "resolved" &&
                      "bg-[var(--success-bg)] text-[var(--success-text)]",
                    issue.status === "deferred" &&
                      "bg-[var(--warning-bg)] text-[var(--warning-text)]",
                  )}
                >
                  {issue.status === "resolved"
                    ? "Решено"
                    : issue.status === "deferred"
                      ? "Отложено"
                      : "Открыто"}
                </Badge>
              )}
            </span>
          </span>
          <span className="issue-entry-description">{issue.message}</span>
          <span className="issue-entry-meta">
            <span>
              <SourceIcon size={15} aria-hidden="true" />
              <span>{source.label}</span>
            </span>
            {issue.event?.date && (
              <span>
                <CalendarDays size={15} aria-hidden="true" />
                <span>
                  Событие от{" "}
                  <time dateTime={issue.event.date}>
                    {day(issue.event.date)}
                  </time>
                </span>
              </span>
            )}
          </span>
          <span
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "issue-entry-action",
            )}
            aria-hidden="true"
          >
            Подробности <ChevronRight size={16} />
          </span>
        </span>
      </button>
    </li>
  );
}

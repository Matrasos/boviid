import { Children, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  count,
  countLabel = "Количество",
  className,
  children,
}: {
  title: ReactNode;
  count?: string | number;
  countLabel?: string;
  className?: string;
  children?: ReactNode;
}) {
  const actions = Children.toArray(children);
  return (
    <div className={cn("page-head", className)}>
      <div className="page-title">
        <h1>{title}</h1>
        {count !== undefined && (
          <span
            className="page-title-count"
            aria-label={`${countLabel}: ${count}`}
          >
            {count}
          </span>
        )}
      </div>
      {actions.length > 0 && (
        <div className="actions page-actions">{actions}</div>
      )}
    </div>
  );
}

import { useId, type ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { Card, CardHeader, CardContent, CardFooter } from "./ui/card";
import { Button } from "./ui/button";
import { cn } from "@/lib/utils";

export function DashboardCard({
  title,
  meta,
  action,
  footer,
  className,
  children,
}: {
  title: string;
  meta?: ReactNode;
  action?: ReactNode;
  footer?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const titleId = useId();
  return (
    <Card
      className={cn("dashboard-card", className)}
      role="region"
      aria-labelledby={titleId}
    >
      <CardHeader className="dashboard-card-header">
        <div className="dashboard-card-heading">
          <h2 id={titleId}>{title}</h2>
          {meta && <span className="dashboard-card-meta">{meta}</span>}
        </div>
        {action && <div className="dashboard-card-action">{action}</div>}
      </CardHeader>
      <CardContent className="dashboard-card-body">{children}</CardContent>
      {footer && (
        <CardFooter className="dashboard-card-footer">{footer}</CardFooter>
      )}
    </Card>
  );
}

export function DashboardLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Button variant="outline" className="dashboard-card-link" asChild>
      <a href={href}>
        {children}
        <ArrowRight size={16} aria-hidden="true" />
      </a>
    </Button>
  );
}

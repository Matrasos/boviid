import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
} from "./ui/pagination";
import { num } from "@/api";
import { cn } from "@/lib/utils";

function pageItems(
  page: number,
  pages: number,
  compact: boolean,
): (number | string)[] {
  if (pages <= (compact ? 5 : 7))
    return Array.from({ length: pages }, (_, i) => i + 1);
  let first = Math.max(2, page - (compact ? 0 : 1));
  let last = Math.min(pages - 1, page + (compact ? 0 : 1));
  if (page <= (compact ? 3 : 4)) {
    first = 2;
    last = compact ? 3 : 5;
  } else if (page >= pages - (compact ? 2 : 3)) {
    first = pages - (compact ? 2 : 4);
    last = pages - 1;
  }
  return [
    1,
    ...(first > 2 ? ["before"] : []),
    ...Array.from({ length: last - first + 1 }, (_, i) => first + i),
    ...(last < pages - 1 ? ["after"] : []),
    pages,
  ];
}

export function Pager({
  data,
  onChange,
  loading = false,
  className,
}: {
  data: { page: number; pages: number; count: number };
  onChange: (page: number) => void;
  loading?: boolean;
  className?: string;
}) {
  const [compact, setCompact] = useState(
    () => window.matchMedia("(max-width: 480px)").matches,
  );
  const navigation = useRef<HTMLElement>(null);
  const pendingPage = useRef<number | null>(null);
  const pages = Math.max(1, data.pages);
  const page = Math.max(1, Math.min(data.page, pages));
  useEffect(() => {
    const query = window.matchMedia("(max-width: 480px)");
    const update = () => setCompact(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (loading || pendingPage.current === null) return;
    const reachedPage = pendingPage.current === page;
    pendingPage.current = null;
    if (
      reachedPage &&
      (document.activeElement === document.body ||
        navigation.current?.contains(document.activeElement))
    ) {
      navigation.current
        ?.querySelector<HTMLButtonElement>('[aria-current="page"]')
        ?.focus({ preventScroll: true });
    }
  }, [page, loading]);
  function change(next: number) {
    if (loading || next === page || next < 1 || next > pages) return;
    pendingPage.current = next;
    onChange(next);
  }
  return (
    <div className={cn("pager", className)}>
      <span className="pager-count">Всего {num(data.count)} записей</span>
      <Pagination
        ref={navigation}
        aria-label="Навигация по страницам"
        aria-busy={loading}
      >
        <PaginationContent>
          <PaginationItem>
            <PaginationLink asChild size="default" className="pagination-step">
              <button
                type="button"
                aria-label="Предыдущая страница"
                disabled={loading || page <= 1}
                onClick={() => change(page - 1)}
              >
                <ChevronLeft size={16} aria-hidden="true" />
                <span className="pagination-step-label">Назад</span>
              </button>
            </PaginationLink>
          </PaginationItem>
          {pageItems(page, pages, compact).map((item) => (
            <PaginationItem key={item}>
              {typeof item === "number" ? (
                <PaginationLink asChild isActive={item === page}>
                  <button
                    type="button"
                    aria-label={`Страница ${item}`}
                    disabled={loading}
                    onClick={() => change(item)}
                  >
                    {item}
                  </button>
                </PaginationLink>
              ) : (
                <PaginationEllipsis />
              )}
            </PaginationItem>
          ))}
          <PaginationItem>
            <PaginationLink asChild size="default" className="pagination-step">
              <button
                type="button"
                aria-label="Следующая страница"
                disabled={loading || page >= pages}
                onClick={() => change(page + 1)}
              >
                <span className="pagination-step-label">Далее</span>
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            </PaginationLink>
          </PaginationItem>
        </PaginationContent>
      </Pagination>
    </div>
  );
}

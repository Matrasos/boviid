import { useEffect, useId, useState } from "react";
import { AlertCircle, Check, ChevronsUpDown, LoaderCircle } from "lucide-react";
import { api, day, message, num } from "@/api";
import type { Animal, Page } from "@/types";
import { FieldLabel } from "./field-label";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
} from "./ui/dialog";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "./ui/command";

export type ParentSelection = {
  id: string;
  label: string;
  detail?: string;
  needsReview?: boolean;
};
type Bull = { id: number; code: string; name: string };

export function ParentPicker({
  kind,
  value,
  onChange,
  animalId,
  birthDate,
}: {
  kind: "mother" | "father";
  value: ParentSelection | null;
  onChange: (value: ParentSelection | null) => void;
  animalId?: string;
  birthDate: string;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<ParentSelection | null>(value);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [options, setOptions] = useState<ParentSelection[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const mother = kind === "mother";
  const label = mother ? "Мать" : "Отец";
  const search = mother ? query : "";
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    const timer = setTimeout(
      async () => {
        try {
          if (mother) {
            const params = new URLSearchParams({
              parent: "mother",
              q: search,
              page: String(page),
            });
            if (animalId) params.set("exclude", animalId);
            if (/^\d{4}-\d{2}-\d{2}$/.test(birthDate))
              params.set("born_before", birthDate);
            const data = await api<Page<Animal>>("/animals/?" + params, {
              signal: controller.signal,
            });
            if (controller.signal.aborted) return;
            const items = data.results.map((a) => ({
              id: a.id,
              label: a.inj || `Инв. № ${a.inventory}`,
              detail: [
                a.name || "Без клички",
                a.inj && `Инв. № ${a.inventory}`,
                day(a.birth_date),
              ]
                .filter(Boolean)
                .join(" · "),
              needsReview: a.needs_review,
            }));
            setOptions((previous) =>
              page === 1 ? items : [...previous, ...items],
            );
            setTotal(data.count);
            setPages(data.pages);
          } else {
            const data = await api<{ bulls: Bull[] }>("/references/", {
              signal: controller.signal,
            });
            if (controller.signal.aborted) return;
            setOptions(
              data.bulls.map((b) => ({
                id: String(b.id),
                label: b.code,
                detail: b.name || "Без клички",
              })),
            );
          }
        } catch (e) {
          if (!controller.signal.aborted) setError(message(e));
        } finally {
          if (!controller.signal.aborted) setLoading(false);
        }
      },
      search && page === 1 ? 250 : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, mother, search, page, animalId, birthDate, retry]);
  const normalized = query.trim().toLocaleLowerCase();
  const visible = mother
    ? options
    : options.filter((o) =>
        `${o.label} ${o.detail}`.toLocaleLowerCase().includes(normalized),
      );
  const changed = (draft?.id || null) !== (value?.id || null);
  return (
    <div className="field">
      <FieldLabel
        htmlFor={id}
        label={label}
        hint={
          mother
            ? "Выберите мать из реестра по бирке, инвентарному номеру или кличке. В списке — самки, родившиеся раньше указанной даты рождения животного. Если мать ещё не внесена в реестр, связь можно добавить позже."
            : "Выберите отца по коду или кличке из справочника быков. Бык может отсутствовать в реестре стада. Если нужного быка нет в справочнике, связь можно добавить позже."
        }
      />
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (next) {
            setDraft(value);
            setQuery("");
            setPage(1);
            setOptions([]);
            setTotal(0);
            setPages(1);
            setLoading(true);
            setError("");
          }
          setOpen(next);
        }}
      >
        <DialogTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            className="parent-picker-trigger"
          >
            <span className={value ? "" : "muted"}>
              {value
                ? [value.label, value.detail].filter(Boolean).join(" · ")
                : mother
                  ? "Выбрать мать"
                  : "Выбрать отца"}
            </span>
            <ChevronsUpDown size={16} aria-hidden="true" />
          </Button>
        </DialogTrigger>
        <DialogContent
          className="parent-picker-dialog sm:max-w-xl"
          onKeyDown={(e) => {
            if (e.key === "Enter" && e.target instanceof HTMLInputElement)
              e.preventDefault();
          }}
        >
          <DialogHeader className="parent-picker-heading">
            <DialogTitle>
              {mother ? "Выбрать мать" : "Выбрать отца"}
            </DialogTitle>
            <DialogDescription>
              {mother ? "Животные из реестра хозяйства" : "Справочник быков"}
            </DialogDescription>
          </DialogHeader>
          <Command shouldFilter={false} className="parent-picker-command">
            <CommandInput
              aria-label={mother ? "Поиск матери" : "Поиск отца"}
              placeholder={
                mother
                  ? "Бирка, инвентарный номер или кличка…"
                  : "Код или кличка быка…"
              }
              value={query}
              onValueChange={(q) => {
                setQuery(q);
                if (mother) {
                  setPage(1);
                  setOptions([]);
                  setTotal(0);
                  setPages(1);
                  setLoading(true);
                }
              }}
            />
            <CommandList className="parent-picker-list">
              {visible.length > 0 && (
                <CommandGroup>
                  {visible.map((option) => (
                    <CommandItem
                      key={option.id}
                      value={option.id}
                      onSelect={() => setDraft(option)}
                      className="parent-picker-option"
                      data-chosen={option.id === draft?.id}
                    >
                      <span className="parent-picker-option-text">
                        <strong>{option.label}</strong>
                        <small>{option.detail}</small>
                        {option.needsReview && (
                          <small className="needs-review">
                            <AlertCircle size={13} />
                            Нужна проверка данных
                          </small>
                        )}
                      </span>
                      {option.id === draft?.id && (
                        <Check size={17} aria-label="Выбрано" />
                      )}
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}
              {loading && (
                <p className="parent-picker-message" role="status">
                  <LoaderCircle className="animate-spin" size={16} />
                  Загружаем…
                </p>
              )}
              {error && (
                <div className="parent-picker-message" role="alert">
                  <span>{error}</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setRetry((n) => n + 1)}
                  >
                    Повторить
                  </Button>
                </div>
              )}
              {!loading && !error && !visible.length && (
                <p className="parent-picker-message">
                  {query
                    ? "Ничего не найдено. Попробуйте другой номер или кличку."
                    : mother
                      ? "Подходящих животных нет. Проверьте дату рождения или добавьте карточку матери."
                      : "Справочник быков пуст."}
                </p>
              )}
              {mother && !error && (
                <div className="parent-picker-pagination">
                  <span className="small muted" aria-live="polite">
                    Показано {num(options.length)} из {num(total)}
                  </span>
                  {page < pages && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={loading}
                      onClick={() => setPage((n) => n + 1)}
                    >
                      Показать ещё
                    </Button>
                  )}
                </div>
              )}
            </CommandList>
          </Command>
          <div
            className="parent-picker-selection"
            role="status"
            aria-live="polite"
          >
            {draft ? (
              <>
                <Check size={16} aria-hidden="true" />
                <span>
                  Выбрано: <strong>{draft.label}</strong>
                  {draft.detail && ` · ${draft.detail}`}
                </span>
              </>
            ) : value ? (
              "Связь будет удалена после сохранения."
            ) : (
              "Связь не выбрана."
            )}
          </div>
          <DialogFooter className="parent-picker-footer">
            <Button
              type="button"
              variant="outline"
              disabled={!draft}
              onClick={() => setDraft(null)}
            >
              Убрать связь
            </Button>
            <Button
              type="button"
              variant={changed ? "default" : "outline"}
              onClick={() => {
                if (changed) onChange(draft);
                setOpen(false);
              }}
            >
              {changed ? "Сохранить" : "Отменить"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

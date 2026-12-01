import { useId, useRef, useState, useSyncExternalStore } from "react";
import {
  ArrowRight,
  CheckCircle2,
  FileSpreadsheet,
  LoaderCircle,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { api, message, num } from "@/api";
import { Button } from "./ui/button";
import { Label } from "./ui/label";

type ImportResult = {
  repeated: boolean;
  report: { animals: number; events: number; rows: number };
};
type ImportState = {
  busy: boolean;
  filename: string;
  error: string;
  result: ImportResult | null;
};
let state: ImportState = { busy: false, filename: "", error: "", result: null };
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
function update(next: Partial<ImportState>) {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

// Keep the request and its notification alive when a user visits another page.
// The server imports all sheets in one transaction and deduplicates by file hash.
async function upload(file: File) {
  if (state.busy) return;
  const id = "excel-import";
  update({ busy: true, filename: file.name, error: "", result: null });
  toast.loading("Загружаем данные из Excel…", {
    id,
    description:
      "Проверяем таблицы и связываем записи. Можно продолжать работу.",
    duration: Infinity,
    dismissible: false,
    closeButton: false,
  });
  try {
    const body = new FormData();
    body.append("file", file);
    const result = await api<ImportResult>("/imports/", {
      method: "POST",
      body,
    });
    update({ result });
    toast.success(
      result.repeated ? "Этот файл уже загружен" : "Данные загружены",
      {
        id,
        description: `${num(result.report.animals)} животных · ${num(result.report.events)} событий`,
        duration: 8000,
        dismissible: true,
        closeButton: true,
        action: {
          label: "Открыть реестр",
          onClick: () => {
            location.hash = "animals";
          },
        },
      },
    );
  } catch (error) {
    const text =
      error instanceof TypeError
        ? "Связь с сервером прервалась. Проверьте историю загрузок; повтор того же файла безопасен."
        : message(error);
    update({ error: text });
    toast.error("Не удалось завершить загрузку", {
      id,
      description: text,
      duration: Infinity,
      dismissible: true,
      closeButton: true,
    });
  } finally {
    update({ busy: false });
  }
}

export function ExcelImport() {
  const current = useSyncExternalStore(subscribe, () => state);
  const [file, setFile] = useState<File | null>(null);
  const [selectionError, setSelectionError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const error = selectionError || current.error;
  return (
    <section className="panel grid gap-5" aria-labelledby={`${id}-heading`}>
      <div className="grid gap-2">
        <h2 id={`${id}-heading`}>Загрузка Excel</h2>
        <p className="text-sm text-muted-foreground" id={`${id}-hint`}>
          Выберите исходный файл кейса: XLSX, до 10 МБ. Повтор того же файла не
          создаёт дубли.
        </p>
      </div>
      <form
        className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-end"
        onSubmit={(event) => {
          event.preventDefault();
          if (file && !selectionError) void upload(file);
        }}
      >
        <div className="grid min-w-0 gap-2">
          <Label htmlFor={id}>Файл данных <span aria-hidden="true">*</span></Label>
          <input
            ref={input}
            id={id}
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            hidden
            disabled={current.busy}
            onChange={(event) => {
              const selected = event.target.files?.[0] || null;
              const invalid =
                selected &&
                (!selected.name.toLowerCase().endsWith(".xlsx")
                  ? "Выберите файл в формате XLSX."
                  : selected.size > 10 * 1024 * 1024
                    ? "Размер файла должен быть не больше 10 МБ."
                    : "");
              setFile(selected);
              setSelectionError(invalid || "");
              update({ error: "", result: null });
            }}
          />
          <Button
            type="button"
            variant="outline"
            className="w-full min-w-0 justify-start"
            disabled={current.busy}
            onClick={() => input.current?.click()}
            aria-describedby={`${id}-hint`}
          >
            <FileSpreadsheet aria-hidden="true" />
            <span className="min-w-0 truncate">
              {current.busy
                ? current.filename
                : file?.name || "Выбрать Excel-файл"}
            </span>
          </Button>
        </div>
        <Button
          type="submit"
          disabled={!file || !!selectionError || current.busy}
        >
          {current.busy ? (
            <LoaderCircle
              className="animate-spin motion-reduce:animate-none"
              aria-hidden="true"
            />
          ) : (
            <Upload aria-hidden="true" />
          )}
          {current.busy ? "Обрабатываем файл…" : "Загрузить данные"}
        </Button>
      </form>
      {current.busy && (
        <p role="status" className="text-sm text-muted-foreground">
          Проверяем структуру, даты и связи. Большой файл может обрабатываться
          несколько минут.
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {current.result && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 border-t pt-4"
        >
          <p className="flex items-center gap-2 text-sm">
            <CheckCircle2
              className="size-5 shrink-0 text-primary"
              aria-hidden="true"
            />
            {current.result.repeated
              ? "Файл уже был загружен. Дубли не созданы."
              : `${num(current.result.report.animals)} животных и ${num(current.result.report.events)} событий готовы к просмотру.`}
          </p>
          <Button asChild variant="outline">
            <a href="#animals">
              Открыть реестр <ArrowRight aria-hidden="true" />
            </a>
          </Button>
        </div>
      )}
    </section>
  );
}

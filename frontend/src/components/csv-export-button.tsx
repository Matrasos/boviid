import { useSyncExternalStore } from "react";
import { Download, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

// Keep the request and its state alive across navigation between sections.
let exporting = false;
const listeners = new Set<() => void>();
const snapshot = () => exporting;
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
function setExporting(value: boolean) {
  exporting = value;
  listeners.forEach((listener) => listener());
}

async function exportCsv(query: string) {
  if (exporting) return;
  setExporting(true);
  const id = "registry-csv-export";
  toast.loading("Готовим CSV…", {
    id,
    description:
      "Собираем реестр с выбранными фильтрами. Можно продолжать работу.",
    duration: Infinity,
    dismissible: false,
    closeButton: false,
    action: undefined,
  });
  try {
    const response = await fetch(`/api/export/?${query}`, {
      credentials: "same-origin",
      signal: AbortSignal.timeout(120_000),
    });
    if (!response.ok) {
      const problem = await response.json().catch(() => null);
      throw new Error(
        typeof problem?.detail === "string"
          ? problem.detail
          : "Сервер не смог подготовить файл. Попробуйте ещё раз.",
      );
    }
    if (!response.headers.get("Content-Type")?.includes("text/csv")) {
      throw new Error(
        "Вместо CSV сервер вернул другой ответ. Обновите страницу и попробуйте ещё раз.",
      );
    }
    const blob = await response.blob();
    if (!blob.size)
      throw new Error("Сервер вернул пустой файл. Попробуйте ещё раз.");
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "stado-registry.csv";
    link.hidden = true;
    document.body.appendChild(link);
    try {
      link.click();
    } finally {
      link.remove();
      // Give the browser time to consume the URL before releasing the blob.
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    }
    toast.success("CSV готов", {
      id,
      description: "Скачивание файла stado-registry.csv началось.",
      duration: 6000,
      dismissible: true,
      closeButton: true,
      action: undefined,
    });
  } catch (error) {
    const description =
      error instanceof DOMException && error.name === "TimeoutError"
        ? "Подготовка заняла слишком много времени. Попробуйте ещё раз."
        : error instanceof TypeError
          ? "Нет связи с сервером. Проверьте подключение и попробуйте ещё раз."
          : error instanceof Error
            ? error.message
            : "Не удалось получить файл. Попробуйте ещё раз.";
    toast.error("Не удалось выгрузить CSV", {
      id,
      description,
      duration: Infinity,
      dismissible: true,
      closeButton: true,
      action: {
        label: "Повторить",
        onClick: (event) => {
          event.preventDefault();
          void exportCsv(query);
        },
      },
    });
  } finally {
    setExporting(false);
  }
}

export function CsvExportButton({
  query,
  disabled = false,
}: {
  query: string;
  disabled?: boolean;
}) {
  const busy = useSyncExternalStore(subscribe, snapshot);
  return (
    <Button
      variant="outline"
      className="button secondary min-h-[42px]"
      disabled={disabled || busy}
      aria-busy={busy}
      onClick={() => {
        void exportCsv(query);
      }}
    >
      {busy ? (
        <LoaderCircle
          size={17}
          className="animate-spin motion-reduce:animate-none"
          aria-hidden="true"
        />
      ) : (
        <Download size={17} aria-hidden="true" />
      )}
      {busy ? "Готовим CSV…" : "CSV"}
    </Button>
  );
}

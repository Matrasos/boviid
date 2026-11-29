import { useEffect, useState } from "react";
export function message(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
function flatten(v: unknown): string {
  if (Array.isArray(v)) return v.map(flatten).join(" ");
  if (v && typeof v === "object")
    return Object.entries(v)
      .map(([k, val]) => `${k === "detail" ? "" : k + ": "}${flatten(val)}`)
      .join(" ");
  return String(v);
}
export async function api<T = any>(
  url: string,
  options: RequestInit = {},
): Promise<T> {
  const csrf =
    document.cookie
      .split("; ")
      .find((x) => x.startsWith("csrftoken="))
      ?.split("=")[1] || "";
  const form = options.body instanceof FormData;
  const r = await fetch("/api" + url, {
    credentials: "same-origin",
    ...options,
    headers: {
      ...(!form && options.body ? { "Content-Type": "application/json" } : {}),
      "X-CSRFToken": decodeURIComponent(csrf),
      ...options.headers,
    },
  });
  const data = await r.json().catch(() => null);
  if (!r.ok)
    throw new Error(
      data
        ? flatten(data)
        : `Ошибка сервера (${r.status}). Попробуйте ещё раз.`,
    );
  return data as T;
}
export const post = <T = any>(url: string, data: unknown) =>
  api<T>(url, { method: "POST", body: JSON.stringify(data) });
export function useData<T>(url: string, revision = 0) {
  const [data, setData] = useState<T | null>(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true);
  useEffect(() => {
    const c = new AbortController();
    setLoading(true);
    setError("");
    api<T>(url, { signal: c.signal })
      .then((v) => {
        setData(v);
        setLoading(false);
      })
      .catch((e) => {
        if (e.name !== "AbortError") {
          setError(message(e));
          setLoading(false);
        }
      });
    return () => c.abort();
  }, [url, revision]);
  return { data, error, loading };
}
export const fmt = (v: unknown) =>
  v === null || v === undefined || v === "" ? "—" : String(v);
export function day(v: string | null | undefined) {
  return v
    ? new Date(v.slice(0, 10) + "T12:00:00").toLocaleDateString("ru-RU")
    : "—";
}
export const num = (v: number) => v.toLocaleString("ru-RU");
export const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Qyzylorda",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

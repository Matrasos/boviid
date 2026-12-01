import { isRecord, type AuditRecord } from "./audit-data";

export type AuditEntry = {
  id: number;
  action: string;
  username: string;
  full_name?: string;
  created_at: string;
  details: AuditRecord;
  animal_id: string | null;
  animal_label: string | null;
};
export const auditTimestamp = (entry: AuditEntry) =>
  new Date(entry.created_at).toLocaleString("ru-RU", {
    timeZone: "Asia/Qyzylorda",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
export const auditActor = (entry: AuditEntry) =>
  entry.full_name?.trim() || entry.username;
export function auditSubject(entry: AuditEntry): string {
  const d = entry.details,
    after = isRecord(d.after) ? d.after : {},
    before = isRecord(d.before) ? d.before : {};
  if (entry.action.startsWith("user."))
    return `Сотрудник: ${after.full_name || before.full_name || d.username || after.username || "ФИО не указано"}`;
  if (entry.action.startsWith("role."))
    return `Роль: ${after.name || d.name || before.name || "Без названия"}`;
  if (entry.animal_id) return `Животное: ${entry.animal_label || "Без номера"}`;
  if (entry.action.startsWith("task."))
    return String(after.title || before.title || d.title || "План работ");
  if (entry.action === "session.review_role")
    return `Роль: ${d.role_name || "Не указана"}`;
  if (entry.action === "system.seed_loaded")
    return "Подготовка локальной установки";
  if (entry.action.startsWith("session.")) return "Учётная запись сотрудника";
  if (entry.action.startsWith("import.")) return "Исходные данные";
  if (entry.action.startsWith("operations."))
    return "Производственный контроль";
  return "Запись хозяйства";
}

export function auditListQuery(query: string): string {
  const source = new URLSearchParams(query),
    result = new URLSearchParams();
  for (const key of ["page", "q", "action", "from", "to"]) {
    const value = source.get(key);
    if (value) result.set(key, value);
  }
  return result.toString();
}

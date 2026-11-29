import { useState } from "react";
import { api, post, useData, message, day } from "./api";
import type { Event as HerdEvent, Merge } from "./types";
import { Window, TextField, ErrorMessage } from "@/components/workflow-ui";
import { Button } from "@/components/ui/button";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { AuditDetails } from "./workflow";

export type CalfDraft = {
  inventory: string;
  inj: string;
  name: string;
  sex: string;
  breed: string;
  group: string;
};
export const newCalf = (): CalfDraft => ({
  inventory: "",
  inj: "",
  name: "",
  sex: "female",
  breed: "",
  group: "Телята",
});
export function CalfFields({
  rows,
  onChange,
}: {
  rows: CalfDraft[];
  onChange: (v: CalfDraft[]) => void;
}) {
  const update = (i: number, k: keyof CalfDraft, v: string) =>
    onChange(rows.map((r, n) => (n === i ? { ...r, [k]: v } : r)));
  return (
    <div className="calf-fields">
      <p className="notice">
        Дата рождения и мать берутся из отёла. Для каждого живого телёнка с
        биркой будет создан отдельный паспорт. При двойне добавьте второго
        телёнка.
      </p>
      {rows.map((r, i) => (
        <fieldset key={i}>
          <legend>Телёнок {i + 1}</legend>
          <div className="form-grid">
            {[
              ["inj", "Бирка телёнка"],
              ["inventory", "Инвентарный номер телёнка"],
              ["name", "Кличка"],
              ["breed", "Порода"],
              ["group", "Группа"],
            ].map(([key, label]) => (
              <TextField
                key={key}
                name={`calf-${i}-${key}`}
                label={`${label}${rows.length > 1 ? ` · ${i + 1}` : ""}`}
                value={r[key as keyof CalfDraft]}
                onChange={(v) => update(i, key as keyof CalfDraft, v)}
                required={["inj", "inventory"].includes(key)}
                maxLength={key === "name" ? 120 : 80}
              />
            ))}
            <label className="field">
              Пол телёнка
              <NativeSelect
                aria-label={`Пол телёнка ${i + 1}`}
                value={r.sex}
                onChange={(e) => update(i, "sex", e.target.value)}
              >
                <NativeSelectOption value="female">Самка</NativeSelectOption>
                <NativeSelectOption value="male">Самец</NativeSelectOption>
              </NativeSelect>
            </label>
          </div>
          {rows.length > 1 && (
            <Button
              variant="ghost"
              type="button"
              onClick={() => onChange(rows.filter((_, n) => n !== i))}
            >
              Убрать из формы
            </Button>
          )}
        </fieldset>
      ))}
      <Button
        variant="outline"
        type="button"
        disabled={rows.length >= 10}
        onClick={() => onChange([...rows, newCalf()])}
      >
        Добавить ещё телёнка
      </Button>
    </div>
  );
}
export function RegisterCalves({
  event: e,
  onClose,
}: {
  event: HerdEvent;
  onClose: () => void;
}) {
  const [rows, setRows] = useState<CalfDraft[]>([
      {
        ...newCalf(),
        inventory: String(e.payload.calf_inventory || ""),
        sex: ["самец", "male", "м"].includes(
          String(e.payload.calf_sex || "").toLowerCase(),
        )
          ? "male"
          : "female",
      },
    ]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function save(ev: React.FormEvent) {
    ev.preventDefault();
    setBusy(true);
    setError("");
    try {
      await post(`/events/${e.id}/calves/`, {
        version: e.version,
        calves: rows,
      });
      onClose();
    } catch (x) {
      setError(message(x));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Window
      title="Зарегистрировать телят"
      description={`Отёл ${day(e.date)} · мать ${e.animal_label || "из паспорта"}. Если телёнок уже есть в реестре, не создавайте вторую карточку.`}
      onClose={onClose}
    >
      <form onSubmit={save}>
        <CalfFields rows={rows} onChange={setRows} />
        <ErrorMessage text={error} />
        <div className="modal-actions">
          <Button variant="outline" type="button" onClick={onClose}>
            Отмена
          </Button>
          <Button disabled={busy}>
            {busy ? "Создаём паспорта…" : "Создать паспорта телят"}
          </Button>
        </div>
      </form>
    </Window>
  );
}
export function ChangeEventStatus({
  event: e,
  onClose,
}: {
  event: HerdEvent;
  onClose: () => void;
}) {
  const [reason, setReason] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const restore = !!e.voided_at;
  async function save(ev: React.FormEvent) {
    ev.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api(`/events/${e.id}/`, {
        method: "PATCH",
        body: JSON.stringify({
          action: restore ? "restore" : "void",
          version: e.version,
          reason,
        }),
      });
      onClose();
    } catch (x) {
      setError(message(x));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Window
      title={restore ? "Восстановить событие" : "Аннулировать событие"}
      description={
        restore
          ? "Запись снова будет участвовать в действующей истории после проверки дат и прав."
          : "Запись сохранится с причиной отмены, но перестанет участвовать в показателях и текущем состоянии животного."
      }
      onClose={onClose}
    >
      <p>
        {e.animal_label} · {day(e.date)}
      </p>
      {e.kind === "treatment" && (
        <p className="notice">
          Это действие влияет на ограничение по молоку. После восстановления
          лечения допуск нужно подтвердить заново.
        </p>
      )}
      <form onSubmit={save}>
        <TextField
          name="event-status-reason"
          label="Причина"
          value={reason}
          onChange={setReason}
          minLength={8}
          maxLength={4000}
          required
        />
        <ErrorMessage text={error} />
        <div className="modal-actions">
          <Button variant="outline" type="button" onClick={onClose}>
            Назад
          </Button>
          <Button disabled={busy}>
            {busy
              ? "Сохраняем…"
              : restore
                ? "Подтвердить восстановление"
                : "Подтвердить аннулирование"}
          </Button>
        </div>
      </form>
    </Window>
  );
}
export function EventVersions({
  event: e,
  onClose,
}: {
  event: HerdEvent;
  onClose: () => void;
}) {
  const { data, error, loading } = useData<
    HerdEvent & {
      revisions: {
        version: number;
        action: string;
        before: Record<string, unknown>;
        after: Record<string, unknown>;
        reason: string;
        user: string;
        created_at: string;
      }[];
    }
  >(`/events/${e.id}/`);
  return (
    <Window
      title="История изменений события"
      description="Кто изменил запись, на каком основании и какие значения были раньше. Исходная строка сохраняется отдельно."
      onClose={onClose}
    >
      <ErrorMessage text={error} />
      {loading ? (
        <p role="status">Загружаем версии…</p>
      ) : data?.revisions.length ? (
        data.revisions.map((r) => (
          <div className="audit-item" key={r.version}>
            <strong>
              Версия {r.version} ·{" "}
              {(
                {
                  edit: "Исправление",
                  void: "Аннулирование",
                  restore: "Восстановление",
                  calves: "Регистрация телят",
                  hold_dose: "Подтверждение последней дозы",
                  hold_release: "Подтверждение допуска молока",
                  relink_review: "Связь возвращена на проверку",
                } as Record<string, string>
              )[r.action] || r.action}
            </strong>
            <p>
              {r.user} · {new Date(r.created_at).toLocaleString("ru-RU")}
            </p>
            <AuditDetails
              details={{ before: r.before, after: r.after, reason: r.reason }}
            />
          </div>
        ))
      ) : (
        <p>Запись ещё не исправлялась. Автор: {e.author}.</p>
      )}
    </Window>
  );
}
export function UndoMergeDialog({
  merge,
  version,
  onClose,
}: {
  merge: Merge;
  version: number;
  onClose: () => void;
}) {
  const [reason, setReason] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await post(`/merges/${merge.id}/undo/`, { version, reason });
      onClose();
    } catch (x) {
      setError(message(x));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Window
      title="Отменить объединение"
      description="Восстановятся две отдельные карточки, их поля, события, ограничения и связи потомства. Замечание снова откроется на проверку."
      onClose={onClose}
    >
      <p>
        Присоединённая карточка: {merge.source_label}. Событий:{" "}
        {merge.moved_events}.
      </p>
      <p className="notice">
        Если связанные данные уже изменились после объединения, отмена
        остановится. Текущая история не будет перезаписана.
      </p>
      <form onSubmit={save}>
        <TextField
          name="merge-undo-reason"
          label="Основание отмены объединения"
          value={reason}
          onChange={setReason}
          minLength={8}
          maxLength={4000}
          required
        />
        <ErrorMessage text={error} />
        <div className="modal-actions">
          <Button variant="outline" type="button" onClick={onClose}>
            Назад
          </Button>
          <Button disabled={busy}>
            {busy
              ? "Восстанавливаем карточки…"
              : "Подтвердить отмену объединения"}
          </Button>
        </div>
      </form>
    </Window>
  );
}

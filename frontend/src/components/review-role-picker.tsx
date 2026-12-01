import { useState } from "react";
import { ArrowLeftRight, ArrowRight, Check, LoaderCircle } from "lucide-react";
import { api, message, post } from "@/api";
import type { User } from "@/types";
import { Button } from "./ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";

export type ReviewStatus = {
  enabled: boolean;
  roles: { key: string; label: string; full_name: string }[];
  current_role: string | null;
};

export function ReviewRolePicker({
  review,
  user,
  onSwitch,
  compact = false,
}: {
  review: ReviewStatus;
  user?: User;
  onSwitch: (user: User) => void;
  compact?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function select(role: string) {
    setBusy(true);
    setError("");
    try {
      await api("/csrf/");
      onSwitch(await post<User>("/review/", { role }));
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  if (!review.enabled) return null;
  return (
    <div className={user ? "review-role-switch" : "review-role-choices"}>
      {user ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size={compact ? "icon" : "default"}
              className={compact ? "" : "w-full min-w-0 justify-start"}
              aria-label="Сменить роль для проверки"
              title={compact ? "Сменить роль для проверки" : undefined}
              disabled={busy}
            >
              {busy ? (
                <LoaderCircle className="animate-spin" size={18} />
              ) : (
                <ArrowLeftRight size={18} />
              )}
              {!compact && <span className="truncate">Сменить роль</span>}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            side={compact ? "right" : "top"}
            align="start"
            className="max-w-[calc(100vw-24px)]"
          >
            {review.roles.map((role) => (
              <DropdownMenuItem
                key={role.key}
                disabled={busy || role.key === user.username}
                onSelect={() => void select(role.key)}
              >
                <span className="min-w-0 flex-1">{role.label}</span>
                {role.key === user.username && (
                  <Check size={16} aria-label="Текущая роль" />
                )}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : review.roles.length ? (
        review.roles.map((role) => (
          <Button
            key={role.key}
            variant="outline"
            className="w-full justify-between"
            disabled={busy}
            onClick={() => void select(role.key)}
          >
            <span>{role.label}</span>
            {busy ? (
              <LoaderCircle className="animate-spin" size={18} />
            ) : (
              <ArrowRight size={18} />
            )}
          </Button>
        ))
      ) : (
        <p role="status" className="muted">
          Учётные записи проверки ещё не подготовлены.
        </p>
      )}
      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

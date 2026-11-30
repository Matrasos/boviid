import { BrandMark } from "@/components/brand-mark";
import { useState } from "react";
import {
  Tag,
  Copy,
  Check,
  CalendarDays,
  Layers,
  Dna,
  MapPin,
  AlertCircle,
  ArrowUpRight,
} from "lucide-react";
import type { Animal } from "@/types";
import { day } from "@/api";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { Card } from "./ui/card";
import { cn } from "@/lib/utils";

export function PassportIdentity({ animal: a }: { animal: Animal }) {
  const [copied, setCopied] = useState(false),
    [error, setError] = useState("");
  return (
    <div className="passport-identity-layout">
      <div className="identity-stack">
        <div className="identity-back" aria-hidden="true" />
        <Card className="identity-card">
          <div className="identity-top">
            <span>
              <BrandMark size={22} /> Стадо
            </span>
            <span>Цифровой паспорт</span>
          </div>
          <div className="identity-number">
            <small>Номер бирки · ИНЖ</small>
            <strong>{a.inj || "Бирка не указана"}</strong>
          </div>
          <div className="identity-bottom">
            <span>Инв. № {a.inventory || "—"}</span>
            {a.inj && (
              <Button
                variant="ghost"
                size="icon"
                aria-label="Скопировать номер бирки"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(a.inj);
                    setCopied(true);
                    setError("");
                  } catch {
                    setError(
                      "Не удалось скопировать. Выделите номер бирки вручную.",
                    );
                  }
                }}
              >
                {copied ? <Check size={17} /> : <Copy size={17} />}
              </Button>
            )}
          </div>
          <div className="identity-statuses" aria-label="Статус животного">
            <Badge
              variant="secondary"
              className={cn(
                "badge border-transparent",
                a.status.toLowerCase() === "в стаде" &&
                  "bg-[var(--success-bg)] text-[var(--success-text)]",
              )}
            >
              {a.status || "Статус не указан"}
            </Badge>
            {a.needs_review && (
              <Badge
                variant="secondary"
                className="badge border-transparent bg-[var(--warning-bg)] text-[var(--warning-text)]"
              >
                Проверить идентификацию
              </Badge>
            )}
          </div>
        </Card>
      </div>
      <div className="identity-facts">
        {[
          [CalendarDays, "Дата рождения", day(a.birth_date)],
          [Dna, "Порода", a.breed],
          [Layers, "Группа", a.group],
          [MapPin, "Происхождение", a.origin],
        ].map(([Icon, label, value]) => {
          const FactIcon = Icon as typeof Tag;
          return (
            <div key={String(label)}>
              <span className="fact-icon">
                <FactIcon size={18} />
              </span>
              <span>
                <small>{String(label)}</small>
                <strong>{String(value || "Не указано")}</strong>
              </span>
            </div>
          );
        })}
      </div>
      <span className="sr-only" role="status">
        {copied ? "Номер бирки скопирован" : ""}
      </span>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function AnimalCards({ animals }: { animals: Animal[] }) {
  return (
    <div className="animal-card-grid">
      {animals.map((a) => (
        <a className="animal-card" href={"#animals/" + a.id} key={a.id}>
          <div className="animal-card-top">
            <span className="animal-avatar">
              <Tag size={20} />
            </span>
            <span
              className={
                "animal-status" +
                (a.status.toLowerCase() === "в стаде" ? " in-herd" : "")
              }
            >
              {a.status || "Статус не указан"}
            </span>
          </div>
          <strong>{a.inj || "Бирка не указана"}</strong>
          <span className="muted">
            {a.name || "Без клички"} · Инв. № {a.inventory}
          </span>
          <div className="animal-card-facts">
            <span>{a.group || "Группа не указана"}</span>
            <span>{day(a.birth_date)}</span>
          </div>
          <div className="animal-card-bottom">
            {a.needs_review ? (
              <span className="needs-review">
                <AlertCircle size={14} />
                Нужна проверка
              </span>
            ) : (
              <span>Открыть паспорт</span>
            )}
            <ArrowUpRight size={17} />
          </div>
        </a>
      ))}
    </div>
  );
}

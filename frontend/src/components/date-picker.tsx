import { useEffect, useId, useRef, useState, type ComponentProps } from "react";
import { CalendarDays } from "lucide-react";
import { useDayPicker, type MonthCaptionProps } from "react-day-picker";
import { ru } from "react-day-picker/locale";
import { Calendar } from "./ui/calendar";
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverTrigger,
} from "./ui/popover";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { AppSelect, AppSelectOption } from "./app-select";
import { cn } from "@/lib/utils";

const pad = (n: number) => String(n).padStart(2, "0");
const isoDate = (d: Date) =>
  `${String(d.getFullYear()).padStart(4, "0")}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
function dateFromIso(value: string): Date | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return;
  const [year, month, day] = value.split("-").map(Number);
  if (year < 1) return;
  const date = new Date(2000, month - 1, day);
  date.setFullYear(year);
  return isoDate(date) === value ? date : undefined;
}
function displayValue(value: string, withTime: boolean) {
  if (!dateFromIso(value.slice(0, 10))) return "";
  const date = value.slice(0, 10).split("-").reverse().join(".");
  return withTime ? `${date} ${value.slice(11, 16)}` : date;
}
function parseValue(text: string, withTime: boolean) {
  const match = text
    .trim()
    .match(
      withTime
        ? /^(\d{2})\.(\d{2})\.(\d{4}) (\d{2}):(\d{2})$/
        : /^(\d{2})\.(\d{2})\.(\d{4})$/,
    );
  if (!match) return "";
  const date = `${match[3]}-${match[2]}-${match[1]}`;
  if (!dateFromIso(date)) return "";
  if (withTime && (+match[4] > 23 || +match[5] > 59)) return "";
  return withTime ? `${date}T${match[4]}:${match[5]}` : date;
}

function MonthCaption({ calendarMonth, className }: MonthCaptionProps) {
  const { goToMonth, dayPickerProps } = useDayPicker();
  const date = calendarMonth.date;
  const firstYear = dayPickerProps.startMonth?.getFullYear() ?? 1900;
  const lastYear =
    dayPickerProps.endMonth?.getFullYear() ?? new Date().getFullYear() + 20;
  return (
    <div className={className}>
      <div className="date-picker-caption">
        <AppSelect
          aria-label="Месяц"
          value={date.getMonth()}
          onValueChange={(month) =>
            goToMonth(new Date(date.getFullYear(), +month, 1))
          }
          size="sm"
        >
          {Array.from({ length: 12 }, (_, month) => (
            <AppSelectOption key={month} value={month}>
              {new Date(2000, month, 1).toLocaleDateString("ru-RU", {
                month: "long",
              })}
            </AppSelectOption>
          ))}
        </AppSelect>
        <AppSelect
          aria-label="Год"
          value={date.getFullYear()}
          onValueChange={(year) =>
            goToMonth(new Date(+year, date.getMonth(), 1))
          }
          size="sm"
        >
          {Array.from(
            { length: lastYear - firstYear + 1 },
            (_, index) => lastYear - index,
          ).map((year) => (
            <AppSelectOption key={year} value={year}>
              {year}
            </AppSelectOption>
          ))}
        </AppSelect>
      </div>
    </div>
  );
}

type DatePickerProps = Omit<
  ComponentProps<typeof Input>,
  "value" | "onChange" | "type" | "min" | "max" | "ref"
> & {
  value: string;
  onValueChange: (value: string) => void;
  withTime?: boolean;
  min?: string;
  max?: string;
};

export function DatePicker({
  value,
  onValueChange,
  withTime = false,
  className,
  id,
  name,
  disabled,
  readOnly,
  min,
  max,
  ...props
}: DatePickerProps) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const input = useRef<HTMLInputElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const emitted = useRef(value);
  const [draft, setDraft] = useState(() => displayValue(value, withTime));
  const [open, setOpen] = useState(false);
  const selected = dateFromIso(value.slice(0, 10));
  const [month, setMonth] = useState(() => selected || new Date());
  const parsed = parseValue(draft, withTime);
  const validation =
    draft && !parsed
      ? `Введите корректную дату${withTime ? " и время" : ""}: ${withTime ? "ДД.ММ.ГГГГ ЧЧ:ММ" : "ДД.ММ.ГГГГ"}`
      : parsed && ((min && parsed < min) || (max && parsed > max))
        ? "Дата выходит за допустимый период"
        : "";

  useEffect(() => {
    if (value !== emitted.current) {
      emitted.current = value;
      setDraft(displayValue(value, withTime));
    }
  }, [value, withTime]);
  useEffect(() => {
    input.current?.setCustomValidity(validation);
  }, [validation]);

  function change(next: string) {
    emitted.current = next;
    onValueChange(next);
  }
  function choose(date: Date | undefined) {
    if (!date) return;
    const next =
      isoDate(date) + (withTime ? `T${value.slice(11, 16) || "00:00"}` : "");
    setDraft(displayValue(next, withTime));
    change(next);
    setMonth(date);
    if (!withTime) setOpen(false);
  }
  const lower = dateFromIso(min?.slice(0, 10) || "");
  const upper = dateFromIso(max?.slice(0, 10) || "");
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) setMonth(selected || new Date());
        setOpen(next);
      }}
    >
      <PopoverAnchor asChild>
        <div
          className={cn("date-picker-field", className)}
          data-slot="date-picker-field"
        >
          <Input
            {...props}
            ref={input}
            id={inputId}
            type="text"
            value={draft}
            disabled={disabled}
            readOnly={readOnly}
            placeholder={
              props.placeholder ||
              (withTime ? "ДД.ММ.ГГГГ ЧЧ:ММ" : "ДД.ММ.ГГГГ")
            }
            autoComplete="off"
            aria-invalid={validation ? true : props["aria-invalid"]}
            onChange={(event) => {
              const next = event.target.value;
              setDraft(next);
              change(parseValue(next, withTime));
            }}
          />
          {name && (
            <input
              type="hidden"
              name={name}
              value={value}
              disabled={disabled}
            />
          )}
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={disabled || readOnly}
              className="date-picker-trigger"
              aria-label={`Открыть календарь${props["aria-label"] ? `: ${props["aria-label"]}` : ""}`}
              aria-controls={open ? `${inputId}-calendar` : undefined}
            >
              <CalendarDays size={18} />
            </Button>
          </PopoverTrigger>
        </div>
      </PopoverAnchor>
      <PopoverContent
        ref={popup}
        id={`${inputId}-calendar`}
        className="date-picker-popover"
        align="start"
        collisionPadding={12}
        aria-label="Выбор даты"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          popup.current
            ?.querySelector<HTMLButtonElement>('button[data-day][tabindex="0"]')
            ?.focus();
        }}
      >
        <Calendar
          mode="single"
          locale={ru}
          weekStartsOn={1}
          selected={selected}
          month={month}
          onMonthChange={setMonth}
          onSelect={choose}
          autoFocus
          startMonth={
            lower ||
            new Date(Math.min(1900, selected?.getFullYear() || 1900), 0)
          }
          endMonth={
            upper ||
            new Date(
              Math.max(
                new Date().getFullYear() + 20,
                selected?.getFullYear() || 0,
              ),
              11,
            )
          }
          disabled={[
            ...(lower ? [{ before: lower }] : []),
            ...(upper ? [{ after: upper }] : []),
          ]}
          components={{ MonthCaption }}
        />
        {withTime && (
          <div className="date-picker-time">
            <Label htmlFor={`${inputId}-time`}>Время</Label>
            <Input
              id={`${inputId}-time`}
              type="text"
              placeholder="ЧЧ:ММ"
              inputMode="numeric"
              maxLength={5}
              value={draft.includes(" ") ? draft.split(" ")[1] : ""}
              onChange={(event) => {
                const next = `${draft.split(" ")[0] || displayValue(isoDate(new Date()), false)} ${event.target.value}`;
                setDraft(next);
                change(parseValue(next, true));
              }}
            />
          </div>
        )}
        <div className="date-picker-actions">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setDraft("");
              change("");
              setOpen(false);
            }}
          >
            Очистить
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={
              (!!lower && new Date() < lower) ||
              (!!upper && isoDate(new Date()) > isoDate(upper))
            }
            onClick={() => choose(new Date())}
          >
            Сегодня
          </Button>
          {withTime && (
            <Button
              type="button"
              size="sm"
              disabled={!parsed || !!validation}
              onClick={() => setOpen(false)}
            >
              Готово
            </Button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

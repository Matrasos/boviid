import type { ComponentProps } from "react";
import { useDayPicker, type MonthCaptionProps } from "react-day-picker";
import { ru } from "react-day-picker/locale";
import { Calendar } from "./ui/calendar";
import { AppSelect, AppSelectOption } from "./app-select";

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

export function DatePickerCalendar(props: ComponentProps<typeof Calendar>) {
  return <Calendar {...props} locale={ru} components={{ MonthCaption }} />;
}

import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronsUpDown, LoaderCircle } from "lucide-react";
import { num, useData } from "@/api";
import type { Animal, Page } from "@/types";
import { FieldLabel } from "./field-label";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "./ui/command";

export type AnimalSelection = Pick<Animal, "id" | "inj" | "inventory"> & {
  name?: string;
  label?: string;
};

function identity(animal: AnimalSelection) {
  return animal.inj
    ? `Бирка ${animal.inj}`
    : animal.inventory
      ? `Инв. № ${animal.inventory}`
      : `Животное ${animal.label || "без номера"}`;
}

export function AnimalSelect({
  value,
  onChange,
  readOnly = false,
  filter = false,
  placeholder,
  onClear,
}: {
  value: AnimalSelection | null;
  onChange: (animal: AnimalSelection) => void;
  readOnly?: boolean;
  filter?: boolean;
  placeholder?: string;
  onClear?: () => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const text = value
    ? [identity(value), value.name].filter(Boolean).join(" · ")
    : placeholder || (filter ? "Все животные" : "Выберите животное");
  return (
    <div className={filter ? "animal-filter" : "field"}>
      {!filter && (
        <FieldLabel
          htmlFor={id}
          label="Животное"
          required
          hint={
            readOnly
              ? "Задача связана с этим животным. Для другого животного создайте отдельную задачу."
              : undefined
          }
        />
      )}
      {readOnly ? (
        <Input id={id} value={text} readOnly />
      ) : (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button
              id={id}
              type="button"
              role="combobox"
              variant="outline"
              className="animal-select-trigger"
              aria-required={!filter || undefined}
              aria-label={filter ? "Животное для проверки" : undefined}
              title={filter ? text : undefined}
            >
              <span className={value ? "" : "muted"}>{text}</span>
              <ChevronsUpDown size={16} aria-hidden="true" />
            </Button>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            collisionPadding={16}
            className="animal-select-popover"
            aria-label="Выбор животного"
            onOpenAutoFocus={(e) => {
              e.preventDefault();
              input.current?.focus();
            }}
            onEscapeKeyDown={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.preventDefault();
            }}
          >
            {open && (
              <AnimalOptions
                inputRef={input}
                selected={value?.id}
                onChoose={(animal) => {
                  onChange(animal);
                  setOpen(false);
                }}
                onClear={
                  onClear
                    ? () => {
                        onClear();
                        setOpen(false);
                      }
                    : undefined
                }
              />
            )}
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}

function AnimalOptions({
  inputRef,
  selected,
  onChoose,
  onClear,
}: {
  inputRef: React.Ref<HTMLInputElement>;
  selected?: string;
  onChoose: (animal: Animal) => void;
  onClear?: () => void;
}) {
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => setSearch(query.trim()), 250);
    return () => clearTimeout(timer);
  }, [query]);
  const { data, loading, error } = useData<Page<Animal>>(
    "/animals/?q=" + encodeURIComponent(search),
    retry,
  );
  const pending = loading || query.trim() !== search;
  return (
    <Command shouldFilter={false}>
      <CommandInput
        ref={inputRef}
        aria-label="Найти животное"
        placeholder="Бирка, инвентарный номер или кличка"
        value={query}
        onValueChange={setQuery}
      />
      <CommandList aria-label="Животные">
        {onClear && !query.trim() && (
          <CommandGroup>
            <CommandItem
              value="all-animals"
              className="animal-select-option"
              onSelect={onClear}
            >
              <span>Все животные</span>
              {!selected && <Check size={16} aria-hidden="true" />}
            </CommandItem>
          </CommandGroup>
        )}
        {pending ? (
          <p className="animal-select-message" role="status">
            <LoaderCircle size={16} className="animate-spin" />
            Поиск…
          </p>
        ) : error ? (
          <div className="animal-select-message" role="alert">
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
        ) : data?.results.length ? (
          <CommandGroup>
            {data.results.map((animal) => (
              <CommandItem
                key={animal.id}
                value={animal.id}
                onSelect={() => onChoose(animal)}
                className="animal-select-option"
              >
                <span>
                  <strong>{identity(animal)}</strong>
                  <small>
                    {[
                      animal.name || "Без клички",
                      animal.inj && `Инв. № ${animal.inventory}`,
                      animal.group,
                      animal.status,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                </span>
                {selected === animal.id && (
                  <Check size={16} aria-hidden="true" />
                )}
              </CommandItem>
            ))}
          </CommandGroup>
        ) : (
          <p className="animal-select-message" role="status">
            Животное не найдено. Проверьте номер или кличку.
          </p>
        )}
      </CommandList>
      {!pending && !error && data && data.count > data.results.length && (
        <p className="animal-select-more">
          Показано {data.results.length} из {num(data.count)}. Уточните поиск.
        </p>
      )}
    </Command>
  );
}

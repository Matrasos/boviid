import { Moon, Sun } from "lucide-react";
import { ToggleGroup } from "radix-ui";
import { Button } from "@/components/ui/button";
import { useTheme } from "./theme-provider";

export function ThemeTabs({ compact = false }: { compact?: boolean }) {
  const { theme, setTheme } = useTheme();
  return (
    <ToggleGroup.Root
      type="single"
      value={theme}
      onValueChange={(value) => {
        if (value === "light" || value === "dark") setTheme(value);
      }}
      orientation={compact ? "vertical" : "horizontal"}
      aria-label="Цветовая тема"
      className={"theme-tabs" + (compact ? " theme-tabs-compact" : "")}
    >
      {(
        [
          ["light", "Светлая", Sun],
          ["dark", "Тёмная", Moon],
        ] as const
      ).map(([value, label, Icon]) => (
        <ToggleGroup.Item key={value} value={value} asChild>
          <Button
            type="button"
            variant="ghost"
            className="theme-option"
            aria-label={label + " тема"}
            title={compact ? label + " тема" : undefined}
          >
            <Icon size={16} aria-hidden="true" />
            <span className="theme-label">{label}</span>
          </Button>
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  );
}

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const label =
    theme === "dark" ? "Включить светлую тему" : "Включить тёмную тему";
  return (
    <Button
      variant="outline"
      size="icon"
      type="button"
      className="theme-toggle size-10 shrink-0 bg-card"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
    >
      {theme === "dark" ? (
        <Sun aria-hidden="true" className="size-[18px]" />
      ) : (
        <Moon aria-hidden="true" className="size-[18px]" />
      )}
    </Button>
  );
}

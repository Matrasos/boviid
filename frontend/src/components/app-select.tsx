import {
  Children,
  isValidElement,
  type ComponentProps,
  type ReactNode,
} from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import { cn } from "@/lib/utils";

// Radix reserves an empty value for the placeholder. Keep empty filter choices
// selectable while passing the original empty string back to application state.
const EMPTY_OPTION = "__stado_empty_option__";

export function AppSelect({
  value,
  onValueChange,
  name,
  required,
  disabled,
  children,
  className,
  ...props
}: Omit<
  ComponentProps<typeof SelectTrigger>,
  "value" | "onChange" | "name" | "children"
> & {
  value: string | number;
  onValueChange: (value: string) => void;
  name?: string;
  required?: boolean;
  children: ReactNode;
}) {
  const emptyOption = Children.toArray(children).find(
    (child) =>
      isValidElement<{ value: string | number }>(child) &&
      child.props.value === "",
  );
  const placeholder = isValidElement<{ children: ReactNode }>(emptyOption)
    ? emptyOption.props.children
    : "Выберите…";
  return (
    <Select
      value={String(value)}
      onValueChange={(next) => onValueChange(next === EMPTY_OPTION ? "" : next)}
      name={name}
      required={required}
      disabled={disabled}
    >
      <SelectTrigger className={cn("app-select", className)} {...props}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent position="popper" align="start" collisionPadding={12}>
        {children}
      </SelectContent>
    </Select>
  );
}

export function AppSelectOption({
  value,
  ...props
}: Omit<ComponentProps<typeof SelectItem>, "value"> & {
  value: string | number;
}) {
  return (
    <SelectItem
      value={value === "" ? EMPTY_OPTION : String(value)}
      {...props}
    />
  );
}

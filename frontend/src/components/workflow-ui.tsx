import type { ReactNode } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/date-picker";
import { FieldLabel } from "@/components/field-label";
import type { User } from "@/types";

export const can = (user: User, right: string) =>
  user.permissions.includes(right);
export function Window({
  title,
  description,
  children,
  onClose,
  onCloseAutoFocus,
}: {
  title: string;
  description: string;
  children: ReactNode;
  onClose: () => void;
  onCloseAutoFocus?: React.ComponentProps<
    typeof DialogContent
  >["onCloseAutoFocus"];
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="workflow-dialog sm:max-w-3xl"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}
export function ErrorMessage({ text }: { text: string }) {
  return text ? (
    <p className="error" role="alert">
      {text}
    </p>
  ) : null;
}
export function TextField({
  label,
  name,
  value,
  onChange,
  type,
  ...props
}: {
  label: string;
  name: string;
  value: string;
  onChange: (v: string) => void;
} & Omit<React.ComponentProps<typeof Input>, "onChange">) {
  return (
    <div className="field">
      <FieldLabel htmlFor={name} label={label} required={props.required} />
      {type === "date" || type === "datetime-local" ? (
        <DatePicker
          {...props}
          id={name}
          name={name}
          aria-label={label}
          value={value}
          onValueChange={onChange}
          withTime={type === "datetime-local"}
          min={props.min === undefined ? undefined : String(props.min)}
          max={props.max === undefined ? undefined : String(props.max)}
        />
      ) : (
        <Input
          id={name}
          name={name}
          value={value}
          type={type}
          onChange={(e) => onChange(e.target.value)}
          {...props}
        />
      )}
    </div>
  );
}

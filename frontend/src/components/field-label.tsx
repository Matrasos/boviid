import { useState } from "react";
import { Info } from "lucide-react";
import { Label } from "./ui/label";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "./ui/tooltip";

export function FieldLabel({
  htmlFor,
  label,
  required = false,
  hint,
}: {
  htmlFor: string;
  label: string;
  required?: boolean;
  hint?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="field-label-row">
      <Label htmlFor={htmlFor}>
        {label}
        {required && <span aria-hidden="true"> *</span>}
      </Label>
      {hint && (
        <TooltipProvider delayDuration={150}>
          <Tooltip open={open} onOpenChange={setOpen}>
            <TooltipTrigger asChild>
              <button
                type="button"
                className="field-help"
                aria-label={`Подсказка: ${label}`}
                onClick={(event) => {
                  event.preventDefault();
                  setOpen(true);
                }}
              >
                <Info size={15} aria-hidden="true" />
              </button>
            </TooltipTrigger>
            <TooltipContent
              className="field-help-content"
              side="top"
              sideOffset={6}
              collisionPadding={16}
              onEscapeKeyDown={(event) => {
                event.preventDefault();
                setOpen(false);
              }}
            >
              {hint}
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      )}
    </div>
  );
}

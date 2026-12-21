import type { ComponentProps } from "react";

// Leave partial decimal and negative entries in the browser while editing.
// Reconcile externally changed values (including undo) without moving the caret.
export function RackNumber({ value, onChange, ...props }: ComponentProps<"input">) {
  const committed = String(value ?? "");
  return <input {...props} defaultValue={committed}
    ref={field => {
      if (!field || field.dataset.committed === committed) return;
      field.dataset.committed = committed;
      if (field.valueAsNumber !== Number(value)) field.value = committed;
    }}
    onChange={event => {
      const field = event.currentTarget;
      if (field.validity.valid && Number.isFinite(field.valueAsNumber)) onChange?.(event);
    }}
    onBlur={event => { event.currentTarget.value = committed; }}
    onKeyDown={event => { if (event.key === "Enter" || event.key === "Escape") event.currentTarget.blur(); }}
  />;
}

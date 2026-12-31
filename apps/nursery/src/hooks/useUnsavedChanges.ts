import { useLayoutEffect } from "react";

const pending = new Set<symbol>();
export function hasUnsavedChanges() { return pending.size > 0; }

export function useUnsavedChanges(dirty: boolean) {
  useLayoutEffect(() => {
    if (!dirty) return;
    const id = Symbol();
    pending.add(id);
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => {
      pending.delete(id);
      window.removeEventListener("beforeunload", warn);
    };
  }, [dirty]);
}

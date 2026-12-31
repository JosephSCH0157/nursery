import { useLayoutEffect } from "react";

// Keep focus and pointer interaction inside the open drawer, restoring the
// previous inert state (including an outer modal) when the drawer unmounts.
export function useDrawerFocus(open: boolean, selector: string) {
  useLayoutEffect(() => {
    if (!open) return;
    const drawer = document.querySelector<HTMLElement>(selector);
    if (!drawer) return;
    const previous = document.activeElement;
    const inert: HTMLElement[] = [];
    for (let node: HTMLElement | null = drawer.parentElement; node?.parentElement; node = node.parentElement) {
      for (const sibling of Array.from(node.parentElement.children)) {
        if (sibling !== node && sibling instanceof HTMLElement && !sibling.inert) {
          inert.push(sibling);
          sibling.inert = true;
        }
      }
      if (node.parentElement === document.body) break;
    }
    const focusable = () => Array.from(drawer.querySelectorAll<HTMLElement>(
      "button:not(:disabled),input:enabled,textarea:enabled,select:enabled,a[href],summary,[tabindex='0']"
    )).filter(el => el.getClientRects().length && !el.closest("[inert]"));
    const trap = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || event.defaultPrevented) return;
      const items = focusable();
      const edge = event.shiftKey ? items[0] : items.at(-1);
      if (document.activeElement === edge || !drawer.contains(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? items.at(-1) : items[0])?.focus();
      }
    };
    focusable()[0]?.focus();
    drawer.addEventListener("keydown", trap);
    return () => {
      drawer.removeEventListener("keydown", trap);
      inert.forEach(el => { el.inert = false; });
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, [open, selector]);
}

import { isSessionRecording } from "../recording/recorderRegistry";
type ForgeNavItem = {
  id: string;
  label: string;
  to?: string;
  href?: string;
};

type ForgeMenuItem = {
  id: string;
  label: string;
  to?: string;
  href?: string;
  onClick?: () => void;
};

type ForgeNavSection = {
  id: string;
  title?: string;
  items: ForgeNavItem[];
};

type ForgeNavPayload = {
  schema: number;
  generated_at: string | null;
  tree: ForgeNavSection[];
};

const FORGE_NAV_BUTTON_ID = "forgeNavBtn";
const FORGE_NAV_WRAPPER_ID = "forgeNavWrap";
const DEFAULT_MOUNT_ID = "forge-menu-slot";
const FORGE_NAV_READY_SENTINEL = "__tpForgeNavReady";
const FORGE_NAV_POPUP_TITLE = "The Forge Menu";
const FORGE_NAV_TREE_ID = "forgeNavTree";
const FORGE_NAV_OVERLAY_ROOT_ID = "forgeNavOverlayRoot";
const FORGE_NAV_OVERLAY_STYLE_ID = "forgeNavOverlayStyles";
const FORGE_NAV_OVERLAY_TITLE_ID = "forgeNavOverlayTitle";

type ForgeNavOverlayState = {
  root: HTMLDivElement;
  onKeydown: (event: KeyboardEvent) => void;
};

type ForgeMenuInitOptions = {
  mountId?: string;
  extraItems?: ForgeMenuItem[];
  hideItems?: string[];
};

type ForgeNavRenderOptions = {
  extraItems?: ForgeMenuItem[];
  hideItems?: string[];
  extraActionHandlers?: Map<string, () => void>;
};
const FORGE_NAV_FALLBACK: ForgeNavPayload = {
  schema: 1,
  generated_at: null,
  tree: [
  {
    id: "forge",
    title: "Podcasters Forge",
    items: [
      { id: "home", label: "Production Dashboard", to: "/app" }
    ]
  },
  {
    id: "plan",
    title: "Plan & prepare",
    items: [
      { id: "barstock", label: "Bar-Stock · Ideas", to: "/app/barstock" },
      { id: "hearth", label: "Hearth · Scripts & preparation", to: "/app/hearth" },
      { id: "calendar", label: "Calendar · Recording sessions", to: "/app/tongs?mode=calendar" }
    ]
  },
  {
    id: "production",
    title: "Production",
    items: [
      { id: "anvil", label: "Anvil · Recording", to: "/app/anvil" },
      { id: "bellows", label: "Bellows · Remote recording", to: "/apps/bellows" },
      { id: "hammer", label: "Hammer · Editing", to: "/app/hammer" }
    ]
  },
  {
    id: "delivery",
    title: "Delivery & management",
    items: [
      { id: "tongs", label: "Tongs · Library & storage", to: "/app/tongs?mode=storage" },
      { id: "quench", label: "Quench · Publishing & export", to: "/app/quench" },
      { id: "ledger", label: "Ledger · Analytics", to: "/app/ledger" }
    ]
  },
  {
    id: "settings",
    title: "Personal & support",
    items: [
      { id: "profile", label: "My Account", to: "/app/account?section=profile" },
      { id: "settings-home", label: "Settings", to: "/app/settings" },
      { id: "about", label: "About the Forge", to: "/app/about" },
      { id: "help", label: "Help & Support", to: "/app/help" }
    ]
  }
],
};

function readString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length ? trimmed : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object";
}

function normalizePayload(raw: unknown): ForgeNavPayload | null {
  if (!isRecord(raw) || !Array.isArray(raw.tree)) return null;

  const tree: ForgeNavSection[] = [];
  for (const section of raw.tree) {
    if (!isRecord(section)) continue;
    const id = readString(section.id);
    const title = readString(section.title) ?? undefined;
    const rawItems = Array.isArray(section.items) ? section.items : [];
    if (!id || rawItems.length === 0) continue;

    const items: ForgeNavItem[] = [];
    for (const item of rawItems) {
      if (!isRecord(item)) continue;
      const itemId = readString(item.id);
      const label = readString(item.label);
      const to = readString(item.to) ?? undefined;
      const href = readString(item.href) ?? undefined;
      if (!itemId || !label || (!to && !href)) continue;
      items.push({ id: itemId, label, to, href });
    }

    if (!items.length) continue;
    tree.push({ id, title, items });
  }

  if (!tree.length) return null;
  return {
    schema: typeof raw.schema === "number" ? raw.schema : 1,
    generated_at: readString(raw.generated_at),
    tree,
  };
}

function getForgeHubOrigin(): string {
  const win = window as any;
  const fromEnv = readString(win.FORGE_HUB_ORIGIN);
  if (fromEnv) return fromEnv;
  const fromForgeConfig = readString(win.__forgeAppOrigin);
  const currentOrigin = readString(window.location.origin);
  if (!fromForgeConfig) return currentOrigin ?? "";

  // In local/dev sessions prefer same-origin routes so menu links stay usable.
  try {
    const current = new URL(currentOrigin ?? "http://localhost");
    const target = new URL(fromForgeConfig);
    const isLocalCurrent =
      current.hostname === "localhost" ||
      current.hostname === "127.0.0.1" ||
      current.hostname === "::1";
    if (isLocalCurrent) return current.origin;
    return target.origin;
  } catch {
    return currentOrigin ?? fromForgeConfig;
  }
}

function getBuildId(): string | null {
  const win = window as any;
  const explicit = readString(win.FORGE_BUILD_ID);
  if (explicit) return explicit;
  return readString(win.APP_VERSION) ?? null;
}

function buildNavUrl(): string {
  const base = getForgeHubOrigin() || window.location.origin;
  const navUrl = new URL("/forge-nav.json", base);
  const buildId = getBuildId();
  if (buildId) {
    navUrl.searchParams.set("v", buildId);
  }
  return navUrl.toString();
}

function resolveItemHref(item: ForgeNavItem): string {
  if (item.href) {
    if (/^https?:\/\//i.test(item.href)) return item.href;
    if (item.href.startsWith("/")) {
      const hubOrigin = getForgeHubOrigin();
      if (!hubOrigin) return item.href;
      try {
        return new URL(item.href, hubOrigin).toString();
      } catch {
        return item.href;
      }
    }
    return item.href;
  }
  const to = item.to;
  if (!to) return "#";
  if (/^https?:\/\//i.test(to)) return to;
  if (!(to === "/app" || to.startsWith("/app/") || to.startsWith("/apps/"))) return "#";

  const hubOrigin = getForgeHubOrigin() || window.location.origin;
  try {
    const target = new URL(to, hubOrigin);
    const current = new URLSearchParams(location.search);
    for (const key of ["workspace_id", "workpiece_id"]) {
      const value = current.get(key);
      if (value) target.searchParams.set(key, value);
    }
    return target.toString();
  } catch {
    return to;
  }
}

export async function loadForgeNav(): Promise<ForgeNavPayload> {
  try {
    const response = await fetch(buildNavUrl(), { cache: "default" });
    if (!response.ok) {
      throw new Error(`nav fetch failed: ${response.status}`);
    }
    const raw = await response.json();
    const parsed = normalizePayload(raw);
    if (!parsed) {
      throw new Error("nav payload shape is invalid.");
    }
    return parsed;
  } catch (err) {
    try { console.warn("[forge-nav] using fallback", err); } catch {}
    return FORGE_NAV_FALLBACK;
  }
}

function createSectionTitle(section: ForgeNavSection): HTMLElement | null {
  if (!section.title) return null;
  const el = document.createElement(section.id === "forge" ? "h3" : "div");
  el.textContent = section.title;
  if (section.id === "forge") {
    el.style.margin = "0";
    el.style.fontSize = "1rem";
  } else {
    el.style.fontSize = "0.85rem";
    el.style.opacity = "0.8";
  }
  return el;
}

function renderNavPanel(panel: HTMLDivElement, payload: ForgeNavPayload, opts: ForgeNavRenderOptions = {}): void {
  panel.innerHTML = "";
  const hiddenItems = new Set((opts.hideItems ?? []).map((id) => id.trim()).filter(Boolean));
  const actionHandlers = opts.extraActionHandlers ?? new Map<string, () => void>();

  payload.tree.forEach((section, idx) => {
    const sectionEl = document.createElement("div");
    sectionEl.style.marginTop = idx === 0 ? "0" : "12px";

    const titleEl = createSectionTitle(section);
    if (titleEl) sectionEl.appendChild(titleEl);

    const nav = document.createElement("nav");
    nav.style.display = "grid";
    nav.style.gap = section.id === "settings" ? "6px" : "8px";
    nav.style.marginTop = section.id === "settings" ? "4px" : "0";

    section.items.forEach((item) => {
      if (hiddenItems.has(item.id)) return;
      const href = resolveItemHref(item);
      const action = document.createElement("button");
      action.type = "button";
      action.textContent = item.label;
      action.dataset.forgeNavLink = "1";
      action.dataset.forgeNavHref = href;
      action.style.display = "block";
      action.style.width = "100%";
      action.style.padding = "6px 8px";
      action.style.borderRadius = "8px";
      action.style.border = "1px solid rgba(255,255,255,0.12)";
      action.style.background = "rgba(255,255,255,0.03)";
      action.style.color = "inherit";
      action.style.textAlign = "left";
      action.style.cursor = href === "#" ? "not-allowed" : "pointer";
      action.disabled = href === "#";
      nav.appendChild(action);
    });
    sectionEl.appendChild(nav);

    if (section.id === "forge") {
      const hr = document.createElement("hr");
      hr.style.border = "none";
      hr.style.borderTop = "1px solid rgba(255,255,255,0.16)";
      hr.style.margin = "12px 0";
      sectionEl.appendChild(hr);
    }

    panel.appendChild(sectionEl);
  });

  const extraItems = (opts.extraItems ?? []).filter((item) => !hiddenItems.has(item.id));
  if (!extraItems.length) return;

  const sectionEl = document.createElement("div");
  sectionEl.style.marginTop = "12px";

  const titleEl = document.createElement("div");
  titleEl.textContent = "Tools";
  titleEl.style.fontSize = "0.85rem";
  titleEl.style.opacity = "0.8";
  sectionEl.appendChild(titleEl);

  const nav = document.createElement("nav");
  nav.style.display = "grid";
  nav.style.gap = "6px";
  nav.style.marginTop = "4px";

  extraItems.forEach((item) => {
    const action = document.createElement("button");
    action.type = "button";
    action.textContent = item.label;
    action.style.display = "block";
    action.style.width = "100%";
    action.style.padding = "6px 8px";
    action.style.borderRadius = "8px";
    action.style.border = "1px solid rgba(255,255,255,0.12)";
    action.style.background = "rgba(255,255,255,0.03)";
    action.style.color = "inherit";
    action.style.textAlign = "left";

    const href = resolveItemHref(item);
    if (href !== "#") {
      action.dataset.forgeNavHref = href;
      action.style.cursor = "pointer";
    } else if (typeof item.onClick === "function") {
      action.dataset.forgeNavActionId = item.id;
      action.style.cursor = "pointer";
      actionHandlers.set(item.id, item.onClick);
    } else {
      action.style.cursor = "not-allowed";
      action.disabled = true;
    }

    nav.appendChild(action);
  });

  sectionEl.appendChild(nav);
  panel.appendChild(sectionEl);
}

function getOverlayState(): ForgeNavOverlayState | null {
  const win = window as any;
  const state = win.__forgeNavOverlayState as ForgeNavOverlayState | null | undefined;
  if (!state || !state.root) return null;
  return state;
}

function setOverlayState(state: ForgeNavOverlayState | null): void {
  const win = window as any;
  win.__forgeNavOverlayState = state;
}

function closeForgeMenuOverlay(): boolean {
  const state = getOverlayState();
  if (state) {
    try { document.removeEventListener("keydown", state.onKeydown, true); } catch {}
    try { state.root.remove(); } catch {}
    setOverlayState(null);
    return true;
  }

  const staleRoot = document.getElementById(FORGE_NAV_OVERLAY_ROOT_ID);
  if (staleRoot) {
    try { staleRoot.remove(); } catch {}
    return true;
  }
  return false;
}

function ensureOverlayStyles(): void {
  if (document.getElementById(FORGE_NAV_OVERLAY_STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = FORGE_NAV_OVERLAY_STYLE_ID;
  style.textContent = `
#${FORGE_NAV_OVERLAY_ROOT_ID} {
  position: fixed;
  inset: 0;
  z-index: 99999;
  pointer-events: none;
}
#${FORGE_NAV_OVERLAY_ROOT_ID} .forge-nav-overlay-backdrop {
  position: absolute;
  inset: 0;
  border: 0;
  margin: 0;
  padding: 0;
  background: rgba(5, 10, 18, 0.58);
  pointer-events: auto;
}
#${FORGE_NAV_OVERLAY_ROOT_ID} .forge-nav-overlay-panel {
  position: absolute;
  top: 12px;
  left: 12px;
  bottom: 12px;
  width: min(360px, calc(100vw - 24px));
  max-width: calc(100vw - 24px);
  border-radius: 14px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: #0b1020;
  color: #eaf0ff;
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.42);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  pointer-events: auto;
  animation: forge-nav-overlay-in 140ms ease-out;
  font: 14px/1.4 system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif;
}
#${FORGE_NAV_OVERLAY_ROOT_ID} .forge-nav-overlay-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 14px 14px 10px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
}
#${FORGE_NAV_OVERLAY_ROOT_ID} .forge-nav-overlay-head h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  letter-spacing: 0.02em;
}
#${FORGE_NAV_OVERLAY_ROOT_ID} .forge-nav-overlay-close {
  width: 32px;
  height: 32px;
  border: 1px solid rgba(255, 255, 255, 0.22);
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.04);
  color: inherit;
  cursor: pointer;
  font-size: 18px;
  line-height: 1;
}
#${FORGE_NAV_OVERLAY_ROOT_ID} .forge-nav-overlay-body {
  flex: 1 1 auto;
  overflow: auto;
  padding: 10px 14px;
}
#${FORGE_NAV_OVERLAY_ROOT_ID} .forge-nav-overlay-hint {
  padding: 0 14px 12px;
  opacity: 0.74;
  font-size: 12px;
}
#${FORGE_NAV_OVERLAY_ROOT_ID} .loading {
  opacity: 0.8;
  font-size: 12px;
}
#${FORGE_NAV_OVERLAY_ROOT_ID} button[data-forge-nav-link='1']:hover {
  background: rgba(90, 160, 255, 0.24) !important;
}
@keyframes forge-nav-overlay-in {
  from { opacity: 0; transform: translateX(-8px); }
  to { opacity: 1; transform: translateX(0); }
}
`;
  document.head.appendChild(style);
}

function openNavOverlayShell(): { panel: HTMLDivElement; closeOverlay: () => void } | null {
  try {
    ensureOverlayStyles();
    closeForgeMenuOverlay();

    const root = document.createElement("div");
    root.id = FORGE_NAV_OVERLAY_ROOT_ID;

    const backdrop = document.createElement("button");
    backdrop.type = "button";
    backdrop.className = "forge-nav-overlay-backdrop";
    backdrop.dataset.forgeNavClose = "1";
    backdrop.setAttribute("aria-label", "Close The Forge menu");
    root.appendChild(backdrop);

    const panelShell = document.createElement("section");
    panelShell.className = "forge-nav-overlay-panel";
    panelShell.setAttribute("role", "dialog");
    panelShell.setAttribute("aria-modal", "true");
    panelShell.setAttribute("aria-labelledby", FORGE_NAV_OVERLAY_TITLE_ID);

    const head = document.createElement("div");
    head.className = "forge-nav-overlay-head";

    const title = document.createElement("h2");
    title.id = FORGE_NAV_OVERLAY_TITLE_ID;
    title.textContent = FORGE_NAV_POPUP_TITLE;
    head.appendChild(title);

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "forge-nav-overlay-close";
    closeBtn.dataset.forgeNavClose = "1";
    closeBtn.setAttribute("aria-label", "Close The Forge menu");
    closeBtn.textContent = "×";
    head.appendChild(closeBtn);

    const body = document.createElement("div");
    body.className = "forge-nav-overlay-body";

    const tree = document.createElement("div");
    tree.id = FORGE_NAV_TREE_ID;
    tree.setAttribute("role", "menu");
    tree.setAttribute("aria-label", "Forge navigation");
    body.appendChild(tree);

    const hint = document.createElement("div");
    hint.className = "forge-nav-overlay-hint";
    hint.textContent = "Select an item to navigate.";

    panelShell.appendChild(head);
    panelShell.appendChild(body);
    panelShell.appendChild(hint);
    root.appendChild(panelShell);

    const opener = document.activeElement;
    const closeOverlay = () => {
      const state = getOverlayState();
      if (state && state.root !== root) return;
      try { document.removeEventListener("keydown", onKeydown, true); } catch {}
      try { root.remove(); } catch {}
      setOverlayState(null);
      if (opener instanceof HTMLElement) opener.focus();
    };

    const onKeydown = (event: KeyboardEvent) => {
      if (event.key === "Tab") {
        const stops = Array.from(panelShell.querySelectorAll<HTMLElement>("button:not(:disabled),a[href]"));
        if (!panelShell.contains(document.activeElement) || document.activeElement === (event.shiftKey ? stops[0] : stops[stops.length - 1])) {
          event.preventDefault();
          (event.shiftKey ? stops[stops.length - 1] : stops[0])?.focus();
        }
      }
      if (event.key !== "Escape") return;
      event.preventDefault();
      closeOverlay();
    };

    root.addEventListener("click", (event) => {
      const target = event.target as HTMLElement | null;
      if (!target?.closest("[data-forge-nav-close='1']")) return;
      event.preventDefault();
      closeOverlay();
    });

    document.addEventListener("keydown", onKeydown, true);
    setOverlayState({ root, onKeydown });
    document.body.appendChild(root);
    try { closeBtn.focus(); } catch {}
    return { panel: tree, closeOverlay };
  } catch {
    return null;
  }
}

function navigateFromOverlay(targetHref: string): void {
  if (isSessionRecording() || (window as any).__tpRecordingActive === true || (window as any).__forgeCapturePending?.()) {
    window.alert("Finish recording and check that the take is saved before leaving Anvil.");
    return;
  }
  try {
    window.location.assign(targetHref);
    return;
  } catch {}
  try { window.open(targetHref, "_blank", "noopener,noreferrer"); } catch {}
}

function wireOverlayLinks(
  panel: HTMLDivElement,
  closeOverlay: () => void,
  extraActionHandlers: Map<string, () => void>,
): void {
  panel.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const actionTrigger = target.closest<HTMLElement>("[data-forge-nav-action-id]");
    if (actionTrigger) {
      event.preventDefault();
      const actionId = readString(actionTrigger.dataset.forgeNavActionId) ?? null;
      if (!actionId) return;
      const action = extraActionHandlers.get(actionId);
      if (!action) return;
      closeOverlay();
      try { action(); } catch {}
      return;
    }
    const action = target.closest<HTMLElement>("[data-forge-nav-href]");
    if (!action) return;
    event.preventDefault();
    const targetHref = readString(action.dataset.forgeNavHref) ?? null;
    if (!targetHref || targetHref === "#") return;
    closeOverlay();
    navigateFromOverlay(targetHref);
  });
}

async function openForgeMenuOverlay(): Promise<void> {
  const shell = openNavOverlayShell();
  if (!shell) return;

  const { panel, closeOverlay } = shell;
  const opts = (window as any).__forgeMenuInitOptions as ForgeMenuInitOptions | undefined;
  const extraActionHandlers = new Map<string, () => void>();
  const loading = document.createElement("div");
  loading.className = "loading";
  loading.textContent = "Loading navigation...";
  panel.appendChild(loading);

  const payload = await loadForgeNav();
  if (!panel.isConnected) return;

  renderNavPanel(panel, payload, {
    extraItems: opts?.extraItems,
    hideItems: opts?.hideItems,
    extraActionHandlers,
  });
  wireOverlayLinks(panel, closeOverlay, extraActionHandlers);
}

export function initForgeMenu(opts: ForgeMenuInitOptions = {}): void {
  const mountId = readString(opts.mountId) ?? DEFAULT_MOUNT_ID;
  const mount = document.getElementById(mountId);
  if (!mount) return;

  const win = window as any;
  win.__forgeMenuInitOptions = opts;
  const readyKey = `${FORGE_NAV_READY_SENTINEL}:${mountId}`;
  if (win[readyKey]) return;
  win[readyKey] = true;

  if (document.getElementById(FORGE_NAV_BUTTON_ID)) return;

  const wrapper = document.createElement("span");
  wrapper.id = FORGE_NAV_WRAPPER_ID;
  wrapper.style.position = "relative";
  wrapper.style.display = "inline-flex";
  wrapper.style.alignItems = "center";
  wrapper.style.flex = "0 0 auto";
  mount.appendChild(wrapper);

  const button = document.createElement("button");
  button.id = FORGE_NAV_BUTTON_ID;
  button.className = "forge-nav-btn";
  button.type = "button";
  button.textContent = "☰";
  button.setAttribute("aria-label", "Open The Forge menu");
  button.setAttribute("aria-haspopup", "dialog");
  button.title = "The Forge menu";
  button.style.display = "inline-flex";
  button.style.alignItems = "center";
  button.style.justifyContent = "center";
  button.style.width = "34px";
  button.style.height = "34px";
  button.style.minWidth = "34px";
  button.style.minHeight = "34px";
  button.style.padding = "0";
  button.style.boxSizing = "border-box";
  button.style.flex = "0 0 auto";
  button.style.border = "1px solid rgba(255,255,255,0.28)";
  button.style.borderRadius = "10px";
  button.style.background = "rgba(14,20,32,0.92)";
  button.style.color = "rgba(233,240,255,0.96)";
  button.style.cursor = "pointer";
  button.style.fontSize = "18px";
  button.style.fontWeight = "700";
  button.style.lineHeight = "1";
  wrapper.appendChild(button);

  button.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (closeForgeMenuOverlay()) return;
    void openForgeMenuOverlay();
  });
}

export function initForgeNavMenu(opts: ForgeMenuInitOptions = {}): void {
  initForgeMenu(opts);
}

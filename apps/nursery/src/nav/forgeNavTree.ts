// SSOT: Forge navigation tree.
// Do not hardcode tool links in shells/menus; render this tree instead.
export type ForgeNavItem = {
  id: string;
  label: string;
  to?: string;
  href?: string;
  actionId?: string;
  badge?: string;
};

export const FORGE_NAV_ACTION_AI_CONTROLS = "ai-controls";

export type ForgeNavSection = {
  id: string;
  title?: string;
  items: ForgeNavItem[];
};

export function composeNav(base: ForgeNavSection[], extras?: ForgeNavSection[]) {
  return extras?.length ? [...base, ...extras] : base;
}

export const forgeNavTree: ForgeNavSection[] = [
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
];

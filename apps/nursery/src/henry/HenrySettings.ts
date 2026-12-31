import { createContext } from "react";
export const HenrySettings = createContext<{ workspace: string | null; open: () => void } | null>(null);

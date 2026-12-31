import { useEffect, useRef, useState } from "react";

export type HammerSaveIndicatorStatus = "editing" | "saving" | "saved" | "failed";

// Keep the minimum visible interval separate from the actual persistence state.
export function useHammerSaveIndicator(rawSaveIndicatorStatus: HammerSaveIndicatorStatus) {
  const [displaySaveIndicatorStatus, setDisplaySaveIndicatorStatus] = useState<HammerSaveIndicatorStatus>(rawSaveIndicatorStatus);
  const saveIndicatorStatusSinceRef = useRef<number>(Date.now());
  useEffect(() => {
    if (displaySaveIndicatorStatus === rawSaveIndicatorStatus) return;

    if (rawSaveIndicatorStatus === "saved" && displaySaveIndicatorStatus === "saving") {
      const elapsedMs = Date.now() - saveIndicatorStatusSinceRef.current;
      const remainingMs = Math.max(0, 500 - elapsedMs);
      const timer = window.setTimeout(() => {
        saveIndicatorStatusSinceRef.current = Date.now();
        setDisplaySaveIndicatorStatus("saved");
      }, remainingMs);
      return () => window.clearTimeout(timer);
    }

    saveIndicatorStatusSinceRef.current = Date.now();
    setDisplaySaveIndicatorStatus(rawSaveIndicatorStatus);
    return undefined;
  }, [displaySaveIndicatorStatus, rawSaveIndicatorStatus]);
  return displaySaveIndicatorStatus;
}

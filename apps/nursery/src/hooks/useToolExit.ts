import { useEffect } from "react";
import { useBlocker } from "react-router-dom";

export function useToolExit(reason: () => string | null) {
  const blocker = useBlocker(() => !!reason());
  useEffect(() => {
    if (blocker.state !== "blocked") return;
    const message = reason();
    if (message) { window.alert(message); blocker.reset(); }
    else blocker.proceed();
  }, [blocker, reason]);
}

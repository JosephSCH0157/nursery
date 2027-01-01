import { useCallback, useMemo } from "react";
import { activeMediaTimeToTransportTime, transportTimeToActiveMediaTime, type HammerPackagingTransport } from "./hammerPackagingTransport";
import { hammerShortOutputTimeToSourceTime, hammerShortSourceTimeToOutputTime, normalizeHammerShortTimingMap } from "./hammerShortTimingMap";

export function useHammerShortMediaTimeMapping(transport: HammerPackagingTransport, timingAuthority: unknown,
  clock?: {sourceAt:(t:number)=>number;programAt:(t:number)=>number}) {
  const timingMap = useMemo(() => normalizeHammerShortTimingMap(timingAuthority), [timingAuthority]);
  const resolveMediaTimeForTransportTime = useCallback((transportTimeSec: number) => {
    const activeTime = transportTimeToActiveMediaTime({ transport, timeSec: transportTimeSec });
    if (transport.phase !== "composition") return activeTime;
    const source = clock ? clock.sourceAt(activeTime) : activeTime;
    return timingMap ? hammerShortOutputTimeToSourceTime(timingMap, source) : source;
  }, [timingMap, transport, clock]);
  const resolveTransportTimeForMediaTime = useCallback((mediaTimeSec: number) => {
    const program = transport.phase === "composition";
    const t = program && timingMap ? hammerShortSourceTimeToOutputTime(timingMap,mediaTimeSec) : mediaTimeSec;
    return activeMediaTimeToTransportTime({transport,timeSec:program && clock ? clock.programAt(t) : t});
  }, [timingMap, transport, clock]);
  return { resolveMediaTimeForTransportTime, resolveTransportTimeForMediaTime };
}

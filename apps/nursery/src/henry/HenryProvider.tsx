import { knownAnswer } from "./guide";
import { classifyHenryAiLane } from "./henry-ai-cost-policy";
import { HenrySettings } from "./HenrySettings";
import type {
  HearthHenrySignal,
  HenryConversationTurn,
  HenrySuggestionKind,
  HenryObservation,
  HenryPreferenceState,
} from "@forge/shared/henry";
import { readHenryActivity, HENRY_HEARTH_SIGNAL_EVENT } from "@forge/shared/henry";
import { useImperativeHandle, useLayoutEffect, type Ref, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { useLayoutMode } from "@forge/ui-mobile";
import { supabase } from "../lib/supabase";
import { parseForgeRouteContext } from "../lib/forge-route-context";
import { useOptionalEpisodeWorkspace } from "../workspace/EpisodeWorkspaceContext";
import { buildHenryContext } from "./henryContext";
import {
  buildHenryActionAnswer,
  buildHenryContextSummary,
  resolveHenryObservation,
} from "./henryMessageEngine";
import { getHenryDeterministicSuggestion } from "./henry-deterministic-suggestions";
import { matchesHearthSignalRoute, readHearthHenrySignal } from "./henry-hearth-signal";
import { deriveHenryMode } from "./henry-mode";
import { buildHenrySignalFingerprint, shouldHenrySurfaceSuggestion } from "./henry-silence-policy";
import { canRenderHenrySurface } from "./henryRenderPolicy";
import { resolveHenryQuickActions } from "./henryQuickActions";
import { readCachedHenryPreferences, writeCachedHenryPreferences } from "./henryStorage";
import {
  type HenryMessageStateRow,
  getHenryMessageState,
  getHenryPreferences,
  trackHenryEvent,
  upsertHenryMessageState,
  upsertHenryPreferences,
} from "./henryService";
import { resolveHenrySuppressionState } from "./henrySuppression";
import { HenryLauncher, HenryObservationSlot, HenryPanel } from "./HenryUI";
import { resolveHenryStatusLabel } from "./henry-voice";
import "./Henry.css";

const OBSERVATION_COOLDOWN_MS = 15 * 60 * 1000;

function isMuted(preferences: HenryPreferenceState): boolean {
  if (!preferences.mutedUntil) return false;
  const untilMs = Date.parse(preferences.mutedUntil);
  return !Number.isNaN(untilMs) && untilMs > Date.now();
}

function deriveLocalSubtitle(pathname: string): string {
  if (pathname.startsWith("/app/hearth") || pathname.startsWith("/apps/hearth")) return "You are in Hearth";
  if (pathname.startsWith("/app/anvil")) return "You are in Anvil";
  if (pathname.startsWith("/app/hammer")) return "You are in Hammer";
  if (pathname.startsWith("/app/quench")) return "You are in Quench";
  if (pathname.startsWith("/app/tongs")) return "You are in Tongs";
  if (pathname.startsWith("/app/barstock") || pathname.startsWith("/app/bar-stock")) return "You are in Bar-Stock";
  if (pathname.startsWith("/app/settings")) return "You are in Settings";
  return "You are in the Forge";
}

async function askService(userId: string, context: ReturnType<typeof buildHenryContext>,
  signal: AbortSignal, question?: { id: string; question: string; previous: string[]; activity: string[] }) {
  const { data: { session } } = await supabase.auth.getSession();
  if (session?.user.id !== userId || signal.aborted) return null;
  const response = await fetch("/api/henry", {
    method: "POST", signal: AbortSignal.any([signal, AbortSignal.timeout(25000)]),
    redirect: "error", headers: { "Content-Type": "application/json", Authorization: "Bearer " + session.access_token },
    body: JSON.stringify({ action: question ? "ask" : "status", workspace: context.workspaceId,
      episode: context.workpieceId, screen: context.surface, ...question }),
  });
  if (response.status === 400) return { blocked: true };
  if (!response.ok) {
    const failure=await response.json().catch(()=>null);
    return {available:false,state:typeof failure?.state==="string"?String(failure.state):"temporary"};
  }
  return await response.json() as { verified?:boolean; state?:string; available?: boolean; operation?: string; text?: string; local?: boolean; blocked?: boolean };
}

export function HenryProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const layoutMode = useLayoutMode();
  const canRenderHenry = canRenderHenrySurface({
    pathname: location.pathname,
    layoutMode,
  });
  const [userId, setUserId] = useState<string | null | undefined>(undefined);
  const open = useRef<() => void>(null);
  useEffect(() => {
    // INITIAL_SESSION and all subsequent changes share one ordered source.
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user.id ?? null);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  const route = parseForgeRouteContext(location.search);
  const episodeId = useOptionalEpisodeWorkspace()?.episode.episodeId;
  const visible = canRenderHenry && userId !== undefined;
  // Only remount the disposable assistant. Never reset a recorder or editor.
  const scope = JSON.stringify([userId, route.workspaceId, route.workpieceId, episodeId,
    route.hasInvalidWorkspaceId || route.hasInvalidWorkpieceId ? location.search : null]);
  return (
    <HenrySettings.Provider value={visible ? { workspace: route.workspaceId, open: () => open.current?.() } : null}>
      {children}
      {visible && <HenryScope key={scope} userId={userId} open={open} />}
    </HenrySettings.Provider>
  );
}

type SessionProps = { userId: string | null; open: Ref<() => void> };
type FollowThrough = { fromPath: string; issuedAtMs: number } | null;

function HenryScope(props: SessionProps) {
  // Only a navigation hint may survive tool changes within the same scope.
  const pendingFollowThroughRef = useRef<FollowThrough>(null);
  const { pathname } = useLocation();
  return <HenrySession key={pathname} {...props} pendingFollowThroughRef={pendingFollowThroughRef} />;
}

function HenrySession({ userId, open, pendingFollowThroughRef }: SessionProps & {
  pendingFollowThroughRef: { current: FollowThrough };
}) {
  const location = useLocation();
  const episodeCtx = useOptionalEpisodeWorkspace();
  const routeContext = useMemo(() => parseForgeRouteContext(location.search), [location.search]);
  const henryContext = useMemo(
    () => buildHenryContext({
      pathname: location.pathname,
      routeContext,
      episode: episodeCtx?.episode ?? null,
    }),
    [episodeCtx?.episode, location.pathname, routeContext],
  );
  const summaryLines = useMemo(() => buildHenryContextSummary(henryContext), [henryContext]);
  const quickActions = useMemo(() => resolveHenryQuickActions(henryContext.surface), [henryContext.surface]);
  const subtitle = useMemo(() => deriveLocalSubtitle(location.pathname), [location.pathname]);

  const cachedPreferences = useMemo(
    () => readCachedHenryPreferences({ userId, workspaceId: routeContext.workspaceId }),
    [routeContext.workspaceId, userId],
  );
  const [storedPreferences, setStoredPreferences] = useState<{
    userId: string | null;
    workspaceId: string | null;
    value: HenryPreferenceState | null;
  }>({
    userId: null,
    workspaceId: null,
    value: null,
  });
  const [panelOpen, setPanelOpen] = useState(false);
  useImperativeHandle(open, () => () => setPanelOpen(true), []);
  const [actionAnswer, setActionAnswer] = useState<string | null>(null);
  const [showChat, setShowChat] = useState(true);
  const [notice, setNotice] = useState("");
  const offeredOperation = useRef<string | undefined>(undefined);
  const [availability,setAvailability]=useState("checking");
  const [aiReady, setAiReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const [statusRevision, refreshStatus] = useState(0);
  useLayoutEffect(() => {
    if (!panelOpen || !showChat) {
      pending.current?.abort();
      pending.current = null;
      setBusy(false);
    }
    return () => pending.current?.abort();
  }, [panelOpen, showChat]);
  useEffect(() => {
    if (!panelOpen || !showChat) return;
    if (!routeContext.workspaceId || !userId) {
      setAvailability("no-session");
      setAiReady(false);
      return;
    }
    setAvailability("checking");
    setAiReady(false);
    const controller = new AbortController();
    void askService(userId, henryContext, controller.signal)
      .then(result => {
        if (controller.signal.aborted) return;
        offeredOperation.current = result?.operation;
        setAvailability(result?.state??"temporary");
        setAiReady(result?.available === true && result.verified === true);
      })
      .catch(() => { if (!controller.signal.aborted) {setAvailability("temporary");setAiReady(false);} });
    return () => controller.abort();
  }, [henryContext, panelOpen, routeContext.workspaceId, showChat, userId, statusRevision]);
  const [chatDraft, setChatDraft] = useState("");
  const [conversation, setConversation] = useState<HenryConversationTurn[]>([]);
  const [observation, setObservation] = useState<HenryObservation | null>(null);
  const [latestHearthSignal, setLatestHearthSignal] = useState<HearthHenrySignal | null>(null);
  const [storedMessageState, setStoredMessageState] = useState<{
    userId: string | null;
    workspaceId: string | null;
    rows: Map<string, HenryMessageStateRow>;
  }>({
    userId: null,
    workspaceId: null,
    rows: new Map(),
  });
  const aiQuestions = useRef<string[]>([]);
  const trackedObservationKeyRef = useRef<string | null>(null);
  const lastAmbientSuggestionRef = useRef<{
    kind: HenrySuggestionKind | null;
    shownAtMs: number | null;
    signalFingerprint: string | null;
    mode: ReturnType<typeof deriveHenryMode>;
    tagValidationOk: boolean | null;
  }>({
    kind: null,
    shownAtMs: null,
    signalFingerprint: null,
    mode: null,
    tagValidationOk: null,
  });

  const preferences = storedPreferences.userId === userId
    && storedPreferences.workspaceId === routeContext.workspaceId
    && storedPreferences.value
    ? storedPreferences.value
    : cachedPreferences;
  const messageState = useMemo(
    () => (
      storedMessageState.userId === userId
      && storedMessageState.workspaceId === routeContext.workspaceId
        ? storedMessageState.rows
        : new Map<string, HenryMessageStateRow>()
    ),
    [routeContext.workspaceId, storedMessageState, userId],
  );

  const muted = isMuted(preferences);
  useLayoutEffect(() => {
    if (typeof window === "undefined") return;
    const onSignal = (event: Event) => {
      const signal = readHearthHenrySignal(event);
      if (!signal) return;
      setLatestHearthSignal(signal);
    };
    window.addEventListener(HENRY_HEARTH_SIGNAL_EVENT, onSignal);
    return () => window.removeEventListener(HENRY_HEARTH_SIGNAL_EVENT, onSignal);
  }, []);

  const hearthSignal = useMemo(
    () => (matchesHearthSignalRoute(latestHearthSignal, routeContext) ? latestHearthSignal : null),
    [latestHearthSignal, routeContext],
  );
  const henryMode = useMemo(
    () => deriveHenryMode({ context: henryContext, hearthSignal }),
    [hearthSignal, henryContext],
  );
  const deterministicSuggestion = useMemo(
    () => getHenryDeterministicSuggestion({ context: henryContext, mode: henryMode, hearthSignal }),
    [hearthSignal, henryContext, henryMode],
  );
  const launcherStatusLabel = useMemo(() => resolveHenryStatusLabel(henryMode), [henryMode]);
  const currentSignalFingerprint = useMemo(
    () => buildHenrySignalFingerprint(hearthSignal),
    [hearthSignal],
  );

  const suppression = useMemo(
    () => resolveHenrySuppressionState({ pathname: location.pathname, panelOpen, mutedUntil: preferences.mutedUntil }),
    [location.pathname, panelOpen, preferences.mutedUntil],
  );
  const ambientSuggestionObservation = useMemo(() => {
    if (!deterministicSuggestion || henryContext.surface !== "hearth") return null;
    const shouldSurface = shouldHenrySurfaceSuggestion({
      context: henryContext,
      signal: hearthSignal,
      mode: henryMode,
      suggestion: deterministicSuggestion,
      history: {
        // The suppression contract compares against the observation time, not render identity.
        // eslint-disable-next-line react-hooks/purity
        nowMs: Date.now(),
        explicitUserInvocation: false,
        userIsTyping: suppression.reasons.includes("typing-focus"),
        userMutedHenry: muted || suppression.reasons.includes("muted"),
        previousMode: lastAmbientSuggestionRef.current.mode,
        previousTagValidationOk: lastAmbientSuggestionRef.current.tagValidationOk,
        lastSignalFingerprint: lastAmbientSuggestionRef.current.signalFingerprint,
        lastSuggestionKind: lastAmbientSuggestionRef.current.kind,
        lastSuggestionAtMs: lastAmbientSuggestionRef.current.shownAtMs,
      },
    });
    if (!shouldSurface) return null;
    return {
      id: `hearth:suggestion:${deterministicSuggestion.kind}`,
      text: deterministicSuggestion.text,
      surface: "hearth" as const,
    };
  }, [deterministicSuggestion, henryContext, hearthSignal, henryMode, suppression.reasons, muted]);

  useEffect(() => {
    const workspaceId = routeContext.workspaceId;
    if (!workspaceId || !userId) return;
    let cancelled = false;
    void getHenryPreferences(workspaceId)
      .then((fromDb) => {
        if (cancelled || !fromDb) return;
        setStoredPreferences({
          userId,
          workspaceId,
          value: fromDb,
        });
        writeCachedHenryPreferences({ userId, workspaceId, preferences: fromDb });
      })
      .catch(() => {
        // keep cache fallback
      });
    return () => {
      cancelled = true;
    };
  }, [routeContext.workspaceId, userId]);

  useEffect(() => {
    const workspaceId = routeContext.workspaceId;
    if (!workspaceId || !userId) return;
    let cancelled = false;
    void getHenryMessageState(workspaceId)
      .then((rows) => {
        if (cancelled) return;
        setStoredMessageState({
          userId,
          workspaceId,
          rows,
        });
      })
      .catch(() => {
        if (cancelled) return;
        setStoredMessageState({
          userId,
          workspaceId,
          rows: new Map(),
        });
      });
    return () => {
      cancelled = true;
    };
  }, [routeContext.workspaceId, userId]);

  useEffect(() => {
    let cancelled = false;
    const nextObservation = (() => {
      if (!preferences.showHenry || preferences.hideTips || panelOpen || suppression.isSuppressed) {
        return null;
      }
      const candidate = henryContext.surface === "hearth"
        ? ambientSuggestionObservation
        : resolveHenryObservation(henryContext);
      if (!candidate) return null;

      const existing = messageState.get(candidate.id);
      if (existing?.cooldownUntil) {
        const cooldownMs = Date.parse(existing.cooldownUntil);
        if (!Number.isNaN(cooldownMs) && cooldownMs > Date.now()) {
          return null;
        }
      }
      return candidate;
    })();

    queueMicrotask(() => {
      if (cancelled) return;
      setObservation(nextObservation);
    });

    return () => {
      cancelled = true;
    };
  }, [
    henryContext,
    ambientSuggestionObservation,
    location.pathname,
    messageState,
    panelOpen,
    preferences.hideTips,
    preferences.showHenry,
    suppression.isSuppressed,
  ]);

  useEffect(() => {
    const currentObservation = observation;
    const observationKey = observation
      ? `${routeContext.workspaceId ?? "none"}:${routeContext.workpieceId ?? "none"}:${observation.id}`
      : null;
    if (!observationKey) {
      trackedObservationKeyRef.current = null;
      return;
    }
    if (trackedObservationKeyRef.current === observationKey) return;
    trackedObservationKeyRef.current = observationKey;

    const workspaceId = routeContext.workspaceId;
    if (!workspaceId || !currentObservation) return;
    void upsertHenryMessageState({
      workspaceId,
      messageId: currentObservation.id,
      lastSeenAt: new Date().toISOString(),
    }).catch(() => {
      // non-fatal in ambient assistant surface
    });
    void trackHenryEvent({
      workspaceId,
      workpieceId: routeContext.workpieceId,
      eventName: "observation_shown",
      surface: henryContext.surface,
      metadata: { messageId: currentObservation.id },
    }).catch(() => {
      // non-fatal in ambient assistant surface
    });
  }, [henryContext.surface, observation, routeContext.workspaceId, routeContext.workpieceId]);

  useEffect(() => {
    if (!observation || henryContext.surface !== "hearth") return;
    if (!observation.id.startsWith("hearth:suggestion:")) return;
    const kind = observation.id.slice("hearth:suggestion:".length) as HenrySuggestionKind;
    lastAmbientSuggestionRef.current = {
      kind,
      shownAtMs: Date.now(),
      signalFingerprint: currentSignalFingerprint,
      mode: henryMode,
      tagValidationOk: hearthSignal?.tagValidationOk ?? null,
    };
  }, [currentSignalFingerprint, hearthSignal?.tagValidationOk, henryMode, henryContext.surface, observation]);

  function persistPreferences(next: HenryPreferenceState): void {
    setStoredPreferences({
      userId,
      workspaceId: routeContext.workspaceId,
      value: next,
    });
    writeCachedHenryPreferences({
      userId,
      workspaceId: routeContext.workspaceId,
      preferences: next,
    });
    if (!routeContext.workspaceId || !userId) return;
    void upsertHenryPreferences(routeContext.workspaceId, next).catch(() => {
      // non-fatal, cache retains current setting
    });
  }

  function handleOpenPanel(): void {
    if (!preferences.showHenry) return;
    setPanelOpen(true);
    void trackHenryEvent({
      workspaceId: routeContext.workspaceId,
      workpieceId: routeContext.workpieceId,
      eventName: "panel_open",
      surface: henryContext.surface,
    }).catch(() => {
      // non-fatal in ambient assistant surface
    });
  }

  function handleQuickAction(actionId: string): void {
    if (actionId === "hide-tips") {
      const next = { ...preferences, hideTips: true };
      persistPreferences(next);
      setActionAnswer("Contextual tips are now hidden. You can re-enable them anytime.");
    } else if (actionId === "ask-henry") {
      setShowChat(true);
      setActionAnswer(null);
    } else {
      setActionAnswer(buildHenryActionAnswer(actionId, henryContext, {
        activity: readHenryActivity(henryContext),
        mode: henryMode,
        suggestion: deterministicSuggestion,
        hearthSignal,
      }));
    }

    const eventName = actionId === "what-next" ? "next_step_shown" : "quick_action";
    if (actionId === "what-next") {
      pendingFollowThroughRef.current = {
        fromPath: location.pathname,
        issuedAtMs: Date.now(),
      };
    }
    void trackHenryEvent({
      workspaceId: routeContext.workspaceId,
      workpieceId: routeContext.workpieceId,
      eventName,
      surface: henryContext.surface,
      metadata: { actionId },
    }).catch(() => {
      // non-fatal in ambient assistant surface
    });
  }

  function handleDismissObservation(): void {
    if (!observation) return;
    const workspaceId = routeContext.workspaceId;
    const now = new Date();
    const cooldownUntil = new Date(now.getTime() + OBSERVATION_COOLDOWN_MS).toISOString();
    setStoredMessageState((prev) => {
      const previousRows = prev.userId === userId && prev.workspaceId === routeContext.workspaceId
        ? prev.rows
        : new Map<string, HenryMessageStateRow>();
      const next = new Map(previousRows);
      const existing = next.get(observation.id);
      next.set(observation.id, {
        messageId: observation.id,
        lastSeenAt: existing?.lastSeenAt ?? now.toISOString(),
        lastDismissedAt: now.toISOString(),
        cooldownUntil,
        dismissCount: (existing?.dismissCount ?? 0) + 1,
        updatedAt: now.toISOString(),
      });
      return {
        userId,
        workspaceId: routeContext.workspaceId,
        rows: next,
      };
    });

    if (!workspaceId) return;
    void upsertHenryMessageState({
      workspaceId,
      messageId: observation.id,
      lastSeenAt: now.toISOString(),
      lastDismissedAt: now.toISOString(),
      cooldownUntil,
      incrementDismiss: 1,
    }).catch(() => {
      // non-fatal in ambient assistant surface
    });
    void trackHenryEvent({
      workspaceId,
      workpieceId: routeContext.workpieceId,
      eventName: "observation_dismissed",
      surface: henryContext.surface,
      metadata: { messageId: observation.id },
    }).catch(() => {
      // non-fatal in ambient assistant surface
    });
  }

  const liveHints = useRef<() => string[]>(() => []);
  useLayoutEffect(() => {
    liveHints.current = () => {
      const hints: string[] = readHenryActivity(henryContext);
      if (henryContext.surface === "hearth" && hearthSignal) {
        if (hearthSignal.hasDraft) hints.push("draft");
        if (hearthSignal.isApprovedOrReady) hints.push("approved");
        if (hearthSignal.tagValidationOk === false) hints.push("needsReview");
      }
      return [...new Set(hints)].sort();
    };
  }, [henryContext, hearthSignal]);

  const localReady=Boolean(userId && routeContext.workspaceId && !aiReady && !busy
    && availability!=="checking" && availability!=="no-session" && !notice);
  async function handleSendChat(): Promise<void> {
    const prompt = chatDraft.trim();
    if (!prompt || pending.current || (!aiReady && !localReady) || !userId || !panelOpen || !showChat) return;
    const lane = classifyHenryAiLane(prompt, henryContext);
    if (lane === "user_metered") {
      setNotice("Use the creation tools in Hearth for generation requests. Nothing was sent to AI.");
      return;
    }
    // Display the existing turn directly. Never submit a draft or reconstruct history.
    if (/what (?:did i|was my).*(?:ask|question)|repeat my (?:last|previous)/i.test(prompt)) {
      const last = aiQuestions.current.at(-1);
      setNotice(last ? "Previous question · " + last : "No earlier question in this chat.");
      return;
    }
    if (!aiReady) {
      // Local help stays separate from provider history and never replays a failed draft.
      const answer=knownAnswer(prompt);
      setNotice(answer ? "Local guide · "+answer : "The local guide doesn’t cover this yet. Check Help & Support or try when AI is available.");
      return;
    }
    const activity = liveHints.current();
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setNotice("");
    const nowIso = new Date().toISOString();
    const result = await askService(userId, henryContext, controller.signal, {
      id: offeredOperation.current ?? crypto.randomUUID(), question: prompt,
      previous: aiQuestions.current, activity,
    }).catch(() => null);
    if (controller.signal.aborted || pending.current !== controller) return;
    pending.current = null;
    setBusy(false);
    if (JSON.stringify(activity) !== JSON.stringify(liveHints.current())) {
      setAiReady(false);
      refreshStatus(n => n+1);
      setNotice("Your screen changed. Review your question before sending it again.");
      return;
    }
    // Only a validated provider response may become an assistant turn.
    if (result?.blocked || result?.local) {
      setNotice("This question can’t be sent to AI. Ask about using a Forge tool and leave out private details.");
      return;
    }
    setAiReady(false);
    if (typeof result?.text !== "string" || !result.text.trim() || result.available === false) {
      setAvailability(result?.state ?? "temporary");
      setNotice("No verified reply was received. Your draft is still here.");
      return;
    }
    refreshStatus(n => n+1);
    aiQuestions.current = [...aiQuestions.current, prompt].slice(-2);
    const userTurn: HenryConversationTurn = { role: "user", text: prompt, timestampIso: nowIso };
    const assistantTurn: HenryConversationTurn = {
      role: "assistant", text: result.text, timestampIso: new Date().toISOString(),
    };
    setConversation((prev): HenryConversationTurn[] => [...prev, userTurn, assistantTurn].slice(-20));
    setChatDraft("");
    void trackHenryEvent({
      workspaceId: routeContext.workspaceId,
      workpieceId: routeContext.workpieceId,
      eventName: "freeform_asked",
      surface: henryContext.surface,
      metadata: { ai_lane: lane },
    }).catch(() => {
      // non-fatal in ambient assistant surface
    });
  }

  function handleMuteFor(minutes: number | null): void {
    const mutedUntil = typeof minutes === "number"
      ? new Date(Date.now() + (minutes * 60_000)).toISOString()
      : null;
    const next = { ...preferences, mutedUntil };
    persistPreferences(next);
    if (mutedUntil) {
      void trackHenryEvent({
        workspaceId: routeContext.workspaceId,
        workpieceId: routeContext.workpieceId,
        eventName: "muted",
        surface: henryContext.surface,
      }).catch(() => {
        // non-fatal in ambient assistant surface
      });
    }
  }


  useEffect(() => {
    const pendingFollowThrough = pendingFollowThroughRef.current;
    if (!pendingFollowThrough) return;
    if (pendingFollowThrough.fromPath === location.pathname) return;
    if (Date.now() - pendingFollowThrough.issuedAtMs > 2 * 60 * 1000) {
      pendingFollowThroughRef.current = null;
      return;
    }
    void trackHenryEvent({
      workspaceId: routeContext.workspaceId,
      workpieceId: routeContext.workpieceId,
      eventName: "follow_through",
      surface: henryContext.surface,
      metadata: {
        fromPath: pendingFollowThrough.fromPath,
        toPath: location.pathname,
      },
    }).catch(() => {
      // non-fatal in ambient assistant surface
    });
    pendingFollowThroughRef.current = null;
  }, [
    pendingFollowThroughRef,
    henryContext.surface,
    location.pathname,
    routeContext.workspaceId,
    routeContext.workpieceId,
  ]);

  return (
    <>
      {(preferences.showHenry || panelOpen) ? (
        <>
          <HenryObservationSlot
            observation={observation}
            onDismiss={handleDismissObservation}
            onHideTips={() => {
              persistPreferences({ ...preferences, hideTips: true });
            }}
          />
          <HenryLauncher
            muted={muted}
            statusLabel={launcherStatusLabel}
            onClick={() => {
              void trackHenryEvent({
                workspaceId: routeContext.workspaceId,
                workpieceId: routeContext.workpieceId,
                eventName: "launcher_click",
                surface: henryContext.surface,
              }).catch(() => {
                // non-fatal in ambient assistant surface
              });
              handleOpenPanel();
            }}
          />
          {panelOpen ? (
            <HenryPanel
              title={subtitle}
              summaryLines={summaryLines}
              actions={quickActions}
              actionAnswer={actionAnswer}
              showChat={showChat}
              chatDraft={chatDraft}
              conversation={conversation}
              preferences={preferences}
              busy={busy}
              aiReady={aiReady}
              localReady={localReady}
              availability={availability}
              notice={notice}
              onCheckStatus={() => refreshStatus(n => n+1)}
              onClear={() => {
                pending.current?.abort();
                pending.current = null;
                setBusy(false);
                aiQuestions.current = [];
                setConversation([]);
                setNotice("");
                setAiReady(false);
                refreshStatus(n => n+1);
                setChatDraft("");
                setActionAnswer(null);
              }}
              onClose={() => { setPanelOpen(false); setAiReady(false); }}
              onAction={handleQuickAction}
              onSetShowHenry={(value) => persistPreferences({ ...preferences, showHenry: value })}
              onSetHideTips={(value) => persistPreferences({ ...preferences, hideTips: value })}
              onSetMutedForMinutes={handleMuteFor}
              onToggleChat={() => { setAiReady(false); setShowChat((prev) => !prev); }}
              onChangeChatDraft={value => { setNotice(""); setChatDraft(value); }}
              onSendChat={() => void handleSendChat()}
            />
          ) : null}
        </>
      ) : null}
    </>
  );
}

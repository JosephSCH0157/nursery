import { useLayoutEffect, useRef } from "react";
import type { HenryConversationTurn, HenryObservation, HenryPreferenceState, HenryQuickAction } from "@forge/shared/henry";

type HenryLauncherProps = {
  muted: boolean;
  statusLabel?: string;
  onClick: () => void;
};

export function HenryLauncher({ muted, statusLabel, onClick }: HenryLauncherProps) {
  const visibleStatus = muted ? "muted" : (statusLabel?.trim() || "AI guide");
  return (
    <button
      type="button"
      className={`henry-launcher${muted ? " is-muted" : ""}`}
      onClick={onClick}
      aria-label="Open Henry"
      title={muted ? "Henry is muted" : "Open Henry"}
    >
      <span className="henry-launcher__label">Henry</span>
      <span className="henry-launcher__status">{visibleStatus}</span>
    </button>
  );
}

type HenryObservationSlotProps = {
  observation: HenryObservation | null;
  onDismiss: () => void;
  onHideTips: () => void;
};

export function HenryObservationSlot({ observation, onDismiss, onHideTips }: HenryObservationSlotProps) {
  if (!observation) return null;
  return (
    <aside className="henry-observation" role="status" aria-live="polite">
      <span className="henry-observation__text">{observation.text}</span>
      <div className="henry-observation__actions">
        <button type="button" onClick={onHideTips} aria-label="Hide Henry tips">Hide tips</button>
        <button type="button" onClick={onDismiss} aria-label="Dismiss Henry observation">Dismiss</button>
      </div>
    </aside>
  );
}

type HenryPanelProps = {
  title: string;
  summaryLines: string[];
  actions: HenryQuickAction[];
  actionAnswer: string | null;
  showChat: boolean;
  chatDraft: string;
  conversation: HenryConversationTurn[];
  preferences: HenryPreferenceState;
  aiReady: boolean;
  localReady?: boolean;
  availability?: string;
  busy: boolean;
  notice: string;
  onCheckStatus: () => void;
  onClear: () => void;
  onClose: () => void;
  onAction: (actionId: string) => void;
  onSetShowHenry: (value: boolean) => void;
  onSetHideTips: (value: boolean) => void;
  onSetMutedForMinutes: (minutes: number | null) => void;
  onToggleChat: () => void;
  onChangeChatDraft: (value: string) => void;
  onSendChat: () => void;
};

export function HenryPanel(props: HenryPanelProps) {
  const log = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [props.conversation, props.showChat]);
  const {
    title,
    summaryLines,
    actions,
    actionAnswer,
    showChat,
    chatDraft,
    conversation,
    preferences,
    onClose,
    onAction,
    onSetShowHenry,
    onSetHideTips,
    onSetMutedForMinutes,
    onToggleChat,
    onChangeChatDraft,
    onSendChat,
  } = props;
  const canSend=!!(props.aiReady || props.localReady) && !props.busy && Boolean(chatDraft.trim());
  return (
    <aside className="henry-panel" role="dialog" aria-modal="false" aria-label="Henry panel">
      <header className="henry-panel__header">
        <div>
          <h2>Henry · Apprentice of the Forge</h2>
          <p>{title}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close Henry panel">Close</button>
      </header>

      <section className="henry-panel__section">
        <div className="henry-panel__chat-header">
          <h3>AI conversation</h3>
          <button type="button" onClick={onToggleChat}>
            {showChat ? "Hide chat" : "Show chat"}
          </button>
        </div>
        {showChat ? (
          <div className="henry-panel__chat">
            <p role="status">{props.busy ? "Waiting for Henry…"
              : props.aiReady ? "Send or press Enter to share your question, up to two previous questions, the current tool, role, episode selection status and activity with OpenAI. Leave out private details."
              : props.availability === "checking" ? "Checking AI access…"
              : props.availability === "local" ? "AI chat is off. The tool guide is available below."
              : props.availability === "no-session" ? "Sign in and select a workspace to chat."
              : props.availability === "excluded" ? "AI not included or unavailable for this account"
              : props.availability === "unavailable" ? "AI unavailable"
              : "AI temporarily unavailable"}</p>
            {props.localReady && <p>Local assistance available. Your question stays on this device.</p>}
            {!props.aiReady && !props.busy && props.availability !== "checking" && props.availability !== "no-session" &&
              <button type="button" onClick={props.onCheckStatus}>Check AI availability</button>}
            <button type="button" onClick={props.onClear}>Clear chat</button>
            <div ref={log} className="henry-panel__chat-log" aria-live="polite">
              {conversation.length === 0 ? <p>I’m Henry, the blacksmith’s apprentice. How can I help you?</p> : null}
              {conversation.map((turn, index) => (
                <p key={`${turn.role}-${turn.timestampIso}-${index}`}>
                  <strong>{turn.role === "assistant" ? "Henry" : "You"}:</strong> {turn.text}
                </p>
              ))}
            </div>
            {props.notice && <p role="alert">{props.notice}</p>}
            <div className="henry-panel__chat-row">
              <textarea
                rows={2}
                value={chatDraft}
                onChange={(event) => onChangeChatDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== "Enter") return;
                  if (event.shiftKey || event.nativeEvent.isComposing) return;
                  event.preventDefault();
                  if(!event.repeat && canSend) onSendChat();
                }}
                disabled={props.busy}
                maxLength={600}
                autoComplete="off"
                aria-label="Question for Henry"
                placeholder="Ask Henry about the Forge…"
              />
              <button type="button" onClick={onSendChat} disabled={!canSend}>
                Send
              </button>
            </div>
            <p>Shift+Enter adds a line. Changing tools, accounts, workspaces or episodes clears this chat.</p>
          </div>
        ) : null}
      </section>

      <section className="henry-panel__section">
        <h3>On this screen</h3>
        <ul>
          {summaryLines.map((line) => <li key={line}>{line}</li>)}
        </ul>
      </section>

      <section className="henry-panel__section">
        <h3>Local tool guide</h3>
        <div className="henry-panel__actions">
          {actions.filter(action => action.id !== "ask-henry").map((action) => (
            <button
              key={action.id}
              type="button"
              disabled={!action.enabled}
              onClick={() => onAction(action.id)}
            >
              {action.label}
            </button>
          ))}
        </div>
      </section>

      {actionAnswer ? (
        <section className="henry-panel__section">
          <h3>Tool reference</h3>
          <pre className="henry-panel__answer">{actionAnswer}</pre>
        </section>
      ) : null}

      <section className="henry-panel__section">
        <h3>Preferences</h3>
        <label>
          <input
            type="checkbox"
            checked={preferences.showHenry}
            onChange={(event) => onSetShowHenry(event.target.checked)}
          />
          Show Henry
        </label>
        <label>
          <input
            type="checkbox"
            checked={preferences.hideTips}
            onChange={(event) => onSetHideTips(event.target.checked)}
          />
          Hide contextual tips
        </label>
        <div className="henry-panel__actions">
          <button type="button" onClick={() => onSetMutedForMinutes(30)}>Mute 30m</button>
          <button type="button" onClick={() => onSetMutedForMinutes(null)}>Unmute</button>
        </div>
      </section>
    </aside>
  );
}

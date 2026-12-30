import { supabase } from "../../forge/supabaseClient";

type Offer = { state: string; ticket?: string; expires?: string };
type Usage = { owner?: boolean; remaining_ms: number; reset_at: string; notice?: number };

function banner(message: string, action?: [string, () => void]) {
  let panel = document.getElementById("forge-recognition-status");
  if (!panel) {
    panel = document.createElement("aside");
    panel.id = "forge-recognition-status";
    panel.setAttribute("role", "status");
    panel.style.cssText = "position:fixed;bottom:6px;right:8px;z-index:10000;background:#182632;color:white;padding:6px 10px;border-radius:6px;font:14px system-ui;max-width:32ch";
    (document.querySelector(".asr-topbar") ?? document.body).append(panel);
    if (panel.parentElement !== document.body) panel.style.position = "static";
  }
  panel.textContent = message;
  if (action) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = action[0];
    button.onclick = () => { button.disabled = true; action[1](); };
    panel.append(" ", button);
  }
}

export function recognitionPaused() {
  banner("Recognition paused. Recording can continue. Choose Timed or Manual to continue scrolling.");
}

// The lease belongs only to the recognition engine. No capture, audio queue,
// provider call or mode change is started by an availability notification.
export class RecognitionLease {
  private ticket?: string;
  private timer?: number;
  private done = false;
  private onLost?: () => void;
  private lastUpdate = 0;
  private cancel?: () => void;
  constructor(private workspace: string) {}

  private async call(action: string): Promise<Offer> {
    const { data, error } = await supabase.schema("tongs").rpc("anvil_session", {
      p_workspace: this.workspace, p_action: action, p_ticket: this.ticket ?? null,
    });
    if (error || !data) throw Error("Recognition unavailable");
    return data as Offer;
  }

  async start(onLost: () => void) {
    this.onLost = onLost;
    const { data, error } = await supabase.schema("tongs").rpc("read_my_anvil_usage", {p_workspace:this.workspace});
    const usage = data as Usage | null;
    // The pre-472 server path still requires database-confirmed owner authority.
    if (error?.code === "PGRST202" && !this.done) return;
    if (error || !usage || this.done) throw Error("Recognition unavailable");
    if (usage.owner) return;
    if (usage.remaining_ms <= 0) throw Error("No recognition time remains");
    let offer = await this.call("join");
    if (this.done) {
      this.ticket = offer.ticket;
      if (this.ticket) await this.call("leave");
      return;
    }
    if (offer.state === "full") {
      await this.confirm("Recognition is busy.", "Wait for a slot", 60000);
      offer = await this.call("wait");
    }
    this.ticket = offer.ticket;
    if (this.done && this.ticket) await this.call("leave");
    if (!this.ticket || this.done) throw Error("No slot available");
    while (!this.done && offer.state === "waiting") {
      banner("Waiting for recognition. No minutes used.", ["Leave queue", () => this.stop()]);
      await new Promise(resolve => window.setTimeout(resolve, 2000));
      if (this.done) throw Error("Queue cancelled");
      offer = await this.call("poll");
    }
    if (offer.state === "offered") {
      await this.confirm("Recognition is available.", "Accept", Date.parse(offer.expires!) - Date.now());
      offer = await this.call("accept");
    }
    if (this.done || offer.state !== "active") throw Error("Slot expired");
    document.getElementById("forge-recognition-status")?.remove();
    window.dispatchEvent(new Event("tp:recognition-usage"));
    this.timer = window.setInterval(async () => {
      try {
        const result = await this.call("renew");
        if (result.state !== "active") throw Error();
      } catch { if (!this.done) onLost(); }
    }, 30000);
  }

  private confirm(text: string, label: string, ms: number) {
    return new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => reject(Error("Offer expired")), Math.max(0, ms));
      this.cancel = () => { window.clearTimeout(timeout); reject(Error("Cancelled")); };
      banner(text, [label, () => { window.clearTimeout(timeout); resolve(); }]);
    });
  }

  attach(form: FormData) {
    if (this.ticket) form.set("anvil_session_ticket", this.ticket);
  }

  async acknowledge(operation: string) {
    for (const delay of [0, 500, 2000]) {
      if (delay) await new Promise(resolve => window.setTimeout(resolve, delay));
      try {
        const {data,error} = await supabase.schema("tongs").rpc("ack_anvil_result", {p_operation: operation});
        if (!error && data === true) {
          if (Date.now() - this.lastUpdate > 15000) {
            this.lastUpdate = Date.now();
            window.dispatchEvent(new Event("tp:recognition-usage"));
          }
          return;
        }
      } catch { /* A lost response can be retried with the same receipt. */ }
    }
    if (!this.done) this.onLost?.();
  }

  stop() {
    if (this.done) return;
    this.done = true;
    this.cancel?.();
    window.clearInterval(this.timer);
    if (this.ticket) void this.call("leave").catch(() => undefined);
    document.getElementById("forge-recognition-status")?.remove();
  }
}

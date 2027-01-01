// Build tool only. Never import this module from a function or client.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const canon = "FORGE_SPARK_TO_ANVIL_LIFECYCLE_CANON.md";
const routes = "apps/nursery/src/routes/";
const recorder = "apps/anvil/src/recording/local-auto.ts";
const navigation = "apps/nursery/src/main.tsx";
const documents = new Set([
  canon,
  "FORGE_SYSTEM_ARCHITECTURE_MAP.md",
  "TONGS_PATH_CHARTER.md",
  "STATE_MACHINE_DIAGRAM.md",
  "HENRY_V1_MANIFEST.md",
  "HENRY_PERSONALITY_AND_COPY_RULES.md",
  "docs/billing/FORGE_FINANCIAL_ARCHITECTURE.md",
  "docs/database/DATABASE_ARCHITECTURE.md",
  "apps/nursery/public/privacy/index.html",
  "apps/nursery/public/terms/index.html",
]);

export function eligible(path) {
  if (documents.has(path)) return true;
  if (
    /(?:^|[./_-])(?:tests?|spec|fixtures?|mock|dev|demo|legacy|experiments?|archive|generated|dist|public|admin|internal|private|secrets?|credentials?|evidence|acquisition|security|pricing|env|ops|node_modules|playwright|scripts|tools|vendor|artifacts?|releases?|acceptance)(?:[./_-]|$)/i.test(
      path,
    ) ||
    /admin|credential|secret|operator|certification|owner.cost|paid.execution|server\/billing|accounting|ownerbilling|supplier|wholesale|\.d\.ts$|db\.types|\/henry\/|\.min\./i.test(
      path,
    )
  )
    return false;
  return (
    /^(?:apps\/(?:anvil|hammer|bar-stock|hearth|bellows|quench|nursery)|packages\/(?:shared|contracts|tongs|ui-mobile)|forge-ffmpeg)\/.+\.(?:[cm]?[tj]sx?|py|html)$/.test(
      path,
    ) ||
    /^(?:apps|packages)\/[\w-]+\/(?:docs\/)?(?:README|MANIFEST|scroll-mode-ssot|[A-Z_0-9]+(?:MANIFEST|AUTHORITY|CONTRACT|SPEC|DOCTRINE))\.md$/.test(
      path,
    ) ||
    /^[A-Z_0-9]+(?:MANIFEST|DOCTRINE|CONTRACT|CHARTER)\.md$/.test(path)
  );
}

// Customer-safe relationships. Multiple witnesses must agree. A changed or
// missing anchor withdraws the claim, and never falls back to older copy.
// Stable fact IDs bind response claims to individual witnessed contracts.
// Only the server uses these IDs. Neither search keywords nor labels confer authority.
const relationships = [
  [
    "identity",
    "identity founder invented programmer developer created built origin runs owns who",
    "Black Anvil Studios operates Podcaster’s Forge. No verified individual founder or programmer credit here.",
    ["apps/nursery/public/privacy/index.html", "Black Anvil Studios"],
    ["apps/nursery/public/terms/index.html", "Black Anvil Studios"],
  ],
  [
    "workflow",
    "architecture flow start draft finish workflow stages lifecycle production tools connect",
    "Start with an idea (a Spark) in Bar-Stock. Develop the episode script in Hearth, record in Anvil, edit in Hammer and prepare distribution in Quench. Anvil includes the teleprompter.",
    [routes + "Anvil.tsx", "teleprompter_pro.html"],
    [canon, "Bar-Stock Spark"],
    [navigation, 'path="/app/hammer"'],
    [navigation, 'path="quench"'],
  ],
  [
    "storage",
    "Tongs architecture persists storage linked workpiece episode memory handoff shared tools service",
    "Tongs keeps canonical workspaces, sparks, scripts, approvals and recordings. The workpiece connects the same episode across Hearth, Tongs and Anvil.",
    [canon, "cross-tool identity"],
    [canon, "canonical persisted source"],
  ],
  [
    "handoff",
    "Hearth Anvil draft record approve version ready script changes blocked",
    "Develop the script draft in Hearth. Readiness depends on the current approved script. Verify the episode and approval in Hearth, then open Recording from Script. Anvil checks the handoff.",
    [canon, "current canonical approved script"],
    [routes + "Anvil.tsx", "Checking recording handoff"],
  ],
  [
    "retake",
    "rerecord redo retake another take replace missing disappeared Anvil recording second",
    "Check the episode in Hearth and reopen Recording. Finish a take in Anvil and choose Keep for a take you want to retain. Resolve pending decisions before recording again.",
    [recorder, "Keep or discard this take"],
    [recorder, "recoverPendingTakeDecision"],
    [routes + "Anvil.tsx", "Start Recording"],
  ],
  [
    "folder",
    "interrupted crash failed missing lost recover folder save retry local recording Anvil disconnected",
    "Keep Anvil open. For a failed local folder copy, relink the recording folder in Hearth and retry local save before starting another take. A pending decision may reappear. A local copy alone cannot establish canonical completion.",
    [recorder, "relink the folder in Hearth"],
    [recorder, "no confirmed local copy"],
    [recorder, "retryLocalRecordingSave"],
  ],
  [
    "selection",
    "Hammer select recording switch edit previous different retained take history new changed missing reopen",
    "This version has Choose recording in Hammer. Review retained takes by capture time and duration. Current edit marks the selection. Check saved edits before choosing Edit Take. Refresh recordings if a take is missing.",
    ["apps/hammer/src/app/RetainedTakePicker.tsx", "Choose recording"],
    ["apps/hammer/src/app/RetainedTakePicker.tsx", "Current edit"],
    ["apps/hammer/src/app/RetainedTakePicker.tsx", "Edit Take"],
  ],
  [
    "preparation",
    "Hammer slow taking long time preparing waiting transcript render recovery saving failed conflict",
    "Hammer prepares media and transcript for editing. Preparation, saving edits and rendering final audio are separate. Keep the editor open during recovery and check the selected take and save indicator. No timing estimate.",
    ["apps/hammer/src/editor/HammerWorkspaceEditor.tsx", "offerHenryActivity"],
    ["apps/hammer/src/editor/useHammerWorkspaceShellReleasePrep.ts", "rendering"],
  ],
  [
    "sessions",
    "Tongs sessions permissions roles",
    "Tongs supports individual recording session deletion for workspace admins and owners with irreversible confirmation. A session is distinct from an episode and a ready script. Clarify which item is intended before any destructive step.",
    [routes + "TongsRecordingSessions.tsx", 'workspaceRoleAtLeast(workspaceRole, "admin")'],
    [routes + "TongsRecordingSessions.tsx", "Delete recording session"],
    [routes + "TongsRecordingSessions.tsx", "Delete ready script"],
  ],
  [
    "archive",
    "Tongs cleanup clear remove delete ten multiple bulk archive archived old episodes space reclaim restore",
    "Tongs, Library & storage: Archive Episode hides an episode from active work. Archive lets you restore or clear one archived episode. Clear Archived Episodes affects ALL archived episodes, never a selected ten. Review individually. Full deletion requires typed confirmation. Options can keep performance or reusable media.",
    [routes + "Tongs.tsx", "Library & storage"],
    [routes + "TongsStorage.tsx", "Archive Episode"],
    [routes + "TongsStorage.tsx", "Clear All Archived Episodes"],
    [routes + "TongsStorage.tsx", "Restore to active"],
    [routes + "TongsStorage.tsx", "keep reusable media"],
  ],
  [
    "approval",
    "Hearth approval readiness script revision changes edit thumbnails images visuals optional blocking",
    "Approving a production-valid script makes that exact revision ready for recording. No second readiness decision. Visuals are optional. A changed script needs new approval and retains prior approval history.",
    [canon, "no second manual readiness decision"],
    [canon, "never block recording readiness"],
    [canon, "prior approval remains history"],
  ],
  [
    "dashboard",
    "dashboard resume continue return import recording new idea episode production home start workspace new navigation",
    "This build opens a Production Dashboard for the active workspace. Look for Continue production to resume. Import recording leads to Hammer for an existing recording when permitted.",
    [routes + "ForgeHub.tsx", "Continue production"],
    [routes + "ForgeHub.tsx", "/app/hammer?action=import"],
    [routes + "ForgeHub.tsx", "Production Dashboard"],
  ],
  [
    "mirrors",
    "Settings mirror computer browser local device folder storage permissions save different workspace",
    "Device folders and local mirrors apply to the current user, workspace and browser. Review and save device settings before mirroring. Check the active workspace when changing devices.",
    [routes + "SettingsStorage.tsx", "Save before mirroring"],
    [routes + "SettingsLayout.tsx", "Device folders"],
  ],
  [
    "destinations",
    "Quench export download offline local audio video Transistor manual package publish Rumble",
    "In Quench use Destinations on a prepared release for local audio or video and the Transistor package. Rumble manual handoff leaves the upload to the creator.",
    [routes + "Quench.tsx", "Use Destinations in a prepared release"],
    [routes + "Quench.tsx", "Rumble manual handoff"],
  ],
  [
    "transcript",
    "Hammer transcript regeneration jobs local media unavailable imported recording",
    "Hammer transcript jobs and regeneration require canonical episode media. A local file alone is unsupported for these jobs.",
    ["apps/hammer/src/editor/HammerWorkspaceEditor.tsx", "Transcript jobs require a canonical"],
    ["apps/hammer/src/editor/HammerWorkspaceEditor.tsx", "Regeneration requires a canonical"],
  ],
  [
    "recovery",
    "Hammer save retry error lost edits reload conflict indicator recovery",
    "Hammer has a save indicator and recovery actions for retrying a save or reloading the latest version. Review the save error and preserve unsaved edits before considering a reload.",
    ["apps/hammer/src/editor/HammerWorkspaceEditor.tsx", "saveIndicatorDetail"],
    ["apps/hammer/src/editor/HammerWorkspaceEditor.tsx", '"retry_save" | "reload_latest"'],
  ],
  [
    "gaze",
    "Hammer gaze eye contact correction visual polish experimental preview",
    "Treat eye contact assistance in Hammer as experimental preview only, where shown. Do not assume it appears in a render.",
    ["apps/hammer/src/editor/HammerTypedVisualPolishSurface.tsx", "Experimental preview-only"],
    ["apps/hammer/src/editor/HammerTypedVisualPolishSurface.tsx", "visualEyeContactAssist"],
  ],
  [
    "stock",
    "Hearth licensed stock image photo visual provider unavailable disabled",
    "Hearth’s image map marks licensed stock image sourcing unavailable. Do not assume an image is licensed.",
    ["apps/hearth/src/components/visuals/ImageMapPanel.tsx", "does not yet have a licensed stock-image provider"],
  ],
  [
    "devices",
    "Anvil arm camera microphone mic access permission capture blocked input hardware",
    "Check the microphone and camera in Recording Settings as applicable. If the browser asks, allow access before arming again.",
    ["apps/anvil/src/features/recording-arm-control.ts", "Choose a microphone in Recording Settings"],
    ["apps/anvil/src/features/recording-arm-control.ts", "Choose a camera in Recording Settings"],
  ],
  [
    "cuts",
    "Hammer trim split cut clips editing undo redo history audio timeline selection",
    "For an audio cut in Hammer, use Mark In and Mark Out for the range. Review before Cut Selection. Clear Selection cancels the pending selection. Look for Undo or Redo in Source Desk history when enabled.",
    ["apps/hammer/src/editor/HammerWorkspaceShellTimelineDock.tsx", "Mark In"],
    ["apps/hammer/src/editor/HammerWorkspaceShellTimelineDock.tsx", "Cut Selection"],
    ["apps/hammer/src/editor/HammerWorkspaceShellSourceBay.tsx", "canUndo"],
  ],
  [
    "teams",
    "teammate invites invitations invite join team workspace permissions access owner roles",
    "For an invitation, sign in with the invited email and review the role before accepting. Organization team management is for owners and admins and does not change workspace permissions.",
    [routes + "SettingsOrgTeams.tsx", "Workspace permissions are unchanged"],
    [routes + "AppShell.tsx", "Sign in with the invited email address"],
  ],
  [
    "queue",
    "Quench YouTube upload queued pending published time waiting status delay",
    "Quench distinguishes a queued upload from a publication result. Check its status before attempting another submission. A queue alone cannot establish publication.",
    [routes + "Quench.tsx", "A queued upload still needs a publication result"],
  ],
  [
    "guest",
    "Bellows guest interview join camera microphone input guest picture invite",
    "Bellows guests should check picture and microphone level after granting device access.",
    [navigation, "BellowsJoin"],
    [routes + "BellowsJoin.tsx", "Check your picture and microphone level"],
  ],
  [
    "guestResult",
    "Bellows result recovery recording handoff verified Hammer",
    "Bellows keeps a local recovery copy until released. Look for Open Verified Result in Hammer for the verified result.",
    [routes + "BellowsStandalone.tsx", "Open Verified Result in Hammer"],
    [routes + "BellowsStandalone.tsx", "local recovery copy remains"],
  ],
  [
    "spark",
    "Bar-stock spark idea start episode launch promote send Hearth",
    "Bar-Stock offers Send to Hearth to develop an idea. Look for Launch Episode in Hearth for an episode.",
    ["apps/bar-stock/src/App.tsx", "Send to Hearth"],
    ["apps/bar-stock/src/App.tsx", "Launch Episode in Hearth"],
  ],
  [
    "interruption",
    "Anvil recording missing interrupted upload gone lost vanished disappeared prompt recovery support",
    "For interrupted upload, keep the Anvil recording tab open and use its recovery action. Resolve a pending take with Keep in the original session. If the prompt is gone contact support before another take. Confirm workspace and take.",
    [routes + "Help.tsx", "For an interrupted upload"],
    [routes + "Help.tsx", "If the prompt is gone"],
  ],
  // Version milestones f5d18cbd and c2612790. Present-tense claims still
  // require matching code in this build, including shallow Git checkouts.
  [
    "milestones",
    "history changed new version latest earlier improvements dashboard folders selection",
    "Recent Forge changes added retained recording selection in Hammer, followed by the Production Dashboard and workspace-specific device folder settings. These are build features, not evidence that another site has updated.",
    ["apps/hammer/src/app/RetainedTakePicker.tsx", "Choose recording"],
    [routes + "ForgeHub.tsx", "Production Dashboard"],
    [routes + "SettingsStorage.tsx", "Save before mirroring"],
  ],
  [
    "guidance",
    "Henry local help assistant question identity tasks guide conversation difference Hearth",
    "Henry explains Forge workflows and suggests steps. Chat sends explicit questions to AI when authorized. The local tool guide is separate. Use explicit Hearth tools for editorial generation. Henry cannot take action for you.",
    ["HENRY_V1_MANIFEST.md", "No autonomous task execution"],
  ],
  [
    "funding",
    "Henry Anvil subscription allowance credits cost usage speech recognition funded billing",
    "Henry AI and Anvil transcription are separately authorized Forge-funded services. They do not draw customer credits. Access and funding must be verified. Local Henry help works without AI.",
    [
      "docs/billing/FORGE_FINANCIAL_ARCHITECTURE.md",
      "Anvil transcription and Henry AI operations are Forge-funded",
    ],
  ],
  [
    "profile",
    "YouTube remove unlink disconnect channel connections profile name settings account new changed",
    "Settings has About Me for personal profile and Channel access for YouTube. Where platform owner channel management is available, review the channel and sharing before Remove from Forge. This is separate from signing into Forge.",
    [routes + "SettingsLayout.tsx", "Channel access"],
    [routes + "SettingsLayout.tsx", "About Me"],
    [routes + "Subscriptions.tsx", "Remove from Forge"],
  ],
  [
    "publishing",
    "Quench YouTube Rumble Transistor distribution manual export upload publish release destination package available",
    "After Hammer, review the release in Quench. Check YouTube channel access and workspace permission. Rumble and Transistor use manual handoff. Preparing a package does not publish it.",
    [routes + "Quench.tsx", "Check channel access"],
    [routes + "Quench.tsx", "RumbleManual"],
    [routes + "Quench.tsx", "Transistor"],
  ],
  [
    "analytics",
    "Ledger results analytics history billing usage spending review",
    "Ledger separates analytics from Billing & Usage. Use the usage view to check your own activity.",
    [routes + "Ledger.tsx", "Billing & Usage"],
    [routes + "Ledger.tsx", "Ledger · Analytics"],
  ],
  [
    "scrolling",
    "Anvil voice speed scrolling recognition stops unavailable alternatives manual timed ASR speech",
    "Anvil offers speech following, Timed scrolling and manual control. If recognition becomes unavailable, keep the recording and use Timed or Manual where offered.",
    ["apps/anvil/scroll-mode-ssot.md", "timed/WPM/ASR"],
    [navigation, 'path="anvil"'],
  ],
];

// Only closed product vocabulary can cross from an arbitrary blob. Avoid
// forwarding even a short arbitrary label, code snippet, path or comment.
const terms = (
  "workspace episode spark script approval draft revision recording session calendar transcript " +
  "pacing cadence cues research sources outline notes interview rehearsal preview device microphone camera " +
  "teleprompter scroll speed font contrast manual timed playback audio video marker captions subtitles " +
  "transition trim split cut undo redo waveform timeline zoom clip shorts chapter noise silence volume " +
  "branding logo colors thumbnail artwork template music visuals overlay title description metadata " +
  "folder storage quota usage subscription credits permissions role profile notifications " +
  "export download upload destination schedule release render recovery archive publish dashboard " +
  "youtube rumble transistor analytics"
).split(" ");
const labelWords = new Set([
  ...terms,
  ..."open add edit save load new next previous show hide view select choose import refresh retry close cancel copy link settings ready start stop pause reset search all my from to the for and a in of recording sessions recordings scripts episodes projects files options details workspace team name channel access library local connected package image text".split(
    " ",
  ),
]);
function area(path) {
  return (
    /(?:^|\/)(bar-stock|hammer|anvil|hearth|tongs|ledger|quench|bellows|settings|subscriptions)/i
      .exec(path)?.[1]
      .toLowerCase() ?? "forge"
  );
}

export function compile(commit, files) {
  const facts = [];
  const groups = new Map();
  const add = (key, text, origins, kind) => facts.push({ key, text, origins, kind });
  for (const [fact, key, text, ...anchors] of relationships) {
    const origins = anchors.map(([path, needle]) => {
      const file = files.get(path);
      const at = file?.body.indexOf(needle) ?? -1;
      if (at >= 0) return [path, file.sha, file.body.slice(0, at).split("\n").length];
    });
    if (origins.every(Boolean)) facts.push({ fact, key, text, origins, kind: "contract" });
  }
  for (const [path, { body, sha }] of files) {
    const tool = area(path);
    const doc = /\.(md|html)$/.test(path);
    const tokens = new Set(
      body
        .replace(/([a-z])([A-Z])/g, "$1 $2")
        .toLowerCase()
        .split(/[^a-z]+/),
    );
    const topics = terms.filter((t) => tokens.has(t) || tokens.has(t + "s"));
    // Aggregate co-occurrence rather than exposing which module implements it.
    for (const topic of topics) {
      const key = [tool, doc ? "reference" : "source", topic].join(" ");
      if (!groups.has(key)) groups.set(key, { scores: new Map(), origins: [] });
      const { scores, origins } = groups.get(key);
      origins.push([path, sha, 1]);
      for (const t of topics) if (t !== topic) scores.set(t, (scores.get(t) ?? 0) + 1);
    }
    if (path === routes + "SettingsLayout.tsx") {
      // Emit only recognized directory headings and destinations, paired by
      // their actual placement. Arbitrary new link text requires review.
      const sections = ["Personal", "Billing & Usage", "Connections", "Workspace"];
      const labels = [
        "About Me · Profile",
        "Security & sign-in",
        "Writing preferences",
        "Display, accessibility & recording help",
        "Plan, renewal & billing",
        "Forge Credits",
        "Storage capacity & usage",
        "Anvil recognition minutes",
        "Transaction history",
        "YouTube · Channel access",
        "Show identity & brand assets",
        "Device folders & local mirrors",
        "Writing & AI policy",
        "Manage workspaces",
      ];
      for (const section of body.replaceAll("&amp;", "&").split("<article>").slice(1)) {
        const heading = sections.find((h) => section.startsWith("<h2>" + h + "</h2>"));
        if (!heading) continue;
        for (const label of labels)
          if (section.split("</article>")[0].includes(">" + label + "<"))
            add(
              "settings " + heading + " " + label,
              "Settings groups " + label + " under " + heading + " when available.",
              [[path, sha, 1]],
              "directory",
            );
      }
    }
    if (path === navigation) {
      for (const [, route] of body.matchAll(
        /<Route\s+path="(?:\/app\/)?(anvil|bellows|hammer|hearth|ledger|quench|tongs|bar-stock|settings)(?:\/\*)?"/g,
      ))
        add(
          route + " location navigation find open",
          "Forge has a " + route + " destination. Access depends on context.",
          [[path, sha, 1]],
          "route",
        );
    }
    if (!doc && path.includes("/src/")) {
      for (const match of body.matchAll(
        /(?:aria-label="|<button\b[^<>]*>|<h[1-4]\b[^<>]*>)\s*([a-zA-Z ]{4,52})\s*["<]/g,
      )) {
        const words = match[1].trim().toLowerCase().split(/ +/);
        if (words.length < 2 || !words.every((w) => labelWords.has(w)) || !words.some((w) => terms.includes(w)))
          continue;
        const label = words.join(" ");
        add(
          tool + " " + label,
          tool + " interface label: " + label + ". Visibility depends on state.",
          [[path, sha, body.slice(0, match.index).split("\n").length]],
          "label",
        );
      }
    }
  }
  for (const [key, { scores, origins }] of groups) {
    const [tool, kind, topic] = key.split(" ");
    const adjacent = [...scores]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([term]) => term);
    if (adjacent.length)
      add(
        tool + " " + topic + " " + adjacent.join(" "),
        tool +
          " " +
          kind +
          " associates " +
          topic +
          " with " +
          adjacent.join(", ") +
          ". Topic clues only, not proof of support.",
        origins,
        "association",
      );
  }
  return { commit, files: files.size, facts };
}

export function buildKnowledge() {
  const git = (args, input) =>
    execFileSync("git", args, { cwd: root, input, maxBuffer: 96 * 1024 * 1024, windowsHide: true });
  const commit = git(["rev-parse", "HEAD"]).toString().trim();
  if (!/^[0-9a-f]{40}$/.test(commit) || (process.env.COMMIT_REF && process.env.COMMIT_REF !== commit))
    throw Error("Henry build revision mismatch");
  const paths = git(["ls-tree", "-r", "-z", commit])
    .toString()
    .split("\0")
    .flatMap((line) => {
      const [header, path] = line.split("\t");
      return /^100(644|755) blob /.test(header) && eligible(path) ? [[path, header.split(" ")[2]]] : [];
    });
  const blobs = git(["cat-file", "--batch"], paths.map(([, sha]) => sha + "\n").join(""));
  let offset = 0;
  const files = new Map();
  for (const [path, sha] of paths) {
    const end = blobs.indexOf(10, offset);
    const [id, type, size] = blobs.toString("ascii", offset, end).split(" ");
    if (id !== sha || type !== "blob" || !/^\d+$/.test(size)) throw Error("Invalid Henry source");
    offset = end + 1 + Number(size);
    files.set(path, { sha, body: blobs.toString("utf8", end + 1, offset) });
    offset++;
  }
  return compile(commit, files);
}

export function generateKnowledge() {
  const index = buildKnowledge();
  if (!index.facts.some((f) => f.kind === "contract") || !index.facts.some((f) => f.kind === "route"))
    throw Error("Incomplete Henry index");
  writeFileSync(
    new URL("../server/henry/knowledge.generated.mjs", import.meta.url),
    "export default " + JSON.stringify(index) + ";\n",
  );
}

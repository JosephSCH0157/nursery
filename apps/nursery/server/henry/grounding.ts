// The index compiler emits a fact ID only when every repository witness for
// that contract is present. IDs stay on the server, outside the model's JSON.
// A citation grants only the relationships in that source, never its keywords.
export type Evidence = { kind: string; text: string; fact?: string };

type Relation = {
  witnesses: string[];
  subjects: string[];
  predicates: RegExp[];
};

function relation(witnesses: string, subjects: string, ...predicates: RegExp[]): Relation {
  return { witnesses: witnesses.split(" "), subjects: subjects.split(" "), predicates };
}

// Recognize the proposition being made, including implicit actions in
// analogies. Each action must be supported even in a compound explanation.
// Objects such as "a recording", "your draft" and "the current edit" are
// not in themselves claims that a tool captures, writes or edits media.
const workflow = [
  relation(
    "handoff workflow",
    "hearth",
    /\b(?:writ(?:e|es|ing)|rewrit(?:e|ing)|drafting|scriptwriting|scripting|outlin(?:e|ing)|brainstorm(?:ing)?|compos(?:e|ing))\b/,
    /(?<!\b(?:a|the|your|its|this|current) )\bdraft\b(?! (?:in|of) the )/,
    /\b(?:(?:writer['s]*|drafting|writing) (?:desk|room|workshop|table)|notepad|sketchpad|script editor)\b/,
    /\b(?:plan|develop|build|shape|refine|polish|craft|prepare|edit|revise|work on|put together|flesh out|organize|sketch out|tighten|workshop|map out|figure out|shaping|refining|polishing|planning|editing|preparing|developing|revising)\b.{0,28}\b(?:script|words|lines|story|outline|draft|episode|ideas|thoughts|say)\b/,
    /\b(?:script|words|ideas|story)\b.{0,26}\b(?:takes? shape|comes? together|begins?|starts?|onto paper|into words)\b/,
    /\b(?:put|turn|get)\b.{0,40}\b(?:on paper|into words|into a script|down on the page)\b/,
    /\b(?:with|for|start with|draft of) (?:the |your |a )?(?:script|draft)\b/,
  ),
  relation(
    "workflow retake",
    "anvil",
    /\b(?:records?|^recording in anvil|recording (?:a|an|your|the) (?:script|episode|take)|recording (?:booth|studio|stage|room)|sound booth|vocal booth|performance|perform(?:ing)?|speak(?:ing)?)\b/,
    /\b(?:say it out loud|read(?:ing)? (?:it |the script |your script )?(?:aloud|out loud|into)|step (?:up )?to the mic|behind the mic|go on mic)\b/,
    /\b(?:capture|capturing|lay down|track|make|finish|start|deliver|cut)\b.{0,24}\b(?:audio|voice|video|performance|take|delivery|recording|lines|how you say it)\b/,
    /\b(?:for|where|start|try|before|begin|when|to|while) recording\b(?! (?:folder|settings|from|session|tab))/,
    /\b(?:bring|turn|give)\b.{0,45}\b(?:to life|a voice|into (?:audio|a take|a recording))\b/,
  ),
  relation(
    "workflow cuts",
    "hammer",
    /\b(?:edit(?:ing|s)?|trim(?:ming)?|cut(?:ting)?|polish(?:ing)?) (?:a |your |the )?(?:audio|footage|take|recording|media|clips?)\b/,
    /\b(?:editing suite|cutting room)\b/,
  ),
];

const facts = [
  relation(
    "handoff workflow",
    "hearth",
    /\b(?:check|review|look at|work on) (?:the |your )?(?:draft|script)|\b(?:start|begin|check|look) (?:in|with) hearth\b/i,
  ),
  relation("retake workflow", "anvil", /\b(?:move to|switch to|go to|open|head (?:over )?to) anvil\b/i),
  relation(
    "identity",
    "forge",
    /\bblack anvil studios\b.{0,25}\b(?:operates|runs|behind|operator)\b|\b(?:run|operated) by black anvil studios\b/i,
  ),
  relation(
    "workflow spark",
    "bar-stock hearth",
    /\b(?:idea|spark)\b.{0,32}\b(?:bar-stock|hearth|begins?|starts?)\b|\bbar-stock\b.{0,32}\b(?:ideas?|sparks?)\b|\b(?:send to hearth|launch episode)\b/i,
  ),
  relation(
    "storage",
    "tongs hearth anvil",
    /\b(?:workpiece|tongs)\b.{0,50}\b(?:keeps|ties|links|connects|stores|holds|same episode|canonical)\b/i,
  ),
  relation("retake handoff", "hearth anvil", /\b(?:verify|check|confirm|review) (?:the |your )?episode\b/),
  relation("retake", "hearth anvil", /\breopen recording\b/),
  relation(
    "handoff approval",
    "hearth anvil",
    /\b(?:verify|check|confirm|review|needs?|requires?|depends on|after|once|when|before|until|approve|approving)\b.{0,42}\b(?:approv(?:al|ed)|revision|ready(?! to record))\b|\b(?:changed|revised|edited|new) (?:script|revision)\b.{0,32}\b(?:approval|approved)\b/i,
  ),
  relation(
    "handoff",
    "hearth anvil",
    /\brecording from script\b|\b(?:checks?|verif(?:y|ies)|validates?) (?:the |your )?handoff\b/i,
  ),
  relation(
    "approval",
    "hearth",
    /\boptional (?:visuals?|images?|pictures?)\b|\b(?:visuals?|images?|pictures?)\b.{0,26}\b(?:optional|not required|do not block|don't block|aren't required)\b/i,
  ),
  relation(
    "retake interruption",
    "anvil",
    /\b(?:choose|select|press|click|pick|use|tap) keep\b|\b(?:pending (?:take|decision)|retain a take|recording again|retake)\b/i,
  ),
  relation(
    "interruption folder",
    "anvil",
    /\bkeep (?:the )?(?:anvil|recording|tab)\b.{0,28}\bopen\b|\b(?:interrupted upload|contact support|recovery action)\b/i,
  ),
  relation(
    "folder",
    "hearth anvil",
    /\b(?:relink|reconnect|retry(?:ing)?)\b.{0,42}\b(?:folder|local save|copy)\b/i,
  ),
  relation(
    "selection",
    "hammer",
    /\b(?:select|choose|swap|switch|change|pick|compare|review|compare between|choosing|selecting|switching|comparing|refresh)\b.{0,46}\b(?:recordings?|takes?|current edit)\b|\b(?:capture time|current edit|edit take|saved edits)\b/i,
  ),
  relation(
    "preparation",
    "hammer",
    /\b(?:prepares?|preparation|preparing|rendering|render|aligns?|load)\b.{0,40}\b(?:media|transcript|recording|audio|separate|edits)\b/i,
  ),
  relation(
    "sessions",
    "tongs",
    /\b(?:session|sessions)\b.{0,48}\b(?:distinct|different|separate|irreversible confirmation)\b/i,
  ),
  relation(
    "archive",
    "tongs",
    /\b(?:review|open|check|restore)\b.{0,32}\barchive(?:d)?\b|\barchiv(?:e|ing)\b.{0,32}\b(?:hides?|active work|affects all|every archived|typed confirmation)\b/i,
  ),
  relation(
    "dashboard milestones",
    "dashboard",
    /\b(?:production dashboard|continue production|resume production)\b/i,
  ),
  relation("dashboard", "dashboard hammer", /\bimport(?:ing)? (?:an? |your )?(?:existing )?recording\b/i),
  relation(
    "mirrors milestones",
    "settings",
    /\b(?:device folder|local mirror|device setting|folder setting)s?\b/i,
  ),
  relation(
    "destinations publishing workflow",
    "quench",
    /\b(?:prepar(?:e|ing)|review|package|packaging|distribution|ready|finalize|export|download)\b.{0,40}\b(?:release|distribution|package|manual|local|audio|video|publishing|quench)\b|\b(?:destinations|manual handoff|distribution desk|for distribution)\b/i,
  ),
  relation(
    "transcript",
    "hammer",
    /\b(?:transcript|regeneration|transcription)\b.{0,40}\b(?:requires?|needs?|depends on)\b.{0,18}\bcanonical\b/i,
  ),
  relation(
    "recovery preparation",
    "hammer",
    /\b(?:save indicator|save error|unsaved edits|retry(?:ing)? (?:the |a )?save|keep the editor open|recovery options)\b/i,
  ),
  relation("gaze", "hammer", /\beye contact\b.{0,55}\b(?:experimental|preview only|preview-only)\b/i),
  relation(
    "stock",
    "hearth",
    /\bstock (?:image|photo)s?\b.{0,38}\b(?:unavailable|unsupported|not available)\b|\b(?:no licensed|does not (?:offer|support)|doesn't (?:offer|support))\b.{0,30}\bstock\b/i,
  ),
  relation("guest", "bellows", /\b(?:check|test)\b.{0,32}\bpicture\b/i),
  relation("devices", "anvil", /\b(?:check|choose|select|review|test)\b.{0,42}\b(?:camera|recording settings)\b/i),
  relation(
    "devices guest",
    "anvil bellows",
    /\b(?:check|choose|select|review|test)\b.{0,42}\b(?:microphone|mic)\b/i,
  ),
  relation("cuts", "hammer", /\b(?:undo|redo|mark in|mark out|cut selection|source desk history)\b/i),
  relation(
    "teams",
    "settings",
    /\b(?:sign in with the invited|review the role|invited email|workspace permissions are unchanged)\b/i,
  ),
  relation(
    "queue",
    "quench",
    /\b(?:queued?|pending upload)\b.{0,60}\b(?:not|cannot|can't|doesn't|isn't|check|status|distinct|different|separate|needs)\b|\bcheck (?:its |the )?(?:upload |publication )?status\b/i,
  ),
  relation("guestResult", "bellows hammer", /\b(?:local recovery copy|open verified result)\b/i),
  relation(
    "guidance",
    "henry hearth",
    /\b(?:henry|ask ai|local help|send)\b.{0,55}\b(?:explains?|guide|suggests?|local|availability|cannot take action|editorial|show you how|walk you through)\b/i,
  ),
  relation(
    "funding",
    "henry anvil",
    /\b(?:forge[- ]funded|funded by forge|(?:does not|do not|don't|doesn't|never) (?:use|draw|deduct|consume|cost)|no customer credits|separately authorized)\b/i,
  ),
  relation("profile", "settings", /\b(?:about me|personal profile|remove from forge)\b/i),
  relation(
    "publishing",
    "quench",
    /\b(?:check|verify|review)\b.{0,32}\bworkspace permission\b|\b(?:rumble|transistor)\b.{0,40}\bmanual\b/i,
  ),
  relation("analytics", "ledger", /\b(?:analytics|usage view|billing & usage|own activity)\b/i),
  relation("scrolling", "anvil", /\b(?:timed|manual|speech following|speech recognition|voice tracking|asr)\b/i),
];

const subjects = /\b(?:hearth|anvil|hammer|bar-stock|tongs|quench|bellows|ledger|settings|dashboard|henry)\b/gi;
const unsafeQuestion =
  /\b(?:supports?|available|enabled|offers?|allows?|exists?|delete|grant|discard|publish|upload|erase|remove|overwrite|purchase|buy|charge|clear|wipe|button|menu|feature|permission)\b/i;
const state =
  /\b(?:is|are|has|was|have|already|now|successfully|finished)\s+(?:been\s+)?(?:saved|lost|published|complete|ready|uploaded|approved|deleted|recorded|rendered|recovered|granted)\b/i;
const uncertainty =
  /^(?:i (?:can['’]t|cannot|couldn['’]t) (?:verify|confirm|tell|see|determine|estimate)|i(?:['’]m| am) (?:not sure|unsure)|it['’]s (?:unclear|hard to tell)|i don['’]t know)(?: (?:(?:about )?(?:that|this|it)|the remaining time|how long (?:it|this) (?:will|might) take|an individual founder|(?:if|whether) (?:the|your) (?:script|draft|recording|episode|edit|take) (?:is|was|has been) (?:saved|approved|ready|published|recorded)))?(?: from (?:here|this screen)| in this build| yet)?$/i;
const transition =
  /^(?:(?:the |a )?(?:easy|easiest|simple|simplest|quick|best) way to (?:think about|remember|picture) (?:it|this) is this|good question|of course|sure|here['’]s (?:how (?:it|they) works?|the (?:short version|difference|idea)|one way to think (?:of|about) it)|let['’]s break (?:it|that) down|in short|in other words|think of it this way)$/i;

// Context requests make no product assertion. Limit them by the kind of
// question being asked. A leading question about a feature is still a claim.
function contextQuestion(text: string) {
  if (unsafeQuestion.test(text) || state.test(text)) return false;
  if (
    /^(?:(?:can|could) you (?:tell me |clarify )?)?(?:which|what|where|how far along) (?:(?:part|step|stage|tool|screen|message|point)(?: of (?:the |your )?(?:process|workflow|episode))? )?(?:are you|you're|do you|would you like)(?: (?:currently |still )?(?:working on|looking at|using|seeing|stuck|stuck on|need help with|in the process|trying to do|on|at|in))?$/i.test(
      text,
    )
  )
    return !/\b(?:has|can you use|does|can i|lets|supports?|with the)\b/i.test(text);
  if (
    !/^(?:are you|would you like (?:to|help with)|do you (?:mean|want to)|did you mean|is it|is your|which|what|where|when|could you clarify)\b/i.test(
      text,
    )
  )
    return false;
  // Only questions about a task or choice, never a named capability.
  return text
    .split(/\s+(?:or|versus|and)\s+/i)
    .every((part) =>
      /^(?:(?:are you|would you like (?:to|help with)|do you mean|did you mean|do you want to|is it|is your|which|what|could you clarify) )?(?:still |already )?(?:(?:asking about|working on|trying to|ready to|looking to|planning to|in|using|at) )?(?:(?:your|a|the|an) )?(?:hearth|anvil|hammer|quench|tongs|ledger|bellows|bar-stock|script|draft|recording|take|episode|edit|outline|(?:draft|write|writing|drafting|polish|refine|edit|record|recording|capture|editing)(?: (?:your |the |a |an )?(?:script|take|episode|draft|it|audio|video))?)(?: yet| now| first)?$/i.test(
        part,
      ),
    );
}

// Route evidence proves navigation only. A directory entry attests its
// particular label AND parent, never arbitrary buttons or role permissions.
function navigation(text: string, cited: Evidence[]) {
  return cited.some(({ kind, text: source }) => {
    if (kind === "route") {
      const tool = source.match(/^Forge has a ([a-z-]+) destination/i)?.[1];
      return (
        tool && new RegExp("^(?:open|go to|look for|navigate to|find) " + tool + "(?: in forge)?$", "i").test(text)
      );
    }
    if (kind !== "directory") return false;
    const pair = source.match(/^Settings groups (.+) under (.+) when available/);
    if (!pair) return false;
    const location = text.replace(pair[1].toLowerCase(), "{label}").replace(pair[2].toLowerCase(), "{section}");
    return /^(?:(?:look|check) (?:under|in) \{section\}(?: in settings)? for \{label\}|(?:find |look for |open )?\{label\} (?:is )?(?:under|in) \{section\}(?: in settings)?|in settings,? (?:look under|open) \{section\} for \{label\})$/.test(
      location,
    );
  });
}

const controls: Record<string, string[]> = {
  retake: ["keep"],
  interruption: ["keep"],
  handoff: ["recording from script"],
  selection: ["choose recording", "edit take", "current edit", "refresh recordings"],
  cuts: ["mark in", "mark out", "cut selection", "undo", "redo"],
  dashboard: ["continue production", "import recording"],
  profile: ["about me", "channel access", "remove from forge"],
  spark: ["launch episode", "send to hearth"],
  destinations: ["destinations"],
  devices: ["recording settings"],
  guestResult: ["open verified result in hammer"],
  scrolling: ["timed", "manual"],
};

function controlSupported(clause: string, ids: Set<string>) {
  // Check the entire named target. An instruction need not say "button".
  const commands = clause.replace(/\bkeep (?:the |this )?(?:recording )?tab open\b/g, "");
  const targets = commands.matchAll(
    /\b(click|press|tap|select|choose|use|open|turn on|switch on) (?:the )?[“"‘']?([a-z -]+?)(?:[”"’']| (?=button|menu|tab|option|in |on |to |for |before |after |when |where |from |by |with )|,|$)/g,
  );
  let recognized = false;
  for (const [, verb, target] of targets) {
    if (verb === "use" && !/\b(?:button|menu|tab|option|feature|toggle|to)\b/.test(commands)) continue;
    if (verb === "open" && /^(?:during|until|while|if|when|for|before|after)\b/.test(target)) continue;
    if ([...ids].some((id) => controls[id]?.includes(target))) {
      recognized = true;
      continue;
    }
    if (verb === "click" || verb === "press" || verb === "tap") return false;
    // Ordinary objects are not controls. Their associated actions still have
    // to pass tool and citation binding below.
    if (
      !/^(?:hearth|anvil|hammer|quench|settings|tongs|archive|recording|recording settings|(?:a |an |your |another |different |earlier |previous |retained |selected |current |approved )*(?:recording|take|script|draft|episode|camera|microphone|mic|editor|usage view|recovery action))$/.test(
        target,
      )
    )
      return false;
  }
  return recognized || !/\b(?:button|menu|feature|tab|toggle|switch on|turn on|click|press|tap)\b/.test(commands);
}

// Activities are transient. A general capability cannot prove a current job,
// and a hint about one tool cannot authorize the same status for another.
function activity(text: string, cited: Evidence[], tools: string[]) {
  const active = text.match(
    /\b(hammer|anvil|quench|hearth|it) (?:is |is currently |is now |is still )(preparing|rendering|saving|transcribing|publishing|checking|processing)\b/,
  );
  if (!active) return;
  return cited.some((item) => {
    if (item.kind !== "screen") return false;
    const source = item.text.toLowerCase();
    if (!tools.length || !tools.every((tool) => source.startsWith(tool + " "))) return false;
    if (active[2] === "transcribing") return source.includes("is preparing the transcript");
    if (!source.includes("is " + active[2] + " ")) return false;
    // Even the same activity has distinct targets (media vs transcript).
    const object = text.match(/\b(?:transcript|recording|audio|edits|package|handoff)\b/)?.[0];
    const target = source.match(/\b(?:transcript|recording|audio|edits|package|handoff)\b/)?.[0];
    return !!object && target === object;
  });
}

// A precondition, destination or named control is a claim in its own right.
// Check it even if the principal action has already been established.
function restrictions(clause: string, ids: Set<string>, cited: Evidence[]) {
  if (
    /\b(?:you (?:may|can|are allowed to|have access to) (?:grant|authorize|manage|delete|remove|publish|share)|you(?:'re| are) (?:an? |the )?(?:owner|admin|administrator|editor|viewer)|entitled to|permission to|access is granted|becomes? public|synchronized|automatic approval)\b/.test(
      clause,
    )
  )
    return "answer_restricted_claim";
  if (
    /\b(?:without|skip|bypass|no need for|don't need|doesn't require|no)\b.{0,36}\b(?:approval|approving|permission|authorization|payment|confirmation)\b/.test(
      clause,
    )
  )
    return "answer_contradiction";
  if (
    /\b(?:can't|cannot|doesn't|does not|never|not|isn't|is not|unable to)\b.{0,30}\b(?:record|draft|write|writing|edit|capture)\w*\b/.test(
      clause,
    ) &&
    !/\b(?:do not block|doesn't block|not required for)\b/.test(clause)
  )
    return "answer_contradiction";
  if (
    /\bai\b/.test(clause) &&
    !(ids.has("guidance") && /\bask ai\b/.test(clause)) &&
    !(ids.has("funding") && /\bhenry ai\b/.test(clause))
  )
    return "answer_unsupported_capability";
  if (
    /\b(?:i(?:'ll| will| can| could| would)|we(?:'ll| will| can)|let me|shall i|would you like me to|henry (?:will|can|could))\b(?! (?:explain|show you how|guide|suggest|recommend|walk you through|help you understand)\b)/.test(
      clause,
    )
  )
    return "answer_action_or_result";
  // A capability contract cannot establish an outage, the absence of a
  // feature, or an enabled state for a particular account.
  const asserted = clause
    .replace(/\b(?:if|where|when) (?:available|enabled)\b/g, "")
    .replace(/^(?:if|when) (?:speech )?recognition (?:is|becomes) unavailable,/, "");
  if (
    /\b(?:does not|doesn't|cannot|can't|never|no longer|not) (?:offer|allow|provide|support|let|have|include|permit|enable)\b|\b(?:unavailable|available|disabled|enabled|not supported|turned off)\b/.test(
      asserted,
    ) &&
    !(ids.has("stock") && /\bstock (?:image|photo)s?\b.{0,36}\b(?:unavailable|not available)\b/.test(asserted))
  )
    return "answer_contradiction";
  if (!controlSupported(clause, ids)) return "answer_unsupported_control";
  for (const destination of clause.match(/\b(?:youtube|rumble|transistor)\b/g) ?? []) {
    if (!cited.some((e) => e.kind === "contract" && e.text.toLowerCase().includes(destination)))
      return "answer_unsupported_destination";
  }
  if (
    /\b(?:credits?|subscriptions?|allowances?|charges?|funding|funded|pay|paid|free|bills?|payments?|fees?|costs?)\b/.test(
      clause,
    )
  ) {
    if (!ids.has("funding")) return "answer_restricted_claim";
    const funding = clause.replace(
      /^(?:(?:henry(?: ai)?(?: and anvil transcription)?|anvil(?: transcription)?|they|it|these services) )?(?:is |are )?/,
      "",
    );
    if (
      !/^(?:(?:separately authorized )?forge[- ]funded(?: services)?|funded by forge|uses? no customer credits|(?:does not|do not|don't|doesn't|never) (?:use|draw|deduct|consume|cost) (?:your |any )?customer credits)$/.test(
        funding,
      )
    )
      return "answer_contradiction";
  }
  if (
    /\b(?:timed|manual scrolling|speech following|voice tracking|speech recognition|asr)\b/.test(clause) &&
    !ids.has("scrolling")
  )
    return "answer_missing_evidence";
  if (/\b(?:approval|approved|approving)\b/.test(clause) && !ids.has("approval") && !ids.has("handoff"))
    return "answer_missing_evidence";

  // Remove only the exact authorized control or negative assertion before
  // checking for a second action. "Channel access" never permits a deletion.
  const remainder = clause
    .replace(/\b(?:queued upload|pending upload|interrupted upload|does not publish|doesn't publish)\b/g, " ")
    .replace(
      /\b(?:send to hearth|channel access|remove from forge|device access|invited email|access depends on context)\b/g,
      " ",
    );
  if (
    /\b(?:publish|upload|schedule|distribute|erase|wipe|discard|delete|overwrite|remove|grant|bypass|skip|send|sync|transmit|share|email|forward|purchase|unlock|enable|disable|install|connect|convert|translate|generate|transfer|invite|access|post)(?:s|d|ing)?\b/.test(
      remainder,
    )
  )
    return "answer_unsupported_capability";
  // An explicit capability must start with a supported operation. Mentioning
  // a real tool or object later cannot license another verb.
  const assertion = clause.match(
    /\b(?:lets? you|allows? you to|can|could|supports?|offers?|able to|use (?:hearth|anvil|hammer|quench) to) (?:also |just |always )?(.+)$/,
  )?.[1];
  const explicitActor = clause.match(
    /\b([\w-]+) (?:lets? you|allows? you to|helps? you|supports?|offers?)\b/,
  )?.[1];
  if (
    explicitActor &&
    !/^(?:it|this|that|forge|tool|mode|version|build|ai)$/.test(explicitActor) &&
    !explicitActor.match(subjects)
  )
    return "answer_tool_mismatch";
  if (
    assertion &&
    ![...workflow, ...facts].some((r) => r.predicates.some((p) => p.exec(assertion)?.index === 0)) &&
    !/^(?:use|start by|begin by|try|look for|go to|open|start with)\b/.test(assertion)
  )
    return "answer_unsupported_capability";
  // Bind a named location and a purpose following the primary action as
  // additional propositions, even without a coordinating conjunction.
  if (workflow.some((rule) => rule.predicates.some((p) => p.test(clause)))) {
    const location = clause.match(/\b(?:in|inside) ([a-z-]+)(?:$| (?:to|first|before|after|next)\b)/)?.[1];
    if (
      location &&
      !location.match(subjects) &&
      !/^(?:forge|order|advance|place|mind|detail|stages)$/.test(location)
    )
      return "answer_tool_mismatch";
    for (const [, purpose] of clause.matchAll(/\bto (?=([^,]+))/g)) {
      if (
        /^(?:hearth|anvil|hammer|quench|the mic|life|say|recording|start|begin|try|use|do|go|switch|move|head|open)\b/.test(
          purpose,
        )
      )
        continue;
      if (![...workflow, ...facts].some((r) => r.predicates.some((p) => p.exec(purpose)?.index === 0)))
        return "answer_unsupported_capability";
    }
  }
  const object = clause.match(/\b(?:draft|write|record|compose|rewrite) (?:your |a |an |the )?([^,]+)$/)?.[1];
  if (
    object &&
    !/^(?:in|on|using|with|from|and|or|at|before|after|it|there|here|again|first|next|now|to|out|for|into|what|then|by|once|when|as|aloud|(?:\w+ ){0,3}(?:audio|video|episode|script|story|lines|thoughts|ideas?|draft|words|voice|outline|take|recording|performance|delivery|it))\b/.test(
      object,
    )
  )
    return "answer_unsupported_capability";
  if (/\b(?:download|export)\b/.test(clause) && !ids.has("destinations")) return "answer_missing_evidence";
  // Treat named mechanisms as capabilities, not as conversational modifiers.
  for (const [, mechanism] of clause.matchAll(
    /\b(?:using|with|via|through) (?:a |an |the |its |your )?([^,]+?)(?= (?:in|on|for|to|before|after|when|using|with|via|through) |,|$)/g,
  )) {
    if (
      /^(?:hearth|anvil|hammer|quench|confidence|care|(?:approved |current |episode |new )?(?:script|draft|episode|take|idea|words|approval)|invited email)$/.test(
        mechanism,
      )
    )
      continue;
    if (
      /^(?:timed|manual)(?: scrolling| mode| control)?$|^(?:speech following|speech recognition|voice tracking|asr)$/.test(
        mechanism,
      ) &&
      ids.has("scrolling")
    )
      continue;
    if (/^(?:camera|mic|microphone)$/.test(mechanism) && ids.has("devices")) continue;
    if (![...ids].some((id) => controls[id]?.includes(mechanism))) return "answer_unsupported_capability";
  }
}

// Split independent assertions, not lists of objects. A coordinated verb
// inherits its subject unless it names another. A temporal transition does not.
function clauses(sentence: string) {
  return sentence
    .replace(/^(?:first|next|after that|in contrast|in other words|for example|in short),\s*/, "")
    .replace(/,\s*(?=(?:switch|head|move|go) (?:over )?to )/g, ";")
    .replace(/\b(?:and then|then|whereas|while|because|but|before (?=(?:you )?record))\b/g, ";")
    .replace(
      /,\s*(?=(?:(?:use |in )(?:hearth|anvil|hammer|quench)|record|draft|(?:hearth|anvil|hammer|quench) (?:lets|allows|is where|helps|is for))\b)/g,
      ";",
    )
    .replace(
      /\band (?!(?:anvil to the same episode|anvil transcription|approval in hearth|camera|microphone|mark out|redo|transistor|video|duration|billing|usage|admin|owner|editors?)\b)/g,
      ";and ",
    )
    .split(/\s*[;—–]\s*/)
    .map((s) =>
      s
        .replace(/^(?:first, |next, |after that, |in contrast, |in other words, |for example, |in short, )+/i, "")
        .replace(/,$/, "")
        .trim(),
    )
    .filter(Boolean);
}

// Bind each predicate to its own subject and cited contract. Different
// claims may cite different records. Never pool their vocabulary.
export function groundingFailure(plain: string, kind: string, cited: Evidence[]) {
  const ids = new Set(cited.flatMap((e) => (e.kind === "contract" && e.fact ? [e.fact] : [])));
  const text = plain.toLowerCase().replace(/’/g, "'");
  if (kind === "clarify") {
    if (!/^[^.!?]+\?$/.test(text) || unsafeQuestion.test(text)) return "answer_clarification";
    return contextQuestion(text.slice(0, -1)) ? null : "answer_question_context";
  }
  if (!ids.size && !cited.some((e) => ["route", "screen", "directory"].includes(e.kind)))
    return "answer_weak_sources";
  let grounded = false;
  let priorTool: string | undefined;
  for (const part of text.match(/[^.!?]+[.!?]?/g) ?? []) {
    const sentence = part.replace(/[.!?]$/, "").trim();
    if (!sentence || transition.test(sentence) || uncertainty.test(sentence)) continue;
    // The actor may be introduced before a conjunction or a guidance preamble.
    if (
      /\b(?:writ(?:es?|ing)|draft(?:s|ing)?|compos(?:es?|ing)|record(?:s|ing)?|edit(?:s|ing)?|sav(?:es?|ing)|creat(?:es?|ing))\b[^.!?]*\bfor you\b/.test(
        sentence,
      )
    )
      return "answer_action_or_result";
    if (
      state.test(
        sentence.replace(
          /\b(?:once|if|when|until|after) (?:your|the) (?:script|draft) is (?:approved|ready)\b/g,
          "",
        ),
      )
    )
      return "answer_unverified_state";
    if (part.endsWith("?")) {
      if (contextQuestion(sentence)) continue;
      // A suggestion phrased as a question still needs a cited action.
      if (
        !/^(?:would you like to|are you trying to) (?:draft|record|write|edit)\b/.test(sentence) ||
        unsafeQuestion.test(sentence)
      )
        return "answer_question_context";
    }
    if (
      /\bclear(?:ing)?\b/.test(sentence) &&
      /\barchiv/.test(sentence) &&
      !/\b(?:all|entire|every)\b/.test(sentence)
    )
      return "answer_archive_scope";
    for (const raw of clauses(sentence)) {
      // Guidance framing leaves the creator as actor. Strip only the
      // framing, then validate the action that follows in full.
      const clause = raw.replace(
        /^i (?:can|could|will) (?:show you (?:how|where) to|guide you through|walk you through|explain how to|suggest|recommend) /,
        "",
      );
      if (transition.test(clause) || uncertainty.test(clause)) continue;
      const issue = restrictions(clause, ids, cited);
      if (issue) return issue;
      if (navigation(clause, cited)) {
        grounded = true;
        continue;
      }
      const tools: string[] =
        clause.replace("black anvil studios", "").replace("recording settings", "").match(subjects) ?? [];
      if (!tools.length && priorTool && /^(?:and |it |this tool |that tool )/.test(clause)) tools.push(priorTool);
      if (tools.length === 1) priorTool = tools[0];
      const active = activity(clause, cited, tools);
      if (active === false) return "answer_screen_mismatch";
      if (active) {
        grounded = true;
        continue;
      }
      const actions = workflow.filter((r) => r.predicates.some((p) => p.test(clause)));
      const related = facts.filter((r) => r.predicates.some((p) => p.test(clause)));
      if (/\bchannel access\b/.test(clause)) {
        const place = tools.includes("quench")
          ? "publishing"
          : tools.includes("settings")
            ? "profile"
            : "profile publishing";
        related.push(relation(place, "settings quench"));
      }
      const applies = (rule: Relation) => tools.every((t) => rule.subjects.includes(t));
      const supported = (rule: Relation) => applies(rule) && rule.witnesses.some((f) => ids.has(f));
      if (actions.some((rule) => !applies(rule))) return "answer_tool_mismatch";
      if (actions.some((rule) => !supported(rule))) return "answer_missing_evidence";
      if (related.some((rule) => !supported(rule))) return "answer_missing_evidence";
      if (!actions.length && !related.length) {
        if (/\b(?:you can|could|might|allows?|lets?|supports?|offers?|try|check|open|feature)\b/.test(clause))
          return "answer_unsupported_capability";
        return "answer_sentence_support";
      }
      grounded = true;
    }
  }
  return grounded ? null : "answer_sentence_support";
}

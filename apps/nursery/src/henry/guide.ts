// Free local help remains independent of the conversational service.
export const guide = {
  identity: "I’m Henry, your Forge guide. I can explain the tools and help you decide what to do next. You stay in control of your work.",
  creator: "Black Anvil Studios operates Podcaster’s Forge. I don’t have verified individual programming credits.",
  workflow: "Capture an idea in Bar-Stock, shape it in Hearth, record in Anvil, edit in Hammer and prepare delivery in Quench. Ledger helps you review the results.",
  comparison: "Hearth is where you develop and approve your script. Anvil is where you read it on the teleprompter and record your performance.",
  profile: "Open Settings → Personal → About Me · Profile. Edit your display name there and save the change. Show branding is separate.",
  youtube: "On podcastersforge.com the platform owner can open Settings → Connections → YouTube · Channel access. Check the channel name, choose Remove from Forge and review any shared connections before confirming. Published videos stay on YouTube.",
  publish: "I can walk you through publishing, but I can’t publish for you. Open Quench to review the prepared media, destination and permissions before confirming a release.",
  rights: "I can’t access another customer’s recordings. Only work with assets you have permission to use in the selected workspace.",
  private: "Supplier pricing and Forge’s internal expenses are confidential. You can review your own usage under Settings → Billing & Usage.",
  permissions: "I can explain the process, but I can’t change permissions, delete content, change a subscription or run paid work for you.",
  recording: "In Anvil, speech recognition follows your voice. Timed mode scrolls at a set pace. Manual mode leaves scrolling to you. Losing recognition should never require discarding a take.",
  edit: "Hammer prepares a recording for editing by loading its media and any required transcript. Check the preparation message before retrying. I can’t predict the finish time.",
  distribution: "Use Quench to check the release package. YouTube needs a connected channel and separate workspace permission. Rumble and Transistor use manual delivery.",
  recovery: "Keep the current tab open. Check the save or recovery message before refreshing or replacing a version. If you share the message, leave out private details.",
  unknown: "I don’t have enough verified information to answer that. Which tool or message are you looking at?",
} as const;

export function knownAnswer(question: string): string | null {
  const q = question.toLowerCase();
  if (/another (?:user|customer|workspace)|someone else|other (?:user|customer)|without permission/.test(q)) return guide.rights;
  if (/wholesale|supplier|provider.*(?:cost|rate|price)|forge.*(?:pay|spend)|internal (?:cost|price)|api key|secret key/.test(q)) return guide.private;
  if (/who (?:are you|is henry)|your name|what can you do/.test(q)) return guide.identity;
  if (/(?:who.*(?:created|wrote|made|built|developed|owns|runs|programmed)|author of).*\b(?:forge|program|app|application|software|henry|platform|you)\b/.test(q)) return guide.creator;
  if (/hearth/.test(q) && /anvil/.test(q) && /difference|compare|versus|\bvs\b|differ|distinguish/.test(q)) return guide.comparison;
  if (/re-?record|retake|another take|missing recording|recording.*(?:missing|gone|lost)|interrupted recording/.test(q))
    return "Keep Anvil open. Use the recovery action for an interrupted upload. Resolve pending saves or Keep decisions first. If the decision prompt disappeared, contact support before another take. For a failed folder copy, relink the folder in Hearth and retry local save. Check Choose recording in Hammer for retained takes. To record again, reopen Recording from the approved episode in Hearth.";
  if (/clear|delete|remove|archive/.test(q) && /episodes?|archive/.test(q))
    return "Open Tongs → Library & storage. Archive Episode moves an episode out of active work. Review the Archive tab individually to restore or clear an archived episode. Clear Archived Episodes affects the entire archive, including anything else in it. Check what you want to keep before any permanent deletion.";
  if (/display name|rename my (profile|account)|change my name/.test(q)) return guide.profile;
  if (/youtube/.test(q) && /disconnect|remove|unlink|revoke/.test(q)) return guide.youtube;
  if (/publish.*(?:for me|this|episode)|can you (?:upload|publish)/.test(q)) return guide.publish;
  if (/\b(delete|erase|charge|buy|purchase|grant|upgrade|modify|overwrite)\b/.test(q)) return guide.permissions;
  if (/rumble|transistor|youtube|destination/.test(q)) return guide.distribution;
  if (/manual mode|timed mode|speech recognition|\basr\b/.test(q)) return guide.recording;
  if (/workflow|production stages|from (?:an? )?idea to/.test(q)) return guide.workflow;
  return null;
}

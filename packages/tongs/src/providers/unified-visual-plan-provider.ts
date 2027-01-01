import {
  buildBoundedOpenAiProviderRequest,
  type BoundedProviderRequest,
} from "./bounded-provider-request.js";
import type { UnifiedVisualSourceCatalogEntry } from "./unified-visual-source-catalog.js";
export {
  canonicalizeUnifiedVisualSourceCatalog,
  type UnifiedVisualSourceCatalogEntry,
} from "./unified-visual-source-catalog.js";

export type UnifiedVisualSourceRelationship =
  | "direct"
  | "supporting"
  | "ambiguous"
  | "none";
type SourceProposal = {
  source_keys: string[];
  source_relationship: UnifiedVisualSourceRelationship;
  source_rationale: string;
};
export type UnifiedVisualPlanResult = {
  images: Array<
    {
      context_before: string;
      context_focus: string;
      context_after: string;
      description: string;
      visual_intent: string;
      creator_direction: string;
      style: string;
      placement_hint: string;
    } & SourceProposal
  >;
  broll: Array<
    {
      context_before: string;
      context_focus: string;
      context_after: string;
      narrative_purpose: string;
      placement_hint: string;
      duration_target_ms: number;
      shot_type: string;
      motion_intent: string;
      mood_pacing: string;
      asset_category: string;
    } & SourceProposal
  >;
  reference_clips: Array<
    {
      context_before: string;
      context_focus: string;
      context_after: string;
      editorial_reason: string;
      desired_material: string;
      search_terms: string[];
      narrative_purpose: string;
      placement_hint: string;
      duration_target_ms: number;
    } & SourceProposal
  >;
  reference_visuals: Array<
    {
      context_before: string;
      context_focus: string;
      context_after: string;
      visual_subtype:
        | "chart"
        | "timeline"
        | "document_excerpt"
        | "quote_card"
        | "stat_card"
        | "comparison"
        | "archival_still"
        | "archival_sequence";
      editorial_reason: string;
      audience_understanding: string;
      required_evidence: string;
      required_source_type: string;
      desired_material: string;
      search_terms: string[];
      placement_hint: string;
      duration_target_ms: number;
      creator_direction: string;
    } & SourceProposal
  >;
};
export type UnifiedVisualPlanGenerationScope =
  | "images_only"
  | "images_broll"
  | "images_reference_clips"
  | "full_media_plan";
export type UnifiedVisualPlanProviderOutput = {
  plan: UnifiedVisualPlanResult;
  rawResponse: Record<string, unknown>;
  rawResponseText: string;
  parseError: string | null;
  providerRequestId: string | null;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  model: string;
};
export const UNIFIED_VISUAL_PLAN_PROVIDER_CONTRACT_VERSION =
  "forge.unified-visual-plan-provider.v5";
export interface UnifiedVisualPlanProvider {
  generate(input: {
    scriptText: string;
    creatorDirection: string | null;
    generationScope: UnifiedVisualPlanGenerationScope;
    sourceCatalog: UnifiedVisualSourceCatalogEntry[];
    model?: string | null;
    boundedProviderRequest?: BoundedProviderRequest;
    coordinatedExecution?: <T>(execute: () => Promise<T>) => Promise<T>;
  }): Promise<UnifiedVisualPlanProviderOutput>;
}
const itemContext = {
  context_before: { type: "string" },
  context_focus: { type: "string" },
  context_after: { type: "string" },
} as const;
const sourceFields = {
  source_keys: { type: "array", maxItems: 8, items: { type: "string" } },
  source_relationship: {
    type: "string",
    enum: ["direct", "supporting", "ambiguous", "none"],
  },
  source_rationale: { type: "string" },
} as const;
const canonicalReferenceSourceFields = {
  source_keys: {
    type: "array",
    minItems: 1,
    maxItems: 1,
    items: { type: "string" },
  },
  source_relationship: { type: "string", enum: ["direct"] },
  source_rationale: { type: "string" },
} as const;
const sourceRequired = [
  "source_keys",
  "source_relationship",
  "source_rationale",
] as const;
const scopeInstructions = `Treat generation_scope as a strict media-family allowlist: images_only permits only Images; images_broll permits only Images and B-roll; images_reference_clips permits only Images and Reference Clips; full_media_plan permits every declared category. Return empty arrays for every disallowed category. Creator direction may change distribution inside the selected scope but must never widen it. `;
const schema = {
  type: "object",
  additionalProperties: false,
  required: ["images", "broll", "reference_clips", "reference_visuals"],
  properties: {
    images: {
      type: "array",
      minItems: 1,
      maxItems: 90,
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "context_before",
          "context_focus",
          "context_after",
          "description",
          "visual_intent",
          "creator_direction",
          "style",
          "placement_hint",
          ...sourceRequired,
        ],
        properties: {
          ...itemContext,
          ...sourceFields,
          description: { type: "string" },
          visual_intent: { type: "string" },
          creator_direction: { type: "string" },
          style: { type: "string" },
          placement_hint: { type: "string" },
        },
      },
    },
    broll: {
      type: "array",
      minItems: 0,
      maxItems: 8,
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "context_before",
          "context_focus",
          "context_after",
          "narrative_purpose",
          "placement_hint",
          "duration_target_ms",
          "shot_type",
          "motion_intent",
          "mood_pacing",
          "asset_category",
          ...sourceRequired,
        ],
        properties: {
          ...itemContext,
          ...sourceFields,
          narrative_purpose: { type: "string" },
          placement_hint: { type: "string" },
          duration_target_ms: {
            type: "integer",
            minimum: 1000,
            maximum: 30000,
          },
          shot_type: { type: "string" },
          motion_intent: { type: "string" },
          mood_pacing: { type: "string" },
          asset_category: { type: "string" },
        },
      },
    },
    reference_clips: {
      type: "array",
      minItems: 0,
      maxItems: 8,
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "context_before",
          "context_focus",
          "context_after",
          "editorial_reason",
          "desired_material",
          "search_terms",
          "narrative_purpose",
          "placement_hint",
          "duration_target_ms",
          ...sourceRequired,
        ],
        properties: {
          ...itemContext,
          ...canonicalReferenceSourceFields,
          editorial_reason: { type: "string" },
          desired_material: { type: "string" },
          search_terms: {
            type: "array",
            minItems: 1,
            maxItems: 8,
            items: { type: "string" },
          },
          narrative_purpose: { type: "string" },
          placement_hint: { type: "string" },
          duration_target_ms: {
            type: "integer",
            minimum: 1000,
            maximum: 30000,
          },
        },
      },
    },
    reference_visuals: {
      type: "array",
      minItems: 0,
      maxItems: 8,
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "context_before",
          "context_focus",
          "context_after",
          "visual_subtype",
          "editorial_reason",
          "audience_understanding",
          "required_evidence",
          "required_source_type",
          "desired_material",
          "search_terms",
          "placement_hint",
          "duration_target_ms",
          "creator_direction",
          ...sourceRequired,
        ],
        properties: {
          ...itemContext,
          ...canonicalReferenceSourceFields,
          visual_subtype: {
            type: "string",
            enum: [
              "chart",
              "timeline",
              "document_excerpt",
              "quote_card",
              "stat_card",
              "comparison",
              "archival_still",
              "archival_sequence",
            ],
          },
          editorial_reason: { type: "string" },
          audience_understanding: { type: "string" },
          required_evidence: { type: "string" },
          required_source_type: { type: "string" },
          desired_material: { type: "string" },
          search_terms: {
            type: "array",
            minItems: 1,
            maxItems: 8,
            items: { type: "string" },
          },
          placement_hint: { type: "string" },
          duration_target_ms: {
            type: "integer",
            minimum: 250,
            maximum: 120000,
          },
          creator_direction: { type: "string" },
        },
      },
    },
  },
};
const instructions = `Create one mixed editorial visual plan from the exact approved podcast script. Choose one treatment per moment, spacing cues for the anticipated media duration. Only when two different families communicate complementary information together, mark both placement_hint values "companion" and give them DISTINCT overlapping exact unique excerpts of the same sentence for creator review. Never repeat a focus. Do not shorten footage to fit. A Reference Clip or Reference Visual is canonical Reference Material and MUST use direct provenance with exactly one opaque source_key from source_catalog. Do not create Reference Material when no catalog Source directly supports it; choose Image or B-roll instead. Prefer a Reference Visual for source-backed numbers, comparisons, timelines, quotes, or documents; an authentic Reference Clip when linked source media itself is essential and obtainable; B-roll for motion, process, atmosphere, or newly filmed coverage; and an Image for a static person, place, object, or concept. For Image and B-roll items, identify provenance only with opaque source_key values from source_catalog. Never invent a URL or source key. Use direct only when one source is the specific basis; supporting for an intentionally joint ordered set; ambiguous when several catalog sources are plausible; none with an empty source_keys array when no catalog source applies. When the script centers named public figures, use verified-photo opportunities rather than inventing their appearance. Planning is editorial only: never invent a Source, statistic, quote, URL, archive, rights claim, or existing asset. Every context_focus must be an exact nonempty excerpt from the supplied script. Return only the structured result.`;

export function buildUnifiedVisualPlanProviderRequestBody(input: {
  scriptText: string;
  creatorDirection: string | null;
  generationScope: UnifiedVisualPlanGenerationScope;
  sourceCatalog: UnifiedVisualSourceCatalogEntry[];
  model: string;
}): Record<string, unknown> {
  return {
    model: input.model,
    instructions: `${scopeInstructions}${instructions}`,
    input: JSON.stringify({
      approved_script: input.scriptText,
      creator_direction: input.creatorDirection,
      generation_scope: input.generationScope,
      source_catalog: input.sourceCatalog,
    }),
    text: { format: { type: "json_schema", name: "unified_visual_plan", strict: true, schema } },
  };
}

export function prepareUnifiedVisualPlanProviderRequest(input: {
  scriptText: string;
  creatorDirection: string | null;
  generationScope: UnifiedVisualPlanGenerationScope;
  sourceCatalog: UnifiedVisualSourceCatalogEntry[];
  model: string;
  maximumOutputTokens: number;
  maximumAttempts: number;
}): Promise<BoundedProviderRequest> {
  return buildBoundedOpenAiProviderRequest({
    body: {
      ...buildUnifiedVisualPlanProviderRequestBody(input),
      max_output_tokens: input.maximumOutputTokens,
    },
    model: input.model,
    maximumOutputTokens: input.maximumOutputTokens,
    maximumAttempts: input.maximumAttempts,
    serviceTier: "standard",
  });
}
function outputText(payload: Record<string, unknown>): string | null {
  if (typeof payload.output_text === "string" && payload.output_text.trim())
    return payload.output_text;
  const output = payload.output;
  if (!Array.isArray(output)) return null;
  for (const item of output) {
    if (!item || typeof item !== "object") continue;
    const content = (item as Record<string, unknown>).content;
    if (!Array.isArray(content)) continue;
    for (const part of content)
      if (
        part &&
        typeof part === "object" &&
        typeof (part as Record<string, unknown>).text === "string"
      )
        return (part as Record<string, string>).text;
  }
  return null;
}
export class OpenAiUnifiedVisualPlanProvider {
  private readonly apiKey: string;
  private readonly defaultModel: string;
  constructor(apiKey: string, defaultModel = "gpt-5.6-luna") {
    if (!apiKey.trim())
      throw new Error("OpenAI visual-plan API key is required");
    this.apiKey = apiKey;
    this.defaultModel = defaultModel;
  }
  async generate(input: {
    scriptText: string;
    creatorDirection: string | null;
    generationScope: UnifiedVisualPlanGenerationScope;
    sourceCatalog: UnifiedVisualSourceCatalogEntry[];
    model?: string | null;
    boundedProviderRequest?: BoundedProviderRequest;
    coordinatedExecution?: <T>(execute: () => Promise<T>) => Promise<T>;
  }): Promise<UnifiedVisualPlanProviderOutput> {
    const model = input.model?.trim() || this.defaultModel;
    let response: Response;
    try {
      const executeLegacy = () => executeBoundedOpenAiTextTransport({
        routeCode: "visual.unified_plan",
        execute: async ({ signal, markTransmissionStarted }) => {
          const pending = fetch("https://api.openai.com/v1/responses", {
            method: "POST",
            headers: {
              authorization: `Bearer ${this.apiKey}`,
              "content-type": "application/json",
            },
            body: input.boundedProviderRequest?.serializedBody ?? JSON.stringify(
              buildUnifiedVisualPlanProviderRequestBody({ ...input, model }),
            ),
            signal,
          });
          markTransmissionStarted();
          return pending;
        },
      });
      response = await executeOpenAiTextTransport({ routeCode: "visual.unified_plan", executeLegacy, coordinatedExecution: input.coordinatedExecution ? () => input.coordinatedExecution!(executeLegacy) : undefined });
    } catch (error) {
      if (error instanceof OpenAiTextBoundaryError || error instanceof OpenAiTextProviderError) throw error;
      if (error instanceof OpenAiTextTransportFailure) {
        const errorCode = typeof error.evidence.error_code === "string"
          ? error.evidence.error_code
          : null;
        const detail = error.evidence.deadline_expired === true
          ? "provider deadline expired"
          : errorCode;
        throw new OpenAiTextProviderError(
          `OpenAI could not be reached while generating the Visual Plan${detail ? ` (${detail})` : ""}. The submission is unresolved and was not retried; the last verified plan is unchanged.`,
          error.ambiguous,
          null,
          error.evidence,
        );
      }
      const cause = error instanceof Error && error.cause && typeof error.cause === "object"
        ? error.cause as { code?: unknown; message?: unknown }
        : null;
      const detail = typeof cause?.code === "string"
        ? cause.code
        : typeof cause?.message === "string"
          ? cause.message
          : null;
      throw new OpenAiTextProviderError(
        `OpenAI could not be reached while generating the Visual Plan${detail ? ` (${detail})` : ""}. The submission is unresolved and was not retried; the last verified plan is unchanged.`,
        true,
        null,
        { phase: "provider_transport", route_code: "visual.unified_plan" },
      );
    }
    const rawText = await response.text();
    let payload: Record<string, unknown> = {};
    try {
      payload = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      // Preserve the raw response for the error message below.
    }
    if (!response.ok)
      throw new Error(
        (payload.error as { message?: string } | undefined)?.message ||
          rawText ||
          `Visual planning failed (${response.status})`,
      );
    const text = outputText(payload);
    let parseError: string | null = null;
    let plan: UnifiedVisualPlanResult = {
      images: [],
      broll: [],
      reference_clips: [],
      reference_visuals: [],
    };
    if (!text) parseError = "visual_plan_output_missing";
    else {
      try {
        plan = JSON.parse(text) as UnifiedVisualPlanResult;
      } catch {
        parseError = "visual_plan_json_invalid";
      }
    }
    const usage = (
      payload.usage && typeof payload.usage === "object" ? payload.usage : {}
    ) as Record<string, unknown>;
    const inputTokens =
      typeof usage.input_tokens === "number" ? usage.input_tokens : 0;
    const outputTokens =
      typeof usage.output_tokens === "number" ? usage.output_tokens : 0;
    return {
      plan,
      rawResponse: payload,
      rawResponseText: rawText,
      parseError,
      providerRequestId: response.headers.get("x-request-id"),
      inputTokens,
      outputTokens,
      totalTokens: inputTokens + outputTokens,
      model,
    };
  }
}
function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function exactScriptSpan(scriptText: string, candidate: string): string | null {
  const trimmed = candidate.trim();
  if (!trimmed) return null;
  if (scriptText.includes(trimmed)) return trimmed;
  const tokens = trimmed.split(/\s+/).filter(Boolean);
  if (!tokens.length) return null;
  const matcher = new RegExp(tokens.map(escapeRegExp).join("\\s+"), "g");
  const matches = [...scriptText.matchAll(matcher)];
  if (matches.length === 1 && typeof matches[0].index === "number")
    return scriptText.slice(
      matches[0].index,
      matches[0].index + matches[0][0].length,
    );
  const exactSegments = trimmed
    .split(/\n+|(?<=[.!?])\s+/)
    .map((part) => part.trim())
    .filter(
      (part) =>
        part.length >= 12 &&
        scriptText.indexOf(part) >= 0 &&
        scriptText.indexOf(part) === scriptText.lastIndexOf(part),
    )
    .sort((left, right) => right.length - left.length);
  return exactSegments[0] ?? null;
}
export function normalizeUnifiedVisualPlanContextAnchors(
  plan: UnifiedVisualPlanResult,
  scriptText: string,
): UnifiedVisualPlanResult {
  for (const kind of [
    "images",
    "broll",
    "reference_clips",
    "reference_visuals",
  ] as const)
    for (const item of plan[kind] ?? []) {
      const exact = exactScriptSpan(
        scriptText,
        String(item.context_focus ?? ""),
      );
      if (exact) item.context_focus = exact;
    }
  return plan;
}
type UnifiedVisualFamily = keyof UnifiedVisualPlanResult;
const familyOrder: UnifiedVisualFamily[] = [
  "reference_visuals",
  "reference_clips",
  "broll",
  "images",
];
const DEFAULT_NARRATION_WPM = 150;
function countSpeakableWords(scriptText: string): number {
  return (
    scriptText.replace(/\[[^\]]+\]/g, " ").match(/\b[\p{L}\p{N}'’-]+\b/gu)
      ?.length ?? 0
  );
}
export function deriveUnifiedVisualMomentBudget(scriptText: string): number {
  const durationMinutes = Math.max(
    0.25,
    countSpeakableWords(scriptText) / DEFAULT_NARRATION_WPM,
  );
  const minimum =
    durationMinutes <= 3
      ? Math.max(1, Math.floor(durationMinutes))
      : Math.max(
          1,
          Math.floor(durationMinutes * 1.2) + (durationMinutes >= 24 ? 0 : 2),
        );
  return durationMinutes <= 3
    ? Math.max(minimum, Math.ceil(durationMinutes * 1.5))
    : Math.max(
        minimum,
        Math.ceil(durationMinutes * 1.4) + (durationMinutes >= 24 ? 1 : 2),
      );
}
function coverageScore(
  family: UnifiedVisualFamily,
  item: UnifiedVisualPlanResult[UnifiedVisualFamily][number],
): number {
  const focus = String(item.context_focus ?? "");
  const sourced =
    item.source_relationship === "direct"
      ? 40
      : item.source_relationship === "supporting"
        ? 20
        : 0;
  const numeric = /[$%]|\b\d[\d,.]*\b/.test(focus),
    quoted =
      /[“”"]|\b(?:said|reported|according to|document|budget|study)\b/i.test(
        focus,
      ),
    motion =
      /\b(?:move|moving|travel|ride|drive|walk|run|build|working|arrive|depart|crowd|traffic|process)\w*\b/i.test(
        focus,
      );
  if (family === "reference_visuals")
    return 400 + sourced + (numeric ? 120 : 0) + (quoted ? 80 : 0);
  if (family === "reference_clips") return 350 + sourced + (quoted ? 110 : 0);
  if (family === "broll") return 250 + (motion ? 120 : 0);
  return 200 + (numeric || quoted || motion ? 0 : 60);
}
export function arbitrateUnifiedVisualPlanCoverage(
  plan: UnifiedVisualPlanResult,
  scriptText: string,
): UnifiedVisualPlanResult {
  const candidates = familyOrder
    .flatMap((family) =>
      plan[family].map((item, index) => {
        const start = scriptText.indexOf(item.context_focus),
          end = start + item.context_focus.length;
        return {
          family,
          index,
          item,
          start,
          end,
          score: coverageScore(family, item),
        };
      }),
    )
    .filter((candidate) => candidate.start >= 0)
    .sort(
      (left, right) =>
        left.start - right.start ||
        right.end - left.end ||
        right.score - left.score,
    );
  // Resolve a genuine pair before exclusivity and the moment budget. No
  // approval, purchase, or change to a script occurrence follows from a hint.
  const claimed = new Set<typeof candidates[number]>();
  const moments = candidates.flatMap(candidate => {
    if (claimed.has(candidate)) return [];
    const unique = (c: typeof candidate) => c.item.placement_hint === "companion"
      && scriptText.lastIndexOf(c.item.context_focus) === c.start;
    const companion = unique(candidate) && candidates.find(other =>
      !claimed.has(other) && other.family !== candidate.family && unique(other)
      && other.item.context_focus.trim().toLowerCase() !== candidate.item.context_focus.trim().toLowerCase()
      && other.start < candidate.end && candidate.start < other.end);
    claimed.add(candidate);
    if (companion) claimed.add(companion);
    return [{...candidate, companion, end: Math.max(candidate.end, companion ? companion.end : 0),
      score: companion ? 1000 + Math.max(candidate.score, companion.score) : candidate.score}];
  });
  const winners: typeof moments = [];
  for (const candidate of moments) {
    const conflicts = winners.filter(
      (winner) => candidate.start < winner.end && winner.start < candidate.end,
    );
    if (!conflicts.length) {
      winners.push(candidate);
      continue;
    }
    const best = [candidate, ...conflicts].sort(
      (left, right) =>
        right.score - left.score ||
        familyOrder.indexOf(left.family) - familyOrder.indexOf(right.family) ||
        left.index - right.index,
    )[0]!;
    if (best === candidate) {
      for (const conflict of conflicts)
        winners.splice(winners.indexOf(conflict), 1);
      winners.push(candidate);
    }
  }
  const budgeted = winners
      .sort(
        (left, right) =>
          right.score - left.score ||
          left.start - right.start ||
          familyOrder.indexOf(left.family) - familyOrder.indexOf(right.family),
      )
      .slice(0, deriveUnifiedVisualMomentBudget(scriptText)),
    keep = new Set(
      budgeted.flatMap(winner => [`${winner.family}:${winner.index}`,
        ...(winner.companion ? [`${winner.companion.family}:${winner.companion.index}`] : [])]),
    );
  return {
    images: plan.images.filter((_, index) => keep.has(`images:${index}`)),
    broll: plan.broll.filter((_, index) => keep.has(`broll:${index}`)),
    reference_clips: plan.reference_clips.filter((_, index) =>
      keep.has(`reference_clips:${index}`),
    ),
    reference_visuals: plan.reference_visuals.filter((_, index) =>
      keep.has(`reference_visuals:${index}`),
    ),
  };
}
export function validateUnifiedVisualPlan(
  plan: UnifiedVisualPlanResult,
  scriptText: string,
  allowedSourceKeys?: ReadonlySet<string>,
): string[] {
  const errors: string[] = [];
  for (const kind of [
    "images",
    "broll",
    "reference_clips",
    "reference_visuals",
  ] as const) {
    const items = plan[kind];
    if (!Array.isArray(items)) {
      errors.push(`${kind}:array_required`);
      continue;
    }
    for (const [index, item] of items.entries()) {
      if (!item || typeof item !== "object") {
        errors.push(`${kind}[${index}]:object_required`);
        continue;
      }
      const focus = String(item.context_focus ?? "").trim();
      if (!focus || !scriptText.includes(focus))
        errors.push(`${kind}[${index}]:context_focus_not_exact`);
      if (allowedSourceKeys) {
        if (!Array.isArray(item.source_keys))
          errors.push(`${kind}[${index}]:source_keys_required`);
        else
          for (const key of item.source_keys)
            if (!allowedSourceKeys.has(key))
              errors.push(`${kind}[${index}]:unknown_source_key`);
        if (item.source_relationship === "none" && item.source_keys?.length)
          errors.push(`${kind}[${index}]:none_source_keys_forbidden`);
        if (
          item.source_relationship === "direct" &&
          item.source_keys?.length !== 1
        )
          errors.push(`${kind}[${index}]:direct_source_count`);
        if (
          item.source_relationship === "ambiguous" &&
          item.source_keys?.length < 2
        )
          errors.push(`${kind}[${index}]:ambiguous_source_count`);
        if (
          (kind === "reference_clips" || kind === "reference_visuals") &&
          (item.source_relationship !== "direct" || item.source_keys?.length !== 1)
        )
          errors.push(`${kind}[${index}]:canonical_source_required`);
      }
    }
  }
  if (
    [
      plan.images,
      plan.broll,
      plan.reference_clips,
      plan.reference_visuals,
    ].every((items) => Array.isArray(items) && items.length === 0)
  )
    errors.push("visual_plan:empty");
  for (const kind of ["reference_clips", "reference_visuals"] as const)
    for (const [index, item] of (plan[kind] ?? []).entries())
      if (
        !item.search_terms?.length ||
        item.search_terms.some((term) => !term.trim())
      )
        errors.push(`${kind}[${index}]:search_terms_required`);
  return [...new Set(errors)];
}
export function validateUnifiedVisualPlanScope(
  plan: UnifiedVisualPlanResult,
  scope: UnifiedVisualPlanGenerationScope,
): string[] {
  const allowed = new Set(
    scope === "images_only"
      ? ["images"]
      : scope === "images_broll"
        ? ["images", "broll"]
        : scope === "images_reference_clips"
          ? ["images", "reference_clips"]
          : ["images", "broll", "reference_clips", "reference_visuals"],
  );
  return (
    ["images", "broll", "reference_clips", "reference_visuals"] as const
  ).flatMap((kind) =>
    allowed.has(kind) || !Array.isArray(plan[kind]) || plan[kind].length === 0
      ? []
      : [`${kind}:disallowed_by_generation_scope`],
  );
}
import { OpenAiTextBoundaryError, executeOpenAiTextTransport } from "./openai-text-paid-boundary.js";
import { OpenAiTextProviderError } from "./paid-openai-text-execution-coordinator.js";
import { executeBoundedOpenAiTextTransport, OpenAiTextTransportFailure } from "./openai-text-timing-contract.js";

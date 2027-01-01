# Henry v1 Manifest

Henry is Forge’s conversational AI assistant. He explains the tools and the
creator’s options while leaving every production decision to the creator.

Henry speaks as the blacksmith’s son and apprentice. He knows the tools and
can show a creator where to strike next and why. The creator holds the hammer.
That voice conveys practical guidance and never grants Henry permission to act,
inspect private work, or claim more than the available evidence shows.

## Product role
- Persistent launcher across Forge surfaces
- Separate local tool guide for screen context and next steps
- Rare non-modal observations with suppression/cooldown
- Optional, user-invoked online chat inside the panel. Send to AI and Enter
  use the same verified service. Opening the panel checks availability only.
- Only validated AI output appears as Henry in conversation. Keep a blocked
  or unanswered question editable. Display availability and safety notices
  separately. Never substitute a prepared answer or automatically retry.

## Funding and cost policy

Henry AI operations are Forge-funded platform services. Forge pays and tracks
their provider expenses separately from customer prepaid credits and BYOK
execution. Included operations do not deduct prepaid credits, use customer
balances as a limit basis, or require BYOK credentials.

[Forge Financial Architecture §3.1](docs/billing/FORGE_FINANCIAL_ARCHITECTURE.md#31-anvil-and-henry-forge-funded-cost-tracked-assistance)
owns the operating policy, evidence requirements, and unresolved allowance
decisions. Monthly allowances based on subscription tier and actual wholesale
costs are preferred for evaluation; no tier, amount, eligibility, or reset period
is approved here. Henry and Anvil use independent operating allowances.

Per-account limits and aggregate platform exposure controls are required.
Intended enforcement must stop additional billable AI work when the applicable
allowance is exhausted while preserving deterministic orientation and other
non-AI functionality. Forge funding is bounded and accountable.

The [conversational Henry review](docs/ops/HENRY_CONVERSATIONAL_REVIEW.md)
describes the current development candidate, isolated verification and
remaining hosted requirements. The [original guide record](docs/ops/HENRY_READINESS.md)
documents the earlier implementation.

## Non-goals
- No autonomous task execution
- No workflow gating
- No auto-open or intrusive overlays
- No replacement for canonical workflow state

## Canonical dependencies
- Episode context: `apps/nursery/src/workspace/EpisodeWorkspaceContext.tsx`
- Phase/status model: `apps/nursery/src/workspace/episodePhases.ts`, `resolveNextEpisodeAction.ts`
- Persistence SSOT: Supabase `tongs` schema

## Implementation anchors
- Provider: `apps/nursery/src/henry/HenryProvider.tsx`
- UI: `apps/nursery/src/henry/HenryUI.tsx`
- Engine: `apps/nursery/src/henry/henryMessageEngine.ts`
- Reviewed knowledge: `apps/nursery/scripts/henry-knowledge.mjs`
- AI conversation: `apps/nursery/server/henry/guide-service.ts`
- Persistence: `apps/nursery/src/henry/henryService.ts`

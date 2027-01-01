import type { HammerRenderRuntimeCapabilities } from "./hammerRenderAssembly";

export const HAMMER_RELEASE_RENDER_RUNTIME_CAPABILITIES: HammerRenderRuntimeCapabilities = {
  preview_supported_operation_types: ["delete", "mute", "trim", "split", "merge", "hard_cut", "apply_look", "apply_exposure", "apply_background_effect"],
  export_supported_operation_types: [
    "delete", "mute", "trim", "split", "merge", "hard_cut", "cut_range", "ripple_delete",
    "insert_broll", "overlay_graphic", "crossfade", "dip_to_black", "fade_audio", "audio_duck",
    "apply_look", "apply_exposure",
  ],
  handoff_supported_operation_types: [
    "delete", "mute", "trim", "split", "merge", "hard_cut", "cut_range", "ripple_delete",
    "insert_broll", "overlay_graphic", "crossfade", "dip_to_black", "fade_audio", "audio_duck",
    "apply_look", "apply_exposure", "podcast_master_pass",
  ],
};

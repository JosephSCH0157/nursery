import type { HammerRenderRuntimeCapabilities } from "./hammerRenderAssembly";

export const HAMMER_RELEASE_RENDER_RUNTIME_CAPABILITIES: HammerRenderRuntimeCapabilities = {
  preview_supported_operation_types: ["delete", "mute", "trim", "split", "merge", "hard_cut", "crossfade", "dip_to_black", "fade_audio", "apply_look", "apply_exposure", "apply_background_effect"],
  export_supported_operation_types: [
    "delete", "mute", "trim", "split", "merge", "hard_cut", "ripple_delete",
    "insert_broll", "crossfade", "dip_to_black", "fade_audio", "audio_duck",
    "apply_look", "apply_exposure", "apply_background_effect",
  ],
  handoff_supported_operation_types: [
    "delete", "mute", "trim", "split", "merge", "hard_cut", "ripple_delete",
    "insert_broll", "crossfade", "dip_to_black", "fade_audio", "audio_duck",
    "apply_look", "apply_exposure", "apply_background_effect", "podcast_master_pass",
  ],
};

export function releaseCapabilities(available: boolean): HammerRenderRuntimeCapabilities {
  const runtimeCapabilities: HammerRenderRuntimeCapabilities = {
    ...HAMMER_RELEASE_RENDER_RUNTIME_CAPABILITIES,
    preview_supported_operation_types: [...HAMMER_RELEASE_RENDER_RUNTIME_CAPABILITIES.preview_supported_operation_types],
    export_supported_operation_types: available
      ? [...HAMMER_RELEASE_RENDER_RUNTIME_CAPABILITIES.export_supported_operation_types, "podcast_master_pass"]
      : [...HAMMER_RELEASE_RENDER_RUNTIME_CAPABILITIES.export_supported_operation_types],
    handoff_supported_operation_types: [...HAMMER_RELEASE_RENDER_RUNTIME_CAPABILITIES.handoff_supported_operation_types],
    podcast_master: {
      available: available,
      preview_supported: false,
      stages: {
        normalize: available,
        compress: available,
        limit: available,
        noise_cleanup_light: available,
      },
    },
  };
  return runtimeCapabilities;
}

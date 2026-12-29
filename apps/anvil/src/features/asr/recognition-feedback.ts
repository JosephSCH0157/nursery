export function recognitionFailure(code: string, status = 0): string {
  if (/audio_processing|unsupported.audio/.test(code)) return 'Audio processing is unavailable. Try again later.';
  if (/limit_reached/.test(code)) return 'The recognition usage limit has been reached.';
  if (/funding_context|recognition_unavailable|owner_cost/.test(code) || status === 403)
    return 'Recognition is currently unavailable for this account.';
  if (/provider|model_unavailable/.test(code)) return 'The recognition service is temporarily unavailable.';
  if (/auth/i.test(code) || status === 401) return 'Sign in again to use recognition.';
  if (/mic|audio-capture|not-allowed|NotAllowed|NotFound|NotReadable|recorder/i.test(code))
    return 'Check your selected microphone and allow microphone access.';
  if (/network|fetch|connection|submission_unknown|timeout/i.test(code) || !status && !code)
    return 'Check your connection to the recognition service.';
  return 'The recognition service is temporarily unavailable.';
}

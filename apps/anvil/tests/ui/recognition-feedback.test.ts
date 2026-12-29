import { recognitionFailure } from '../../src/features/asr/recognition-feedback';

test.each([
  ['NotAllowedError',0,'microphone'],
  ['auth_required',401,'Sign in'],
  ['audio_processing_unavailable',503,'Audio processing'],
  ['recognition_unavailable',503,'account'],
  ['recognition_limit_reached',503,'limit'],
  ['openai_provider_rejected',401,'service'],
  ['Failed to fetch',0,'connection'],
  ['submission_unknown',202,'connection'],
] as const)('safe feedback for %s', (code,status,expected) => {
  const message = recognitionFailure(code + ' private-key',status);
  expect(message).toContain(expected);
  expect(message).not.toContain('private-key');
});

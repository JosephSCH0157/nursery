// Dispatch inputs are data, never shell source. Accept exact UTC seconds only.
export function validateEvidenceWindow(start, end) {
  const parse = value => {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(value)) {
      throw new Error('Evidence window requires exact UTC ISO timestamps.');
    }
    const time = Date.parse(value);
    if (!Number.isFinite(time) || new Date(time).toISOString() !== value.replace('Z', '.000Z')) {
      throw new Error('Invalid evidence window timestamp.');
    }
    return time / 1000;
  };
  const periodStart = parse(start), periodEnd = parse(end);
  if (periodEnd <= periodStart || periodEnd - periodStart > 31 * 86400) {
    throw new Error('Evidence window must be positive and at most 31 days.');
  }
  return { periodStart, periodEnd };
}

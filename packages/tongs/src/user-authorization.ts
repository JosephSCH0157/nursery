/** Transport normalization only. Canonical auth helpers still verify the token. */
export function readTongsUserAccessToken(request: Request): string | null {
  const normalize = (value: string | null): string | null => {
    const token = value?.trim().replace(/^Bearer\s+/i, "").trim();
    return token && !/\s/.test(token) && token.toLowerCase() !== "bearer" ? token : null;
  };
  const authorization = normalize(request.headers.get("x-forge-user-authorization"));
  const explicit = normalize(request.headers.get("x-forge-user-token"));
  // Admission and resource authorization must never verify different identities.
  if (authorization && explicit && authorization !== explicit) return null;
  return authorization ?? explicit;
}

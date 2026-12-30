const callback = "/.netlify/functions/publishing-youtube-callback";

export async function startYoutubeConsent(origin: string, token: string, request = fetch) {
  if (origin !== "https://podcastersforge.com" || !token) throw new Error("Use your hosted Forge account.");
  const response = await request("/.netlify/functions/publishing-youtube-connect", {
    method: "POST", redirect: "error", credentials: "same-origin", cache: "no-store",
    headers: { authorization: "Bearer " + token, "content-type": "application/json" },
    body: "{}",
  });
  if (!response.ok) throw new Error("Connection unavailable");
  const data = await response.json();
  if (!data.ok || typeof data.authorization_url !== "string") throw new Error("Invalid response");
  const target = new URL(data.authorization_url);
  const params = target.searchParams;
  const single = (key: string) => params.getAll(key).length === 1 ? params.get(key) : null;
  if (target.origin !== "https://accounts.google.com" || target.username || target.password
    || target.pathname !== "/o/oauth2/v2/auth" || target.hash
    || single("redirect_uri") !== origin + callback || single("response_type") !== "code"
    || single("code_challenge_method") !== "S256"
    || !/^[\w-]{43}$/.test(single("code_challenge") ?? "")
    || !/^[\w-]{43}$/.test(single("state") ?? "")) throw new Error("Invalid consent destination");
  return target.href;
}

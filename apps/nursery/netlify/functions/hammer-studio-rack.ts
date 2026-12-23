import { createClient } from "@supabase/supabase-js";
import { createNetlifyTongsFunction } from "./_tongs-handler";
import { readForgeFfmpegClientConfig } from "../../server/forge-ffmpeg-client";
import { resolveTongsRuntimeConfig } from "../../server/tongs/tongs-runtime-config";
import { masterRegistrar } from "../../server/hammer-register-master";
import { hammerAudioGateway } from "../../server/hammer-audio-gateway";

const tongs = createNetlifyTongsFunction();
export default async function handler(req: Request, context?: { deploy?: { context?: string } }) {
  const config = readForgeFfmpegClientConfig();
  const runtime = resolveTongsRuntimeConfig();
  if (!config || runtime.missing.length) return Response.json({ ok: false }, { status: 503 });
  const { supabaseUrl, supabaseServiceRoleKey, bucket } = runtime.options;
  const user = req.headers.get("x-forge-user-authorization");
  const service = createClient(supabaseUrl, supabaseServiceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
  if (req.method === "POST" && (!user || !/^Bearer \S+$/i.test(user) || !(await service.auth.getUser(user.slice(7))).data.user))
    return Response.json({ ok: false }, { status: 401 });
  return hammerAudioGateway(req, config, {
    origin: new URL(req.url).origin, authorization: null, userAuthorization: user,
    tongs: (url, init) => tongs(new Request(url, init), context),
    commitFinalAudioMaster: masterRegistrar(service, user ?? "", bucket),
  });
}

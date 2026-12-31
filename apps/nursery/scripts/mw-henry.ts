import { createRequire } from "node:module";
import type { Knowledge } from "../server/henry/conversation";
// Vite disposes its config module runner after startup. Node loads the
// generated server-only index on first authorized request instead.
export const readKnowledge = (): Knowledge =>
  createRequire(import.meta.url)("../server/henry/knowledge.generated.mjs").default;
import type { IncomingMessage, ServerResponse } from "node:http";
import { handleHenry } from "../server/henry/guide-service";

export async function henryMiddleware(req: IncomingMessage, res: ServerResponse, next: () => void) {
  if (req.url !== "/api/henry") return next();
  try {
    if (req.method !== "POST") {
      res.writeHead(405).end();
      return;
    }
    const chunks: Buffer[] = [];
    let length = 0;
    for await (const chunk of req) {
      length += chunk.length;
      if (length > 8192) {
        res.writeHead(413).end();
        return;
      }
      chunks.push(chunk);
    }
    const response = await handleHenry(
      new Request("http://localhost/api/henry", {
        method: "POST",
        headers: {
          authorization: req.headers.authorization ?? "",
          "content-type": req.headers["content-type"] ?? "",
        },
        body: new Uint8Array(Buffer.concat(chunks)),
      }),
      "development",
      readKnowledge,
    );
    res.writeHead(response.status, { "content-type": "application/json", "cache-control": "no-store" });
    res.end(await response.text());
  } catch {
    res.writeHead(503).end();
  }
}

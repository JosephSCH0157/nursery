import assert from "node:assert/strict";
import test from "node:test";
import { deflateSync, deflateRawSync } from "node:zlib";
import { extractPdfText } from "../../../packages/tongs/src/server/pdf-extraction";
import { TongsCommitService, extractPdfTextFallbackChain } from "../../../packages/tongs/src/workpiece-commit-api";

function stream(content: string, raw = false) {
  const compressed = (raw ? deflateRawSync : deflateSync)(Buffer.from(content));
  return Buffer.concat([Buffer.from(`\n<< /Filter /FlateDecode /Length ${compressed.length} >>\nstream\n`), compressed, Buffer.from("\nendstream\n")]);
}
const pdf = (...streams: Buffer[]) => Buffer.concat([Buffer.from("%PDF-1.5\n"), ...streams]);
const ordinary = pdf(stream("BT (Florida Oranges) Tj [(Season) 12 ( One)] TJ (Ready) ' ET"));

test("ordinary literal, array, escaped, hex, wrapped and raw text remain usable", async () => {
  assert.match(await extractPdfText(Buffer.from("%PDF-1.4\n(Florida \\(Oranges\\)) Tj [(Season ) <4F6E65>] TJ")), /Florida \(Oranges\)\nSeason One/);
  assert.match(await extractPdfText(ordinary), /Florida Oranges Season One.*Ready/s);
  assert.equal(await extractPdfText(pdf(stream("BT (raw fallback) Tj ET", true))), "raw fallback");
});
for (const raw of [false, true]) test(`per-stream expansion fails closed for raw=${raw}`, async () => {
  const bytes = pdf(stream(" ".repeat(4 * 1024 * 1024) + "BT (partial must not escape) Tj ET", raw));
  assert.ok(bytes.length < 10000);
  await assert.rejects(extractPdfText(bytes), /pdf_expansion_limit/);
});
test("aggregate decoding and stream-count budgets span the entire document", async () => {
  const many = Array.from({ length: 6 }, () => stream(" ".repeat(3 * 1024 * 1024) + "BT (page) Tj ET"));
  await assert.rejects(extractPdfText(pdf(...many)), /pdf_expansion_limit/);
  await assert.rejects(extractPdfText(pdf(...Array.from({ length: 129 }, () => stream("BT (page) Tj ET")))), /pdf_stream_limit/);
});
test("input, token and text limits reject instead of returning partial content", async () => {
  await assert.rejects(extractPdfText(new Uint8Array(10 * 1024 * 1024 + 1)), /pdf_input_limit/);
  await assert.rejects(extractPdfText(Buffer.from("%PDF\n" + "() Tj\n".repeat(20001))), /pdf_token_limit/);
  await assert.rejects(extractPdfText(pdf(stream("BT (" + "x".repeat(120001) + ") Tj ET"))), /pdf_text_limit/);
  await assert.rejects(extractPdfTextFallbackChain(pdf(stream(" ".repeat(5 * 1024 * 1024)))), (error: any) => error.code === "pdf_needs_text_extraction" && error.details.parse_error === "pdf_expansion_limit");
});
test("malformed CPU work has an enforceable deadline while the API event loop stays responsive", async () => {
  const hostile = pdf(stream("BT ".repeat(500000)));
  let ticks = 0;
  const interval = setInterval(() => ticks++, 20);
  const started = Date.now();
  try { await assert.rejects(extractPdfText(hostile, "b"), /pdf_parse_deadline/); }
  finally { clearInterval(interval); }
  assert.ok(Date.now() - started < 8000);
  assert.ok(ticks > 20);
  assert.match(await extractPdfText(ordinary), /Florida Oranges/);
});
test("local worker admission, abort and exit release capacity without queuing", async () => {
  const hostile = pdf(stream("BT ".repeat(500000)));
  const controller = new AbortController();
  const first = assert.rejects(extractPdfText(hostile, "b", controller.signal), /pdf_parse_aborted/);
  const second = assert.rejects(extractPdfText(hostile, "b", controller.signal), /pdf_parse_aborted/);
  await assert.rejects(extractPdfText(ordinary), /pdf_capacity_unavailable/);
  controller.abort();
  await Promise.all([first, second]);
  assert.match(await extractPdfText(ordinary), /Florida Oranges/);
});
test("canonical attachment failure records manual extraction with no partial text", async () => {
  const updates: any[] = [];
  let row: any;
  const client: any = {
    storage: { from: () => ({ upload: async () => ({ error: null }) }) },
    schema: () => ({ from: (table: string) => {
      assert.equal(table, "hearth_attachments");
      return {
        insert: (value: any) => { row = { ...value }; return { select: () => ({ single: async () => ({ data: row, error: null }) }) }; },
        update: (value: any) => { updates.push(value); row = { ...row, ...value }; return { eq: () => ({ select: () => ({ single: async () => ({ data: row, error: null }) }) }) }; },
      };
    } }),
  };
  const service: any = new TongsCommitService(client);
  service.getWorkspaceOrThrow = async () => ({});
  service.assertWorkpieceInWorkspace = async () => {};
  service.assertWorkspaceRoleFromAccessToken = async () => ({ userId: "verified-actor" });
  const bytes = pdf(stream("BT (partial) Tj ET"), stream(" ".repeat(5 * 1024 * 1024)));
  const input = { workspace_id: "workspace", episode_id: "episode", filename: "reference.pdf", mime_type: "application/pdf", size_bytes: bytes.length, file_bytes: bytes };
  const failed = await service.createHearthAttachment(input, { userAccessToken: "test" });
  assert.equal(failed.parse_status, "needs_text_extraction");
  assert.equal(failed.parse_error, "pdf_expansion_limit");
  assert.equal(failed.extracted_text, null);
  assert.equal(failed.text_source, null);
  assert.equal(updates.length, 1);
  const valid = await service.createHearthAttachment({ ...input, file_bytes: ordinary, size_bytes: ordinary.length }, { userAccessToken: "test" });
  assert.equal(valid.parse_status, "attached");
  assert.match(valid.extracted_text, /Florida Oranges/);
  assert.equal(valid.parse_error, null);
});

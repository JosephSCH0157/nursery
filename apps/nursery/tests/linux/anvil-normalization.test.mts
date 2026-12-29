import { randomBytes } from "node:crypto";
import assert from "node:assert/strict";
import { test } from "node:test";
import { readPcmWavDurationMs } from "../../server/anvil/forge-owner-cost-transcription";
import { transcodeToWavWithForgeFfmpeg } from "../../server/forge-ffmpeg-client";

test("authenticated local worker normalizes synthetic audio at verified duration", async () => {
  const token = randomBytes(32).toString("hex");
  process.env.FORGE_FFMPEG_DISABLE_LISTEN = "1";
  process.env.FORGE_FFMPEG_NETLIFY_SERVICE_TOKEN_CURRENT = token;
  const entry = "/app/server.mjs";
  const { server } = await import(entry);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  try {
    const client = { baseUrl: "http://127.0.0.1:" + server.address().port, callerId: "netlify",
      serviceToken: token, timeoutMs: 15000, maxAttempts: 1, retryDelayMs: 0 };
    const sample = Buffer.alloc(44 + 40000);
    sample.write("RIFF"); sample.writeUInt32LE(sample.length - 8, 4); sample.write("WAVEfmt ", 8);
    sample.writeUInt32LE(16,16); sample.writeUInt16LE(1,20); sample.writeUInt16LE(1,22);
    sample.writeUInt32LE(16000,24); sample.writeUInt32LE(32000,28); sample.writeUInt16LE(2,32);
    sample.writeUInt16LE(16,34); sample.write("data",36); sample.writeUInt32LE(sample.length - 44,40);
    for(let i=44;i<sample.length;i+=2) sample.writeInt16LE(Math.round(5000*Math.sin(i/12)),i);
    const args = { sourceBytes: sample, sourceFilename: "test.wav", contentType: "audio/wav" };
    await assert.rejects(transcodeToWavWithForgeFfmpeg({ ...args, client: { ...client, serviceToken: randomBytes(32).toString("hex") } }));
    const result = await transcodeToWavWithForgeFfmpeg({ ...args, client });
    assert.equal(Buffer.from(result.audioBytes).readUInt32LE(24),48000);
    assert.equal(readPcmWavDurationMs(result.audioBytes),1250);
    assert.throws(() => readPcmWavDurationMs(result.audioBytes.subarray(0, 100)));
  } finally {
    server.close();
  }
});

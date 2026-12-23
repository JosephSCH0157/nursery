// Binary media stays on the service connection, separate from bounded JSON metadata.
const maxMetadata = 512 * 1024;
export function packAudio(metadata: unknown, bytes: Buffer) {
  const json = Buffer.from(JSON.stringify(metadata));
  if (json.length > maxMetadata) throw new Error("Audio metadata exceeds limit.");
  const header = Buffer.alloc(4);
  header.writeUInt32BE(json.length);
  return Buffer.concat([header, json, bytes]);
}
export function unpackAudio(body: Buffer) {
  const size = body.readUInt32BE();
  if (!size || size > maxMetadata || size + 4 >= body.length) throw new Error("Invalid audio envelope.");
  return { metadata: JSON.parse(body.toString("utf8", 4, size + 4)) as unknown, bytes: body.subarray(4 + size) };
}

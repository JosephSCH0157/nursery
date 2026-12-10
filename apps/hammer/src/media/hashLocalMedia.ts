import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";

// Bound transient memory independently of recording size. Used only in a worker
// by the browser adapter; exported for comparison against independent test hashes.
export async function hashLocalMedia(file: Blob, progress: (bytes: number) => void = () => {}): Promise<string> {
  const hash = sha256.create();
  const chunkSize = 1024 * 1024;
  try {
    for (let offset = 0; offset < file.size; offset += chunkSize) {
      const chunk = new Uint8Array(await file.slice(offset, offset + chunkSize).arrayBuffer());
      hash.update(chunk);
      progress(Math.min(offset + chunk.length, file.size));
    }
    return bytesToHex(hash.digest());
  } finally {
    hash.destroy();
  }
}

// Offline 48 kHz detector. Keep the 1920-point transform (25 Hz bins) and
// symmetric Hann window used by the listening comparison, without zero padding.
const size = 1920;
const hop = 480;
const hann = Float64Array.from({ length: size }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / (size - 1)));
const scale = 2 / (size * hann.reduce((sum, value) => sum + value * value, 0));
const cosine = hann.map((_, i) => Math.cos(-2 * Math.PI * i / size));
const sine = hann.map((_, i) => Math.sin(-2 * Math.PI * i / size));

function spectrum() {
  const real = new Float64Array(size), imag = new Float64Array(size);
  const r = new Float64Array(size), im = new Float64Array(size);
  // Mixed-radix Cooley-Tukey. Reuse scratch storage across all frames.
  function transform(input: Float64Array, start: number, offset: number, stride: number, n: number) {
    if (n === 1) { real[offset] = input[start]; imag[offset] = 0; return; }
    const radix = n % 2 === 0 ? 2 : n % 3 === 0 ? 3 : 5;
    const width = n / radix;
    for (let j = 0; j < radix; j++) transform(input, start + j * stride, offset + j * width, stride * radix, width);
    for (let k = 0; k < n; k++) {
      const index = offset + k % width;
      let a = real[index], b = imag[index];
      for (let j = 1; j < radix; j++) {
        const w = (k * j * stride) % size, p = index + j * width;
        a += real[p] * cosine[w] - imag[p] * sine[w];
        b += real[p] * sine[w] + imag[p] * cosine[w];
      }
      r[k] = a; im[k] = b;
    }
    for (let k = 0; k < n; k++) { real[offset + k] = r[k]; imag[offset + k] = im[k]; }
  }
  function energy(lo: number, hi: number) {
    let sum = 0;
    for (let i = lo / 25; i < hi / 25; i++) sum += real[i] ** 2 + imag[i] ** 2;
    return 10 * Math.log10(Math.max(1e-16, sum * scale));
  }
  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  return (input: Float64Array) => {
    transform(input, 0, 0, 1, size);
    const high = energy(5000, 10000);
    return clamp((high + 28) / 6) * clamp((high - energy(250, 5000) + 3) / 4);
  };
}

// Only consume the engine's own stereo intermediate, never an uploaded WAV header.
export function pcmData(wav: Buffer) {
  for (let i = 12; i + 8 <= wav.length;) {
    const length = wav.readUInt32LE(i + 4);
    if (wav.toString("ascii", i, i + 4) === "data" && i + 8 + length <= wav.length) return wav.subarray(i + 8, i + 8 + length);
    i += 8 + length + (length % 2);
  }
  throw new Error("Invalid exact audio intermediate");
}

export async function speechEnvelope(wav: Buffer) {
  const data = pcmData(wav), bits = wav.readUInt16LE(34);
  const samples = data.length / (bits / 4);
  const mask = Buffer.alloc(samples * 4);
  const frame = new Float64Array(size), detect = spectrum();
  const levels = new Float64Array(Math.floor(samples / hop) + 1);
  for (let t = 0; t < levels.length; t++) {
    if (!(t % 128)) await new Promise<void>(resolve => setImmediate(resolve));
    for (let i = 0; i < size; i++) {
      const p = t * hop + i - size / 2;
      const value = p < 0 || p >= samples ? 0 : bits === 32 ? data.readFloatLE(p * 8) : data.readInt16LE(p * 4) / 32768;
      frame[i] = hann[i] * value;
    }
    levels[t] = detect(frame);
  }
  for (let t = 0; t < levels.length; t++) {
    for (let j = 1; j < 4 && t + j < levels.length; j++) levels[t] = Math.max(levels[t], levels[t+j] * (1 - j/4));
    if (t) levels[t] = Math.max(levels[t], levels[t-1] * .72);
    if (levels[t] < .005) levels[t] = 0;
  }
  for (let i = 0; i < samples; i++) {
    const t = Math.floor(i / hop), next = levels[t+1] ?? levels[t];
    mask.writeFloatLE(levels[t] + (next - levels[t]) * ((i % hop) / hop), i * 4);
  }
  return mask;
}

export const speechFilter = "[0:a]asplit=3[dry][sub][wet];[wet]equalizer=f=6800:t=q:w=1.2:g=-2.4[eq];[sub]volume=-1[neg];[eq][neg]amix=inputs=2:normalize=0[diff];[1:a]pan=stereo|c0=c0|c1=c0[control];[diff][control]amultiply[delta];[dry][delta]amix=inputs=2:normalize=0[out]";

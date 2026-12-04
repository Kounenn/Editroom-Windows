import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { BeatAnalysis } from '../src/shared/types';
import { resolveFFmpeg } from './ffmpeg';

/**
 * Computes an in-place radix-2 Cooley-Tukey FFT on real input frame of length N (power of 2)
 * and returns half-spectrum magnitudes [0..N/2-1].
 */
function realFFTMagnitudes(frame: Float32Array, re: Float32Array, im: Float32Array, mag: Float32Array): void {
  const n = frame.length;
  re.set(frame);
  im.fill(0);

  // Bit-reversal permutation
  let j = 0;
  for (let i = 0; i < n; i++) {
    if (i < j) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
    }
    let m = n >> 1;
    while (m >= 1 && j >= m) {
      j -= m;
      m >>= 1;
    }
    j += m;
  }

  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1;
    const step = (-2 * Math.PI) / size;
    const wCos = Math.cos(step);
    const wSin = Math.sin(step);
    for (let i = 0; i < n; i += size) {
      let curCos = 1;
      let curSin = 0;
      for (let k = 0; k < half; k++) {
        const even = i + k;
        const odd = even + half;
        const tRe = curCos * re[odd] - curSin * im[odd];
        const tIm = curCos * im[odd] + curSin * re[odd];
        re[odd] = re[even] - tRe;
        im[odd] = im[even] - tIm;
        re[even] += tRe;
        im[even] += tIm;
        const nextCos = curCos * wCos - curSin * wSin;
        curSin = curCos * wSin + curSin * wCos;
        curCos = nextCos;
      }
    }
  }

  const halfN = n >> 1;
  for (let k = 0; k < halfN; k++) {
    mag[k] = Math.hypot(re[k], im[k]);
  }
}

export function detectBeatsFromMonoPCM(samples: Float32Array, sampleRate = 22050): BeatAnalysis | null {
  const n = 1024;
  const hop = 512;
  if (samples.length <= n * 8 || samples.length <= sampleRate * 4) return null;

  const hann = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (n - 1)));
  }

  const frames = Math.floor((samples.length - n) / hop);
  const half = n >> 1;
  const lowBins = Math.max(2, Math.floor(150 / (sampleRate / n)));
  const prev = new Float32Array(half);
  const flux = new Float32Array(frames);
  const low = new Float32Array(frames);
  const rms = new Float32Array(frames);

  const frame = new Float32Array(n);
  const re = new Float32Array(n);
  const im = new Float32Array(n);
  const mag = new Float32Array(half);

  for (let f = 0; f < frames; f++) {
    const base = f * hop;
    let sumSq = 0;
    for (let i = 0; i < n; i++) {
      const v = samples[base + i] * hann[i];
      frame[i] = v;
      sumSq += v * v;
    }
    rms[f] = Math.sqrt(sumSq / n);
    realFFTMagnitudes(frame, re, im, mag);

    let total = 0;
    let bass = 0;
    for (let k = 1; k < half; k++) {
      const v = Math.log1p(100 * mag[k]);
      const d = v - prev[k];
      if (d > 0) {
        total += d;
        if (k < lowBins) bass += d;
      }
      prev[k] = v;
    }
    flux[f] = total;
    low[f] = bass;
  }

  const fps = sampleRate / hop;
  const detrend = (arr: Float32Array): Float32Array => {
    const r = Math.max(1, Math.floor(fps * 0.25));
    const out = new Float32Array(arr.length);
    const prefix = new Float32Array(arr.length + 1);
    for (let i = 0; i < arr.length; i++) prefix[i + 1] = prefix[i] + arr[i];
    for (let i = 0; i < arr.length; i++) {
      const lo = Math.max(0, i - r);
      const hi = Math.min(arr.length, i + r + 1);
      const mean = (prefix[hi] - prefix[lo]) / (hi - lo);
      out[i] = Math.max(0, arr[i] - mean);
    }
    return out;
  };

  const env = detrend(flux);
  const bassEnv = detrend(low);

  // Tempo estimation via weighted autocorrelation (70..180 BPM)
  let bestBpm = 120;
  let bestScore = -Infinity;
  for (let bpm10 = 700; bpm10 <= 1800; bpm10 += 2) {
    const bpm = bpm10 / 10;
    const lag = (60 / bpm) * fps;
    const l0 = Math.floor(lag);
    const frac = lag - l0;
    let s = 0;
    let count = 0;
    for (let i = 0; i < env.length - l0 - 1; i++) {
      const v = env[i + l0] * (1 - frac) + env[i + l0 + 1] * frac;
      s += env[i] * v;
      count++;
    }
    const octave = Math.log2(bpm / 120);
    const weighted = (s / Math.max(1, count)) * Math.exp((-0.5 * octave * octave) / (0.9 * 0.9));
    if (weighted > bestScore) {
      bestScore = weighted;
      bestBpm = bpm;
    }
  }

  const period = (60 / bestBpm) * fps;
  let envTop = 1e-6;
  let bassTop = 1e-6;
  for (let i = 0; i < env.length; i++) {
    if (env[i] > envTop) envTop = env[i];
    if (bassEnv[i] > bassTop) bassTop = bassEnv[i];
  }
  const pulse = new Float32Array(env.length);
  for (let i = 0; i < env.length; i++) {
    pulse[i] = env[i] / envTop + bassEnv[i] / bassTop;
  }

  let phase = 0;
  let phaseScore = -1;
  for (let p = 0; p < period; p += 0.5) {
    let s = 0;
    for (let t = p; Math.floor(t) < pulse.length; t += period) {
      s += pulse[Math.floor(t)];
    }
    if (s > phaseScore) {
      phaseScore = s;
      phase = p;
    }
  }

  let beatFrames: number[] = [phase];
  let t = phase;
  while (true) {
    const predicted = t + period;
    if (Math.floor(predicted) >= pulse.length - 1) break;
    const lo = Math.max(0, Math.floor(predicted - period * 0.08));
    const hi = Math.min(pulse.length - 1, Math.floor(predicted + period * 0.08));
    let at = predicted;
    let top = 0;
    for (let i = lo; i <= hi; i++) {
      if (pulse[i] > top) {
        top = pulse[i];
        at = i;
      }
    }
    t = top > 0 ? predicted + (at - predicted) * 0.5 : predicted;
    beatFrames.push(t);
  }

  if (beatFrames.length > 8) {
    const k = beatFrames.length;
    const meanI = (k - 1) / 2;
    const meanT = beatFrames.reduce((a, b) => a + b, 0) / k;
    let num = 0;
    let den = 0;
    beatFrames.forEach((b, i) => {
      num += (i - meanI) * (b - meanT);
      den += (i - meanI) * (i - meanI);
    });
    const slope = den > 0 ? num / den : period;
    const intercept = meanT - slope * meanI;
    const fitted = beatFrames.map((_, i) => intercept + slope * i);
    const residual =
      Math.sqrt(beatFrames.reduce((acc, b, i) => acc + (b - fitted[i]) ** 2, 0) / k) / fps;
    if (residual < 0.03) {
      beatFrames = fitted.filter((x) => x >= 0);
    } else {
      beatFrames = beatFrames.map((_, i) => {
        const lo = Math.max(0, i - 1);
        const hi = Math.min(beatFrames.length - 1, i + 1);
        let sum = 0;
        for (let j = lo; j <= hi; j++) sum += beatFrames[j];
        return sum / (hi - lo + 1);
      });
    }
  }

  const bpm =
    beatFrames.length > 1
      ? 60 / ((beatFrames[beatFrames.length - 1] - beatFrames[0]) / (beatFrames.length - 1) / fps)
      : bestBpm;

  let barPhase = 0;
  let barScore = -1;
  for (let m = 0; m < 4; m++) {
    let s = 0;
    beatFrames.forEach((b, i) => {
      if (i % 4 === m) {
        const k = Math.max(0, Math.min(bassEnv.length - 1, Math.round(b)));
        s += bassEnv[k] + 0.25 * env[k];
      }
    });
    if (s > barScore) {
      barScore = s;
      barPhase = m;
    }
  }

  let energy: number[] = [];
  for (let i = 0; i < beatFrames.length; i++) {
    const b = beatFrames[i];
    const lo = Math.max(0, Math.floor(b));
    const hi = Math.min(rms.length, Math.floor(i + 1 < beatFrames.length ? beatFrames[i + 1] : b + period));
    if (hi <= lo) {
      energy.push(0);
      continue;
    }
    let sum = 0;
    for (let j = lo; j < hi; j++) sum += rms[j];
    energy.push(sum / (hi - lo));
  }
  const topE = Math.max(...energy, 0);
  if (topE > 0) energy = energy.map((e) => e / topE);

  const offset = n / 2 / sampleRate;
  const beats = beatFrames.map((b) => Math.round((b / fps + offset) * 1000) / 1000);

  return {
    duration: samples.length / sampleRate,
    bpm: Math.round(bpm * 10) / 10,
    beats,
    barPhase,
    energy,
  };
}

export async function analyzeFileBeats(
  filePath: string,
  cacheDir?: string,
  paths = resolveFFmpeg()
): Promise<BeatAnalysis | null> {
  if (cacheDir) {
    fs.mkdirSync(cacheDir, { recursive: true });
    const stat = fs.statSync(filePath);
    const key = `${path.basename(filePath)}-${stat.size}-${Math.floor(stat.mtimeMs)}.beat.json`;
    const cacheFile = path.join(cacheDir, key);
    if (fs.existsSync(cacheFile)) {
      try {
        return JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
      } catch {
        // ignore stale cache
      }
    }
  }

  const sampleRate = 22050;
  const pcm = await new Promise<Float32Array | null>((resolve) => {
    const proc = spawn(paths.ffmpeg, [
      '-v', 'error',
      '-i', filePath,
      '-vn',
      '-ac', '1',
      '-ar', String(sampleRate),
      '-f', 'f32le',
      'pipe:1',
    ]);
    const chunks: Buffer[] = [];
    proc.stdout.on('data', (c: Buffer) => chunks.push(c));
    proc.on('close', () => {
      const buf = Buffer.concat(chunks);
      if (buf.length < 4096) {
        resolve(null);
        return;
      }
      const aligned = buf.subarray(0, buf.length - (buf.length % 4));
      const f32 = new Float32Array(aligned.buffer, aligned.byteOffset, aligned.byteLength / 4);
      resolve(f32);
    });
    proc.on('error', () => resolve(null));
  });

  if (!pcm) return null;
  const result = detectBeatsFromMonoPCM(pcm, sampleRate);
  if (result && cacheDir) {
    const stat = fs.statSync(filePath);
    const key = `${path.basename(filePath)}-${stat.size}-${Math.floor(stat.mtimeMs)}.beat.json`;
    fs.writeFileSync(path.join(cacheDir, key), JSON.stringify(result), 'utf8');
  }
  return result;
}

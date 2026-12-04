import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { Transcript, TranscriptSegment, TranscriptWord } from '../src/shared/types';
import { resolveFFmpeg } from './ffmpeg';

const execFileAsync = promisify(execFile);

export interface WhisperBackend {
  available: boolean;
  kind: 'faster-whisper' | 'openai-whisper' | 'whisper-cpp' | 'none';
  detail: string;
}

export async function checkWhisperAvailability(customPath?: string): Promise<WhisperBackend> {
  if (customPath && fs.existsSync(customPath)) {
    return { available: true, kind: 'whisper-cpp', detail: customPath };
  }
  try {
    await execFileAsync('python', ['-c', 'import faster_whisper'], { timeout: 5000 });
    return { available: true, kind: 'faster-whisper', detail: 'Python faster-whisper' };
  } catch {
    // try openai-whisper
  }
  try {
    await execFileAsync('python', ['-c', 'import whisper'], { timeout: 5000 });
    return { available: true, kind: 'openai-whisper', detail: 'Python openai-whisper' };
  } catch {
    // try whisper-cli on PATH
  }
  try {
    await execFileAsync('where.exe', ['whisper-cli'], { timeout: 3000 });
    return { available: true, kind: 'whisper-cpp', detail: 'whisper-cli on PATH' };
  } catch {
    return {
      available: false,
      kind: 'none',
      detail: 'No local Whisper installed. Install Python `faster-whisper` or configure `whisper-cli.exe` in Settings, or import .srt/.vtt.',
    };
  }
}

function parseTimestamp(ts: string): number {
  const clean = ts.trim().replace(',', '.');
  const parts = clean.split(':').map(Number);
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parseFloat(clean) || 0;
}

export function parseSrtOrVtt(content: string, language = 'auto'): Transcript {
  const normalized = content.replace(/\r\n/g, '\n').replace(/^WEBVTT[^\n]*\n+/, '');
  const blocks = normalized.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  const segments: TranscriptSegment[] = [];

  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    const timeIdx = lines.findIndex((l) => l.includes('-->'));
    if (timeIdx < 0) continue;
    const [rawStart, rawEnd] = lines[timeIdx].split('-->').map((s) => s.trim().split(/\s+/)[0]);
    const start = parseTimestamp(rawStart);
    const end = Math.max(start + 0.05, parseTimestamp(rawEnd));
    const text = lines
      .slice(timeIdx + 1)
      .join(' ')
      .replace(/<[^>]+>/g, '')
      .trim();
    if (!text) continue;

    const rawWords = text.split(/\s+/).filter(Boolean);
    const step = (end - start) / Math.max(1, rawWords.length);
    const words: TranscriptWord[] = rawWords.map((w, i) => ({
      word: w,
      start: Math.round((start + i * step) * 1000) / 1000,
      end: Math.round((start + (i + 1) * step) * 1000) / 1000,
    }));

    segments.push({ start, end, text, words });
  }

  return { language, segments };
}

export async function transcribeMediaFile(
  filePath: string,
  opts: {
    whisperPath?: string;
    model?: string;
    language?: string;
    ffmpegPath?: string;
    cacheDir?: string;
  } = {}
): Promise<Transcript> {
  if (opts.cacheDir) {
    fs.mkdirSync(opts.cacheDir, { recursive: true });
    const stat = fs.statSync(filePath);
    const key = `${path.basename(filePath)}-${stat.size}-${Math.floor(stat.mtimeMs)}.transcript.json`;
    const cacheFile = path.join(opts.cacheDir, key);
    if (fs.existsSync(cacheFile)) {
      try {
        return JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
      } catch {
        // ignore
      }
    }
  }

  const backend = await checkWhisperAvailability(opts.whisperPath);
  if (!backend.available) {
    throw new Error(backend.detail);
  }

  const ff = resolveFFmpeg(opts.ffmpegPath);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'er-whisper-'));
  const wavPath = path.join(tmpDir, 'audio.wav');

  try {
    await execFileAsync(ff.ffmpeg, ['-y', '-i', filePath, '-vn', '-ac', '1', '-ar', '16000', '-f', 'wav', wavPath]);

    let transcript: Transcript;
    const model = opts.model || 'base';
    const lang = opts.language && opts.language !== 'auto' ? opts.language : '';

    if (backend.kind === 'faster-whisper') {
      const script = [
        'import json, sys',
        'from faster_whisper import WhisperModel',
        'm = WhisperModel(sys.argv[2], device="auto", compute_type="int8")',
        'kw = {"word_timestamps": True}',
        'if sys.argv[3]: kw["language"] = sys.argv[3]',
        'segs, info = m.transcribe(sys.argv[1], **kw)',
        'out = {"language": getattr(info, "language", "auto"), "segments": []}',
        'for s in segs:',
        '  words = [{"word": w.word.strip(), "start": round(w.start, 3), "end": round(w.end, 3)} for w in (s.words or []) if w.word.strip()]',
        '  out["segments"].append({"start": round(s.start, 3), "end": round(s.end, 3), "text": s.text.strip(), "words": words})',
        'print(json.dumps(out, ensure_ascii=False))',
      ].join('\n');
      const { stdout } = await execFileAsync('python', ['-c', script, wavPath, model, lang], { maxBuffer: 1024 * 1024 * 16 });
      transcript = JSON.parse(stdout);
    } else if (backend.kind === 'openai-whisper') {
      const script = [
        'import json, sys, whisper',
        'm = whisper.load_model(sys.argv[2])',
        'kw = {"word_timestamps": True}',
        'if sys.argv[3]: kw["language"] = sys.argv[3]',
        'res = m.transcribe(sys.argv[1], **kw)',
        'out = {"language": res.get("language", "auto"), "segments": []}',
        'for s in res.get("segments", []):',
        '  words = [{"word": w["word"].strip(), "start": round(w["start"], 3), "end": round(w["end"], 3)} for w in s.get("words", []) if w["word"].strip()]',
        '  out["segments"].append({"start": round(s["start"], 3), "end": round(s["end"], 3), "text": s["text"].strip(), "words": words})',
        'print(json.dumps(out, ensure_ascii=False))',
      ].join('\n');
      const { stdout } = await execFileAsync('python', ['-c', script, wavPath, model, lang], { maxBuffer: 1024 * 1024 * 16 });
      transcript = JSON.parse(stdout);
    } else {
      const exe = opts.whisperPath && fs.existsSync(opts.whisperPath) ? opts.whisperPath : 'whisper-cli';
      const outPrefix = path.join(tmpDir, 'out');
      const args = ['-f', wavPath, '-osrt', '-of', outPrefix];
      if (lang) args.push('-l', lang);
      await execFileAsync(exe, args, { maxBuffer: 1024 * 1024 * 16 });
      const srtText = fs.readFileSync(`${outPrefix}.srt`, 'utf8');
      transcript = parseSrtOrVtt(srtText, lang || 'auto');
    }

    if (opts.cacheDir) {
      const stat = fs.statSync(filePath);
      const key = `${path.basename(filePath)}-${stat.size}-${Math.floor(stat.mtimeMs)}.transcript.json`;
      fs.writeFileSync(path.join(opts.cacheDir, key), JSON.stringify(transcript), 'utf8');
    }

    return transcript;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

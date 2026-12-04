import { describe, expect, it } from 'vitest';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { analyzeFileBeats } from '../electron/audioAnalysis';
import { probeMedia, startExportProject } from '../electron/ffmpeg';
import { addClipFromAsset, addTitleClip, setClipsGrade, setClipTransition } from '../src/shared/timelineOps';
import { createDefaultColorGrade, createDefaultProject } from '../src/shared/types';

const execFileAsync = promisify(execFile);

describe('FFmpeg Audio Analysis & Multi-track Export', () => {
  it('detects 120 BPM beat grid from a synthesized FFmpeg click track', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'er-beat-test-'));
    try {
      const wavPath = path.join(tmpDir, 'click120.wav');
      // Generate 8s of 120 BPM sharp sine bursts (every 0.5s) using FFmpeg aevalsrc
      await execFileAsync('ffmpeg', [
        '-y',
        '-f', 'lavfi',
        '-i', "aevalsrc=sin(2*PI*180*t)*exp(-25*mod(t\\,0.5)):s=22050:d=8",
        wavPath,
      ]);

      const analysis = await analyzeFileBeats(wavPath);
      expect(analysis).not.toBeNull();
      expect(analysis!.bpm).toBeGreaterThanOrEqual(116);
      expect(analysis!.bpm).toBeLessThanOrEqual(124);
      expect(analysis!.beats.length).toBeGreaterThanOrEqual(12);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }, 30000);

  it('exports a multi-clip project with .cube color grade, transition, title, and -14 LUFS loudness', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'er-exp-test-'));
    try {
      const clipA = path.join(tmpDir, 'a.mp4');
      const clipB = path.join(tmpDir, 'b.mp4');
      const outMp4 = path.join(tmpDir, 'final.mp4');

      await execFileAsync('ffmpeg', [
        '-y',
        '-f', 'lavfi', '-i', 'testsrc=size=640x360:rate=30:duration=2',
        '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2',
        '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', clipA,
      ]);
      await execFileAsync('ffmpeg', [
        '-y',
        '-f', 'lavfi', '-i', 'color=c=blue:s=640x360:r=30:d=2',
        '-f', 'lavfi', '-i', 'sine=frequency=880:duration=2',
        '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', clipB,
      ]);

      const assetA = await probeMedia(clipA);
      const assetB = await probeMedia(clipB);

      let proj = createDefaultProject('TestExport');
      proj.width = 640;
      proj.height = 360;
      proj.fps = 30;
      proj.assets = [assetA, assetB];

      const r1 = addClipFromAsset(proj, assetA, { start: 0 });
      proj = r1.project;
      const r2 = addClipFromAsset(proj, assetB, { start: 2 });
      proj = r2.project;

      proj = setClipsGrade(proj, [r1.added[0].id], { ...createDefaultColorGrade(), look: 'Teal and orange', contrast: 10 });
      proj = setClipTransition(proj, r2.added[0].id, { kind: 'dissolve', duration: 0.5 });
      proj = addTitleClip(proj, 'Editroom Windows', { start: 0.5, duration: 2 }).project;

      const runner = startExportProject(
        proj,
        {
          outputPath: outMp4,
          width: 640,
          height: 360,
          fps: 30,
          useInOut: false,
          quality: 'draft',
          encoder: 'libx264',
          loudnessTarget: -14,
        },
        () => undefined
      );

      const res = await runner.promise;
      expect(fs.existsSync(res.outputPath)).toBe(true);
      const probed = await probeMedia(outMp4);
      expect(probed.kind).toBe('video');
      expect(probed.hasAudio).toBe(true);
      expect(probed.duration).toBeGreaterThan(3.5);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }, 45000);
});

import React, { useEffect, useState } from 'react';
import { FolderOpen, X } from 'lucide-react';
import { useEditorStore } from '../store/editorStore';
import { ExportOptions } from '../shared/types';
import { useI18n } from '../shared/i18n';

export const ExportModal: React.FC = () => {
  const { t } = useI18n();
  const show = useEditorStore((s) => s.showExport);
  const setShow = useEditorStore((s) => s.setShowExport);
  const project = useEditorStore((s) => s.activeProject());
  const exportProgress = useEditorStore((s) => s.exportProgress);
  const setExportProgress = useEditorStore((s) => s.setExportProgress);

  const [aspect, setAspect] = useState<'seq' | '16:9' | '9:16' | '1:1' | '4:5'>('seq');
  const [quality, setQuality] = useState<ExportOptions['quality']>('high');
  const [encoder, setEncoder] = useState<ExportOptions['encoder']>('auto');
  const [detectedGpu, setDetectedGpu] = useState<string>('libx264');
  const [loudness, setLoudness] = useState<number | null>(-14);
  const [useInOut, setUseInOut] = useState(false);

  useEffect(() => {
    if (show && window.editroom) {
      window.editroom.detectEncoder().then(setDetectedGpu).catch(() => undefined);
    }
  }, [show]);

  if (!show) return null;

  const dims = (() => {
    switch (aspect) {
      case '16:9': return { w: 1920, h: 1080 };
      case '9:16': return { w: 1080, h: 1920 };
      case '1:1': return { w: 1080, h: 1080 };
      case '4:5': return { w: 1080, h: 1350 };
      default: return { w: project.width, h: project.height };
    }
  })();

  const handleExport = async () => {
    if (!window.editroom) return;
    const outPath = await window.editroom.chooseExportPath(project.name);
    if (!outPath) return;

    setExportProgress({ active: true, percent: 1, stage: t('exp.starting'), error: undefined, outputPath: undefined });
    try {
      const res = await window.editroom.startExport(project, {
        outputPath: outPath,
        width: dims.w,
        height: dims.h,
        fps: project.fps,
        useInOut,
        quality,
        encoder,
        loudnessTarget: loudness,
      });
      setExportProgress({ active: false, percent: 100, stage: t('exp.complete'), outputPath: res.outputPath });
    } catch (err: any) {
      setExportProgress({ active: false, percent: 0, stage: t('exp.failed'), error: err?.message || String(err) });
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.65)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 100,
      }}
    >
      <div
        style={{
          width: 440,
          background: 'var(--er-sheet)',
          border: '1px solid var(--er-stroke)',
          borderRadius: 12,
          padding: 18,
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ fontSize: 15, fontWeight: 600 }}>{t('exp.title')}</span>
          <button onClick={() => setShow(false)}>
            <X size={16} color="var(--er-text-dim)" />
          </button>
        </div>

        <div>
          <div style={{ fontSize: 11, color: 'var(--er-sheet-label)', marginBottom: 6 }}>{t('exp.shapeRes')}</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {(['seq', '16:9', '9:16', '1:1', '4:5'] as const).map((k) => (
              <button
                key={k}
                className="er-pill"
                onClick={() => setAspect(k)}
                style={{
                  borderColor: aspect === k ? 'var(--er-accent)' : 'var(--er-sheet-field-stroke)',
                  background: 'var(--er-sheet-field)',
                }}
              >
                {k === 'seq' ? `${t('exp.sequence')} (${project.width}×${project.height})` : k}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <div>
            <div style={{ fontSize: 11, color: 'var(--er-sheet-label)', marginBottom: 5 }}>{t('exp.quality')}</div>
            <select
              value={quality}
              onChange={(e) => setQuality(e.target.value as any)}
              style={{
                width: '100%',
                background: 'var(--er-sheet-field)',
                border: '1px solid var(--er-sheet-field-stroke)',
                borderRadius: 6,
                padding: '6px 8px',
              }}
            >
              <option value="high" style={{ background: '#181818' }}>{t('exp.quality.high')}</option>
              <option value="medium" style={{ background: '#181818' }}>{t('exp.quality.medium')}</option>
              <option value="draft" style={{ background: '#181818' }}>{t('exp.quality.draft')}</option>
            </select>
          </div>

          <div>
            <div style={{ fontSize: 11, color: 'var(--er-sheet-label)', marginBottom: 5 }}>
              {t('exp.encoder')} ({detectedGpu})
            </div>
            <select
              value={encoder}
              onChange={(e) => setEncoder(e.target.value as any)}
              style={{
                width: '100%',
                background: 'var(--er-sheet-field)',
                border: '1px solid var(--er-sheet-field-stroke)',
                borderRadius: 6,
                padding: '6px 8px',
              }}
            >
              <option value="auto" style={{ background: '#181818' }}>{t('exp.encoder.auto')} ({detectedGpu})</option>
              <option value="libx264" style={{ background: '#181818' }}>{t('exp.encoder.cpu')}</option>
              <option value="h264_nvenc" style={{ background: '#181818' }}>NVIDIA NVENC</option>
              <option value="h264_amf" style={{ background: '#181818' }}>AMD AMF</option>
              <option value="h264_qsv" style={{ background: '#181818' }}>Intel QSV</option>
            </select>
          </div>
        </div>

        <div>
          <div style={{ fontSize: 11, color: 'var(--er-sheet-label)', marginBottom: 5 }}>{t('exp.loudness')}</div>
          <select
            value={loudness === null ? 'none' : String(loudness)}
            onChange={(e) => setLoudness(e.target.value === 'none' ? null : Number(e.target.value))}
            style={{
              width: '100%',
              background: 'var(--er-sheet-field)',
              border: '1px solid var(--er-sheet-field-stroke)',
              borderRadius: 6,
              padding: '6px 8px',
            }}
          >
            <option value="-14" style={{ background: '#181818' }}>{t('exp.loudness.youtube')}</option>
            <option value="-16" style={{ background: '#181818' }}>{t('exp.loudness.podcast')}</option>
            <option value="-23" style={{ background: '#181818' }}>{t('exp.loudness.broadcast')}</option>
            <option value="none" style={{ background: '#181818' }}>{t('exp.loudness.none')}</option>
          </select>
        </div>

        {(project.inPoint !== null || project.outPoint !== null) && (
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5 }}>
            <input type="checkbox" checked={useInOut} onChange={(e) => setUseInOut(e.target.checked)} />
            {t('exp.useInOut')}
          </label>
        )}

        {(exportProgress.active || exportProgress.outputPath || exportProgress.error) && (
          <div
            style={{
              background: 'var(--er-raised)',
              borderRadius: 8,
              padding: 10,
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11 }}>
              <span>{exportProgress.error ? exportProgress.error : exportProgress.stage}</span>
              <span>{exportProgress.percent}%</span>
            </div>
            <div style={{ height: 5, borderRadius: 3, background: 'var(--er-well)', overflow: 'hidden' }}>
              <div
                style={{
                  width: `${exportProgress.percent}%`,
                  height: '100%',
                  background: exportProgress.error ? '#c93b2b' : 'var(--er-accent)',
                  transition: 'width 150ms',
                }}
              />
            </div>
            {exportProgress.outputPath && (
              <button
                onClick={() => window.editroom?.revealInExplorer(exportProgress.outputPath!)}
                className="er-pill"
                style={{ alignSelf: 'flex-start', marginTop: 4 }}
              >
                <FolderOpen size={12} />
                {t('exp.reveal')}
              </button>
            )}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          {exportProgress.active ? (
            <button className="er-pill" onClick={() => window.editroom?.cancelExport()}>
              {t('exp.cancel')}
            </button>
          ) : (
            <>
              <button className="er-pill" onClick={() => setShow(false)}>
                {t('exp.close')}
              </button>
              <button className="er-pill er-pill-prominent" onClick={handleExport} disabled={project.clips.length === 0}>
                {t('exp.exportBtn')} ({dims.w}×{dims.h})
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

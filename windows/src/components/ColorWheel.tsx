import React, { useEffect, useRef } from 'react';
import { WheelPoint } from '../shared/types';

interface ColorWheelProps {
  label: string;
  value: WheelPoint;
  level: number;
  onChange: (wp: WheelPoint) => void;
  onLevelChange: (lvl: number) => void;
}

export const ColorWheel: React.FC<ColorWheelProps> = ({
  label,
  value,
  level,
  onChange,
  onLevelChange,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const size = 76;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const r = size / 2;
    const img = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = (x - r) / (r - 2);
        const dy = (y - r) / (r - 2);
        const dist = Math.hypot(dx, dy);
        const idx = (y * size + x) * 4;
        if (dist > 1) {
          img.data[idx + 3] = 0;
          continue;
        }
        const a = Math.atan2(dy, dx);
        const third = (2 * Math.PI) / 3;
        const cr = 0.5 + 0.5 * Math.cos(a) * dist;
        const cg = 0.5 + 0.5 * Math.cos(a - third) * dist;
        const cb = 0.5 + 0.5 * Math.cos(a + third) * dist;
        img.data[idx] = Math.round(cr * 220 + 25);
        img.data[idx + 1] = Math.round(cg * 220 + 25);
        img.data[idx + 2] = Math.round(cb * 220 + 25);
        img.data[idx + 3] = 235;
      }
    }
    ctx.putImageData(img, 0, 0);
  }, []);

  const handlePointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const r = rect.width / 2;
    let dx = (e.clientX - rect.left - r) / (r - 4);
    let dy = (e.clientY - rect.top - r) / (r - 4);
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    }
    onChange({ x: Math.round(dx * 1000) / 1000, y: Math.round(dy * 1000) / 1000 });
  };

  const dotX = (size / 2) + value.x * (size / 2 - 5);
  const dotY = (size / 2) + value.y * (size / 2 - 5);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
      <span style={{ fontSize: 10.5, color: 'var(--er-text-dim)' }}>{label}</span>
      <div style={{ position: 'relative', width: size, height: size }}>
        <canvas
          ref={canvasRef}
          width={size}
          height={size}
          onDoubleClick={() => onChange({ x: 0, y: 0 })}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            handlePointer(e);
          }}
          onPointerMove={(e) => {
            if (e.buttons === 1) handlePointer(e);
          }}
          style={{
            width: size,
            height: size,
            borderRadius: '50%',
            border: '1px solid var(--er-stroke)',
            cursor: 'crosshair',
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: dotX - 4,
            top: dotY - 4,
            width: 8,
            height: 8,
            borderRadius: '50%',
            border: '1.5px solid #fff',
            boxShadow: '0 0 3px rgba(0,0,0,0.9)',
            pointerEvents: 'none',
          }}
        />
      </div>
      <input
        type="range"
        min={-100}
        max={100}
        value={level}
        onChange={(e) => onLevelChange(Number(e.target.value))}
        onDoubleClick={() => onLevelChange(0)}
        className="er-range"
        style={{ width: size }}
        title={`${label} Level: ${level}`}
      />
    </div>
  );
};

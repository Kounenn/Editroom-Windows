import { describe, expect, it } from 'vitest';
import {
  BUILT_IN_LOOKS,
  GRADE_CUBE_DIMENSION,
  bakeGradeCube,
  isGradeNeutral,
  parseCubeLUT,
  sampleCubeLUT,
  serializeCubeLUT,
} from '../src/shared/colorMath';
import { createDefaultColorGrade } from '../src/shared/types';

describe('colorMath', () => {
  it('treats default grade as neutral', () => {
    const def = createDefaultColorGrade();
    expect(isGradeNeutral(def)).toBe(true);
    expect(bakeGradeCube(def)).toBeNull();
  });

  it('bakes and serializes built-in looks into valid 32^3 .cube LUTs', () => {
    for (const look of BUILT_IN_LOOKS) {
      const grade = { ...createDefaultColorGrade(), look: look.name };
      const baked = bakeGradeCube(grade);
      expect(baked).not.toBeNull();
      expect(baked!.length).toBe(GRADE_CUBE_DIMENSION ** 3 * 4);

      const cubeText = serializeCubeLUT(grade);
      expect(cubeText).toContain('LUT_3D_SIZE 32');
      const parsed = parseCubeLUT(cubeText!);
      expect(parsed).not.toBeNull();
      expect(parsed!.size).toBe(32);

      const mid = sampleCubeLUT(parsed!, [0.5, 0.5, 0.5]);
      expect(mid[0]).toBeGreaterThanOrEqual(0);
      expect(mid[0]).toBeLessThanOrEqual(1);
    }
  });

  it('parses custom .cube files with comments and blank lines', () => {
    const sample = `
      # Comment
      TITLE "Test"
      LUT_3D_SIZE 2

      0.0 0.0 0.0
      1.0 0.0 0.0
      0.0 1.0 0.0
      1.0 1.0 0.0
      0.0 0.0 1.0
      1.0 0.0 1.0
      0.0 1.0 1.0
      1.0 1.0 1.0
    `;
    const lut = parseCubeLUT(sample);
    expect(lut).not.toBeNull();
    expect(sampleCubeLUT(lut!, [0.5, 0.25, 0.75])).toEqual([0.5, 0.25, 0.75]);
  });
});

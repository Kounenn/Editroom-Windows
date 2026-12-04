import { describe, expect, it } from 'vitest';
import { TRANSLATIONS, t } from '../src/shared/i18n';

describe('i18n', () => {
  it('has identical key coverage between zh-CN and en', () => {
    const zhKeys = Object.keys(TRANSLATIONS['zh-CN']).sort();
    const enKeys = Object.keys(TRANSLATIONS.en).sort();
    expect(zhKeys).toEqual(enKeys);
    expect(t('zh-CN', 'set.uiLanguage')).toBe('界面语言');
    expect(t('en', 'set.uiLanguage')).toBe('Interface Language');
  });
});

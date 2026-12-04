import { ThemeName } from './types';

export interface Palette {
  bg: string;
  panel: string;
  lane: string;
  laneAlt: string;
  raised: string;
  field: string;
  ink: string;
  stroke: string;
  hover: string;
  text: string;
  textDim: string;
  textFaint: string;
  onText: string;
  accent: string;
  video: string;
  audio: string;
  textClip: string;
  clipStroke: string;
  offline: string;
  selection: string;
  hint: string;
  well: string;
  control: string;
  button: string;
  buttonHover: string;
  transport: string;
  outline: string;
  meterLow: string;
  chip: string;
  sheet: string;
  sheetField: string;
  sheetFieldHover: string;
  sheetFieldStroke: string;
  sheetLabel: string;
}

export const PALETTES: Record<ThemeName, Palette> = {
  dark: {
    bg: '#0A0A0A',
    panel: '#111111',
    lane: '#0D0D0D',
    laneAlt: '#0A0A0A',
    raised: '#1A1A1A',
    field: '#181818',
    ink: '#FFFFFF',
    stroke: 'rgba(255, 255, 255, 0.085)',
    hover: 'rgba(255, 255, 255, 0.07)',
    text: '#F2F2F0',
    textDim: '#9A9A96',
    textFaint: '#5C5C59',
    onText: '#0A0A0A',
    accent: '#FF4A1C',
    video: '#1E1E1E',
    audio: '#151515',
    textClip: '#1B1B1B',
    clipStroke: '#2C2C2C',
    offline: '#5A1F1F',
    selection: '#FFFFFF',
    hint: '#3E3E3C',
    well: '#262626',
    control: '#3A3A3A',
    button: '#242424',
    buttonHover: '#2E2E2E',
    transport: '#161616',
    outline: '#2C2C2C',
    meterLow: '#D9D9D6',
    chip: '#C9C9C5',
    sheet: '#141414',
    sheetField: '#1E1E1E',
    sheetFieldHover: '#262626',
    sheetFieldStroke: '#2E2E2E',
    sheetLabel: '#A8A8A4',
  },
  grey: {
    bg: '#1C1C1C',
    panel: '#232323',
    lane: '#1F1F1F',
    laneAlt: '#1C1C1C',
    raised: '#2D2D2D',
    field: '#2A2A2A',
    ink: '#FFFFFF',
    stroke: 'rgba(255, 255, 255, 0.09)',
    hover: 'rgba(255, 255, 255, 0.07)',
    text: '#F2F2F0',
    textDim: '#A6A6A2',
    textFaint: '#6F6F6C',
    onText: '#1C1C1C',
    accent: '#FF4A1C',
    video: '#333333',
    audio: '#2A2A2A',
    textClip: '#303030',
    clipStroke: '#444444',
    offline: '#6A2A2A',
    selection: '#FFFFFF',
    hint: '#585856',
    well: '#383838',
    control: '#4C4C4C',
    button: '#363636',
    buttonHover: '#404040',
    transport: '#2A2A2A',
    outline: '#444444',
    meterLow: '#D9D9D6',
    chip: '#CFCFCB',
    sheet: '#262626',
    sheetField: '#303030',
    sheetFieldHover: '#383838',
    sheetFieldStroke: '#424242',
    sheetLabel: '#AEAEAA',
  },
  amber: {
    bg: '#100B06',
    panel: '#18120A',
    lane: '#130E08',
    laneAlt: '#100B06',
    raised: '#261C10',
    field: '#22190E',
    ink: '#FFE8CC',
    stroke: 'rgba(255, 232, 204, 0.09)',
    hover: 'rgba(255, 232, 204, 0.075)',
    text: '#F7E7CF',
    textDim: '#B39B7C',
    textFaint: '#76634C',
    onText: '#140E07',
    accent: '#FFA43A',
    video: '#2E2316',
    audio: '#21180D',
    textClip: '#2A1F13',
    clipStroke: '#45341F',
    offline: '#5E2414',
    selection: '#FFE8CC',
    hint: '#5A4830',
    well: '#352816',
    control: '#523F27',
    button: '#33261A',
    buttonHover: '#403021',
    transport: '#21190F',
    outline: '#3E3022',
    meterLow: '#E6D6BD',
    chip: '#D8C6AA',
    sheet: '#1A140C',
    sheetField: '#261D13',
    sheetFieldHover: '#30251A',
    sheetFieldStroke: '#3A2D1F',
    sheetLabel: '#B8A182',
  },
  light: {
    bg: '#E3E3E0',
    panel: '#F4F4F2',
    lane: '#EAEAE7',
    laneAlt: '#E3E3E0',
    raised: '#FFFFFF',
    field: '#FFFFFF',
    ink: '#000000',
    stroke: 'rgba(0, 0, 0, 0.11)',
    hover: 'rgba(0, 0, 0, 0.055)',
    text: '#1C1C1B',
    textDim: '#5F5F5B',
    textFaint: '#98988F',
    onText: '#FFFFFF',
    accent: '#F0451A',
    video: '#6A6A67',
    audio: '#73736F',
    textClip: '#6A6A67',
    clipStroke: '#5A5A57',
    offline: '#9A3A30',
    selection: '#1C1C1B',
    hint: '#9E9E99',
    well: '#D5D5D1',
    control: '#C6C6C1',
    button: '#E4E4E1',
    buttonHover: '#DADAD6',
    transport: '#E6E6E3',
    outline: '#C4C4BF',
    meterLow: '#8C8C87',
    chip: '#3A3A38',
    sheet: '#F4F4F2',
    sheetField: '#FFFFFF',
    sheetFieldHover: '#F8F8F6',
    sheetFieldStroke: '#D3D3CE',
    sheetLabel: '#5F5F5B',
  },
};

export function applyThemeToDocument(theme: ThemeName): void {
  if (typeof document === 'undefined') return;
  const p = PALETTES[theme] ?? PALETTES.dark;
  const root = document.documentElement;
  for (const [k, v] of Object.entries(p)) {
    const cssVar = `--er-${k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase())}`;
    root.style.setProperty(cssVar, v);
  }
  root.dataset.theme = theme;
}

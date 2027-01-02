export type ScriptureBackgroundCategory =
  | 'tous'
  | 'culte'
  | 'louange'
  | 'ciel'
  | 'nature'
  | 'broadcast';

export type ScriptureBackgroundPattern =
  | 'none'
  | 'rays'
  | 'stars'
  | 'grid'
  | 'bokeh'
  | 'vignette'
  | 'cross';

export interface ScriptureBackgroundPreset {
  id: string;
  label: string;
  category: Exclude<ScriptureBackgroundCategory, 'tous'>;
  colors: string[];
  angle: number; // degrees
  pattern: ScriptureBackgroundPattern;
  accentSuggestion: string;
  cssGradient: string;
}

export const SCRIPTURE_BACKGROUND_CATEGORIES: Array<{
  id: ScriptureBackgroundCategory;
  label: string;
}> = [
  { id: 'tous', label: 'Tous' },
  { id: 'culte', label: 'Culte' },
  { id: 'louange', label: 'Louange' },
  { id: 'ciel', label: 'Ciel' },
  { id: 'nature', label: 'Nature' },
  { id: 'broadcast', label: 'TV / Pro' },
];

export const SCRIPTURE_BACKGROUNDS: ScriptureBackgroundPreset[] = [
  // Transparent (Live video behind text)
  {
    id: 'transparent',
    label: 'Transparent (Vidéo)',
    category: 'broadcast',
    colors: ['#0A0E16', '#0A0E16'],
    angle: 135,
    pattern: 'none',
    accentSuggestion: '#22C55E',
    cssGradient:
      'repeating-conic-gradient(#1f2937 0% 25%, #111827 0% 50%) 50% / 12px 12px',
  },

  // Culte & Classiques (4)
  {
    id: 'obsidian',
    label: 'Nuit obsidienne',
    category: 'culte',
    colors: ['#07090F', '#111827', '#05070B'],
    angle: 145,
    pattern: 'vignette',
    accentSuggestion: '#3B82F6',
    cssGradient: 'linear-gradient(145deg, #07090F 0%, #111827 50%, #05070B 100%)',
  },
  {
    id: 'midnight-blue',
    label: 'Bleu minuit',
    category: 'culte',
    colors: ['#060D24', '#0F2557', '#050B1C'],
    angle: 135,
    pattern: 'stars',
    accentSuggestion: '#60A5FA',
    cssGradient: 'linear-gradient(135deg, #060D24 0%, #0F2557 52%, #050B1C 100%)',
  },
  {
    id: 'royal-gold',
    label: 'Or royal église',
    category: 'culte',
    colors: ['#160E03', '#3D280A', '#0D0802'],
    angle: 135,
    pattern: 'rays',
    accentSuggestion: '#F59E0B',
    cssGradient: 'linear-gradient(135deg, #160E03 0%, #3D280A 50%, #0D0802 100%)',
  },
  {
    id: 'sanctuary-cross',
    label: 'Sanctuaire sacré',
    category: 'culte',
    colors: ['#0E0B1A', '#261B3F', '#0B0914'],
    angle: 180,
    pattern: 'cross',
    accentSuggestion: '#FACC15',
    cssGradient: 'linear-gradient(180deg, #0E0B1A 0%, #261B3F 52%, #0B0914 100%)',
  },

  // Louange & Scène (5)
  {
    id: 'worship-violet',
    label: 'Louange violette',
    category: 'louange',
    colors: ['#12062A', '#3B0F7A', '#0A0D1E'],
    angle: 135,
    pattern: 'bokeh',
    accentSuggestion: '#C084FC',
    cssGradient: 'linear-gradient(135deg, #12062A 0%, #3B0F7A 50%, #0A0D1E 100%)',
  },
  {
    id: 'magenta-aura',
    label: 'Aura magenta',
    category: 'louange',
    colors: ['#220620', '#6B134C', '#11061A'],
    angle: 125,
    pattern: 'bokeh',
    accentSuggestion: '#F472B6',
    cssGradient: 'linear-gradient(125deg, #220620 0%, #6B134C 50%, #11061A 100%)',
  },
  {
    id: 'concert-indigo',
    label: 'Scène indigo',
    category: 'louange',
    colors: ['#090B2B', '#1E2A78', '#091B3A'],
    angle: 150,
    pattern: 'rays',
    accentSuggestion: '#38BDF8',
    cssGradient: 'linear-gradient(150deg, #090B2B 0%, #1E2A78 52%, #091B3A 100%)',
  },
  {
    id: 'amber-glow',
    label: 'Lumière ambre',
    category: 'louange',
    colors: ['#1C0C04', '#7C320D', '#140804'],
    angle: 135,
    pattern: 'bokeh',
    accentSuggestion: '#FBBF24',
    cssGradient: 'linear-gradient(135deg, #1C0C04 0%, #7C320D 52%, #140804 100%)',
  },
  {
    id: 'crimson-velvet',
    label: 'Velours pourpre',
    category: 'louange',
    colors: ['#1D0609', '#5E1120', '#0F0407'],
    angle: 140,
    pattern: 'vignette',
    accentSuggestion: '#FB7185',
    cssGradient: 'linear-gradient(140deg, #1D0609 0%, #5E1120 50%, #0F0407 100%)',
  },

  // Ciel & Lumière (5)
  {
    id: 'dawn-sky',
    label: 'Aube dorée',
    category: 'ciel',
    colors: ['#141B36', '#4E3156', '#B46939'],
    angle: 170,
    pattern: 'rays',
    accentSuggestion: '#FDE047',
    cssGradient: 'linear-gradient(170deg, #141B36 0%, #4E3156 55%, #B46939 100%)',
  },
  {
    id: 'heaven-clouds',
    label: 'Ciel céleste',
    category: 'ciel',
    colors: ['#0B284E', '#1E5B9A', '#0D335B'],
    angle: 165,
    pattern: 'bokeh',
    accentSuggestion: '#7DD3FC',
    cssGradient: 'linear-gradient(165deg, #0B284E 0%, #1E5B9A 50%, #0D335B 100%)',
  },
  {
    id: 'sunset-horizon',
    label: 'Coucher de soleil',
    category: 'ciel',
    colors: ['#1B102E', '#7D2847', '#C25B28'],
    angle: 175,
    pattern: 'vignette',
    accentSuggestion: '#FDBA74',
    cssGradient: 'linear-gradient(175deg, #1B102E 0%, #7D2847 52%, #C25B28 100%)',
  },
  {
    id: 'aurora-night',
    label: 'Aurore boréale',
    category: 'ciel',
    colors: ['#04131D', '#0D4A4E', '#1F2A60'],
    angle: 125,
    pattern: 'stars',
    accentSuggestion: '#2DD4BF',
    cssGradient: 'linear-gradient(125deg, #04131D 0%, #0D4A4E 50%, #1F2A60 100%)',
  },
  {
    id: 'golden-rays',
    label: 'Rayons divins',
    category: 'ciel',
    colors: ['#171108', '#523A12', '#1B1408'],
    angle: 180,
    pattern: 'rays',
    accentSuggestion: '#FDE047',
    cssGradient: 'linear-gradient(180deg, #171108 0%, #523A12 45%, #1B1408 100%)',
  },

  // Nature & Paix (5)
  {
    id: 'emerald-forest',
    label: 'Forêt émeraude',
    category: 'nature',
    colors: ['#041612', '#0D4635', '#051A15'],
    angle: 145,
    pattern: 'vignette',
    accentSuggestion: '#4ADE80',
    cssGradient: 'linear-gradient(145deg, #041612 0%, #0D4635 52%, #051A15 100%)',
  },
  {
    id: 'deep-ocean',
    label: 'Océan profond',
    category: 'nature',
    colors: ['#031522', '#08415C', '#04202F'],
    angle: 160,
    pattern: 'bokeh',
    accentSuggestion: '#38BDF8',
    cssGradient: 'linear-gradient(160deg, #031522 0%, #08415C 52%, #04202F 100%)',
  },
  {
    id: 'desert-warm',
    label: 'Sable chaud',
    category: 'nature',
    colors: ['#1F150C', '#5C3B1E', '#2A1B10'],
    angle: 155,
    pattern: 'vignette',
    accentSuggestion: '#F59E0B',
    cssGradient: 'linear-gradient(155deg, #1F150C 0%, #5C3B1E 50%, #2A1B10 100%)',
  },
  {
    id: 'mountain-mist',
    label: 'Brume montagne',
    category: 'nature',
    colors: ['#0E1722', '#26384B', '#14202C'],
    angle: 170,
    pattern: 'stars',
    accentSuggestion: '#93C5FD',
    cssGradient: 'linear-gradient(170deg, #0E1722 0%, #26384B 50%, #14202C 100%)',
  },
  {
    id: 'olive-calm',
    label: 'Paix olive',
    category: 'nature',
    colors: ['#11170A', '#2E3D19', '#12180C'],
    angle: 140,
    pattern: 'vignette',
    accentSuggestion: '#A3E635',
    cssGradient: 'linear-gradient(140deg, #11170A 0%, #2E3D19 50%, #12180C 100%)',
  },

  // Broadcast & TV Pro (5)
  {
    id: 'graphite-pro',
    label: 'Graphite TV',
    category: 'broadcast',
    colors: ['#111318', '#232833', '#0D0F13'],
    angle: 135,
    pattern: 'grid',
    accentSuggestion: '#3B82F6',
    cssGradient: 'linear-gradient(135deg, #111318 0%, #232833 52%, #0D0F13 100%)',
  },
  {
    id: 'navy-news',
    label: 'Plateau JT bleu',
    category: 'broadcast',
    colors: ['#071226', '#16356B', '#0A1A36'],
    angle: 130,
    pattern: 'grid',
    accentSuggestion: '#38BDF8',
    cssGradient: 'linear-gradient(130deg, #071226 0%, #16356B 52%, #0A1A36 100%)',
  },
  {
    id: 'warm-stone',
    label: 'Pierre chaude',
    category: 'broadcast',
    colors: ['#1B1917', '#38332E', '#171412'],
    angle: 150,
    pattern: 'vignette',
    accentSuggestion: '#FBBF24',
    cssGradient: 'linear-gradient(150deg, #1B1917 0%, #38332E 52%, #171412 100%)',
  },
  {
    id: 'slate-grid',
    label: 'Grille ardoise',
    category: 'broadcast',
    colors: ['#0C1420', '#1E293B', '#0B111B'],
    angle: 145,
    pattern: 'grid',
    accentSuggestion: '#60A5FA',
    cssGradient: 'linear-gradient(145deg, #0C1420 0%, #1E293B 50%, #0B111B 100%)',
  },
  {
    id: 'stained-glass',
    label: 'Vitrail lumineux',
    category: 'broadcast',
    colors: ['#1A1033', '#0D3B66', '#3A1C3F'],
    angle: 120,
    pattern: 'bokeh',
    accentSuggestion: '#E879F9',
    cssGradient: 'linear-gradient(120deg, #1A1033 0%, #0D3B66 50%, #3A1C3F 100%)',
  },
];

export function getScriptureBackgroundById(
  id?: string
): ScriptureBackgroundPreset {
  if (!id) return SCRIPTURE_BACKGROUNDS[0];
  return (
    SCRIPTURE_BACKGROUNDS.find((bg) => bg.id === id) || SCRIPTURE_BACKGROUNDS[0]
  );
}

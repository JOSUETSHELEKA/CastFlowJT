export type DockPanelId = 'scenes' | 'sources' | 'audio' | 'controls';

export type LayoutPresetId =
  | 'auto'
  | 'default'
  | 'worship'
  | 'compact'
  | 'cinema'
  | 'audio'
  | 'sidebar';

export type UiDensity = 'auto' | 'compact' | 'normal' | 'comfortable';

export type DockPosition = 'bottom' | 'left' | 'right';

export type MonitorLayoutMode = 'auto' | 'side' | 'stacked';

export interface StudioLayoutConfig {
  preset: LayoutPresetId;
  autoAdapt: boolean;
  uiDensity: UiDensity;
  dockPosition: DockPosition;
  dockHeightPx: number;
  dockSideWidthPx: number;
  showDock: boolean;
  showBroadcastDeck: boolean;
  showToolbar: boolean;
  monitorLayout: MonitorLayoutMode;
  panelOrder: DockPanelId[];
  visiblePanels: Record<DockPanelId, boolean>;
  panelWeights: Record<DockPanelId, number>;
}

export const LAYOUT_STORAGE_KEY = 'castflow-layout-v1';

export const PANEL_META: Record<
  DockPanelId,
  { label: string; shortLabel: string; description: string }
> = {
  scenes: {
    label: 'Scènes',
    shortLabel: 'Scènes',
    description: 'Liste des scènes et transitions',
  },
  sources: {
    label: 'Sources',
    shortLabel: 'Sources',
    description: 'Caméras, textes, médias et cadrage',
  },
  audio: {
    label: 'Mixeur audio',
    shortLabel: 'Audio',
    description: 'Volumes, micro, son système et vumètres',
  },
  controls: {
    label: 'Commandes',
    shortLabel: 'Commandes',
    description: 'Lancement par plateforme, projet et réglages',
  },
};

export const DEFAULT_LAYOUT_CONFIG: StudioLayoutConfig = {
  preset: 'auto',
  autoAdapt: true,
  uiDensity: 'auto',
  dockPosition: 'bottom',
  dockHeightPx: 252,
  dockSideWidthPx: 340,
  showDock: true,
  showBroadcastDeck: true,
  showToolbar: true,
  monitorLayout: 'auto',
  panelOrder: ['scenes', 'sources', 'audio', 'controls'],
  visiblePanels: {
    scenes: true,
    sources: true,
    audio: true,
    controls: true,
  },
  panelWeights: {
    scenes: 2,
    sources: 3.1,
    audio: 3.9,
    controls: 3,
  },
};

export const LAYOUT_PRESETS: Array<{
  id: LayoutPresetId;
  label: string;
  description: string;
  patch: Partial<StudioLayoutConfig>;
}> = [
  {
    id: 'auto',
    label: 'Auto (écran)',
    description: 'S’adapte automatiquement à la taille de votre écran.',
    patch: {
      preset: 'auto',
      autoAdapt: true,
      uiDensity: 'auto',
      dockPosition: 'bottom',
      showDock: true,
      showBroadcastDeck: true,
      showToolbar: true,
      monitorLayout: 'auto',
      panelOrder: ['scenes', 'sources', 'audio', 'controls'],
      visiblePanels: {
        scenes: true,
        sources: true,
        audio: true,
        controls: true,
      },
      panelWeights: { scenes: 2, sources: 3.1, audio: 3.9, controls: 3 },
    },
  },
  {
    id: 'default',
    label: 'Standard',
    description: 'Les 4 panneaux classiques côte à côte en bas.',
    patch: {
      preset: 'default',
      autoAdapt: false,
      uiDensity: 'normal',
      dockPosition: 'bottom',
      dockHeightPx: 256,
      showDock: true,
      showBroadcastDeck: true,
      showToolbar: true,
      monitorLayout: 'side',
      panelOrder: ['scenes', 'sources', 'audio', 'controls'],
      visiblePanels: {
        scenes: true,
        sources: true,
        audio: true,
        controls: true,
      },
      panelWeights: { scenes: 2, sources: 3, audio: 4, controls: 3 },
    },
  },
  {
    id: 'worship',
    label: 'Culte & Bible',
    description: 'Grands écrans + Sources, Scènes et Audio bien espacés pour projection live.',
    patch: {
      preset: 'worship',
      autoAdapt: false,
      uiDensity: 'comfortable',
      dockPosition: 'bottom',
      dockHeightPx: 276,
      showDock: true,
      showBroadcastDeck: true,
      showToolbar: true,
      monitorLayout: 'side',
      panelOrder: ['scenes', 'sources', 'audio', 'controls'],
      visiblePanels: {
        scenes: true,
        sources: true,
        audio: true,
        controls: true,
      },
      panelWeights: { scenes: 2.3, sources: 3.4, audio: 3.5, controls: 2.8 },
    },
  },
  {
    id: 'compact',
    label: 'Compact',
    description: 'Idéal pour petits ordinateurs portables (1280×720, 1366×768).',
    patch: {
      preset: 'compact',
      autoAdapt: false,
      uiDensity: 'compact',
      dockPosition: 'bottom',
      dockHeightPx: 204,
      showDock: true,
      showBroadcastDeck: true,
      showToolbar: true,
      monitorLayout: 'side',
      panelOrder: ['scenes', 'sources', 'audio', 'controls'],
      visiblePanels: {
        scenes: true,
        sources: true,
        audio: true,
        controls: true,
      },
      panelWeights: { scenes: 2, sources: 3.2, audio: 3.8, controls: 3 },
    },
  },
  {
    id: 'cinema',
    label: 'Cinéma',
    description: 'Agrandit Aperçu et Direct au maximum.',
    patch: {
      preset: 'cinema',
      autoAdapt: false,
      uiDensity: 'normal',
      dockPosition: 'bottom',
      showDock: false,
      showBroadcastDeck: true,
      showToolbar: false,
      monitorLayout: 'side',
    },
  },
  {
    id: 'audio',
    label: 'Focus Audio',
    description: 'Met l’accent sur le mixeur audio et les sources.',
    patch: {
      preset: 'audio',
      autoAdapt: false,
      uiDensity: 'normal',
      dockPosition: 'bottom',
      dockHeightPx: 300,
      showDock: true,
      showBroadcastDeck: true,
      showToolbar: true,
      monitorLayout: 'side',
      panelOrder: ['audio', 'sources', 'scenes', 'controls'],
      visiblePanels: {
        scenes: true,
        sources: true,
        audio: true,
        controls: true,
      },
      panelWeights: { scenes: 1.7, sources: 3.1, audio: 4.9, controls: 2.3 },
    },
  },
  {
    id: 'sidebar',
    label: 'Régie latérale',
    description: 'Panneaux à droite pour écrans larges (16:9 / ultra-large).',
    patch: {
      preset: 'sidebar',
      autoAdapt: false,
      uiDensity: 'normal',
      dockPosition: 'right',
      dockSideWidthPx: 360,
      showDock: true,
      showBroadcastDeck: true,
      showToolbar: true,
      monitorLayout: 'stacked',
      panelOrder: ['scenes', 'sources', 'audio', 'controls'],
      visiblePanels: {
        scenes: true,
        sources: true,
        audio: true,
        controls: true,
      },
    },
  },
];

export function loadLayoutConfig(): StudioLayoutConfig {
  try {
    const raw = localStorage.getItem(LAYOUT_STORAGE_KEY);
    if (!raw) return DEFAULT_LAYOUT_CONFIG;
    const parsed = JSON.parse(raw) as Partial<StudioLayoutConfig>;
    const validIds: DockPanelId[] = ['scenes', 'sources', 'audio', 'controls'];
    const rawOrder = Array.isArray(parsed.panelOrder) ? parsed.panelOrder : [];
    const dedupOrder: DockPanelId[] = [];
    for (const id of rawOrder) {
      if (validIds.includes(id) && !dedupOrder.includes(id)) {
        dedupOrder.push(id);
      }
    }
    for (const id of validIds) {
      if (!dedupOrder.includes(id)) dedupOrder.push(id);
    }

    return {
      ...DEFAULT_LAYOUT_CONFIG,
      ...parsed,
      dockHeightPx: clampNumber(
        parsed.dockHeightPx ?? DEFAULT_LAYOUT_CONFIG.dockHeightPx,
        150,
        520
      ),
      dockSideWidthPx: clampNumber(
        parsed.dockSideWidthPx ?? DEFAULT_LAYOUT_CONFIG.dockSideWidthPx,
        240,
        560
      ),
      panelOrder: dedupOrder,
      visiblePanels: {
        ...DEFAULT_LAYOUT_CONFIG.visiblePanels,
        ...(parsed.visiblePanels || {}),
      },
      panelWeights: {
        scenes: clampNumber(parsed.panelWeights?.scenes ?? 2, 1, 8),
        sources: clampNumber(parsed.panelWeights?.sources ?? 3.1, 1, 8),
        audio: clampNumber(parsed.panelWeights?.audio ?? 3.9, 1, 8),
        controls: clampNumber(parsed.panelWeights?.controls ?? 3, 1, 8),
      },
    };
  } catch {
    return DEFAULT_LAYOUT_CONFIG;
  }
}

export function saveLayoutConfig(config: StudioLayoutConfig): void {
  try {
    localStorage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage errors
  }
}

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

export type ScreenCategory =
  | 'mobile'
  | 'tablet'
  | 'laptop'
  | 'desktop'
  | 'wide';

export function getScreenCategory(width: number): ScreenCategory {
  if (width < 768) return 'mobile';
  if (width < 1024) return 'tablet';
  if (width < 1366) return 'laptop';
  if (width < 1720) return 'desktop';
  return 'wide';
}

export function getScreenCategoryLabel(category: ScreenCategory): string {
  switch (category) {
    case 'mobile':
      return 'Téléphone';
    case 'tablet':
      return 'Tablette';
    case 'laptop':
      return 'Portable compact';
    case 'desktop':
      return 'Ordinateur standard';
    case 'wide':
      return 'Grand écran';
  }
}

export function getAutoDockHeight(height: number): number {
  if (height < 680) return 190;
  if (height < 780) return 218;
  if (height < 900) return 246;
  if (height < 1060) return 272;
  return 310;
}

export function getAutoSideWidth(width: number): number {
  if (width < 1200) return 300;
  if (width < 1500) return 340;
  if (width < 1900) return 390;
  return 440;
}

export function resolveUiScale(
  density: UiDensity,
  width: number,
  height: number
): number {
  if (density === 'compact') return 0.92;
  if (density === 'normal') return 1;
  if (density === 'comfortable') return 1.08;
  // auto
  if (width >= 1800 && height >= 980) return 1.05;
  if (width < 1280 || height < 720) return 0.94;
  return 1;
}

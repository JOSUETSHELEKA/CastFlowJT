import React from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Columns2,
  Eye,
  EyeOff,
  LayoutPanelLeft,
  LayoutPanelTop,
  Monitor,
  RotateCcw,
  Rows2,
  Sliders,
  X,
} from 'lucide-react';
import {
  DEFAULT_LAYOUT_CONFIG,
  DockPanelId,
  DockPosition,
  LAYOUT_PRESETS,
  MonitorLayoutMode,
  PANEL_META,
  StudioLayoutConfig,
  UiDensity,
  getScreenCategory,
  getScreenCategoryLabel,
} from '../data/layoutConfig';

interface LayoutPanelModalProps {
  config: StudioLayoutConfig;
  viewport: { width: number; height: number };
  onChange: (next: StudioLayoutConfig) => void;
  onReset: () => void;
  onClose: () => void;
}

export const LayoutPanelModal: React.FC<LayoutPanelModalProps> = ({
  config,
  viewport,
  onChange,
  onReset,
  onClose,
}) => {
  const category = getScreenCategory(viewport.width);
  const categoryLabel = getScreenCategoryLabel(category);
  const visibleCount = Object.values(config.visiblePanels).filter(Boolean).length;

  const update = (patch: Partial<StudioLayoutConfig>) => {
    onChange({ ...config, ...patch });
  };

  const togglePanel = (id: DockPanelId) => {
    const currentlyVisible = config.visiblePanels[id];
    if (currentlyVisible && visibleCount <= 1) return;
    update({
      visiblePanels: { ...config.visiblePanels, [id]: !currentlyVisible },
    });
  };

  const movePanel = (id: DockPanelId, delta: -1 | 1) => {
    const idx = config.panelOrder.indexOf(id);
    if (idx === -1) return;
    const target = idx + delta;
    if (target < 0 || target >= config.panelOrder.length) return;
    const nextOrder = [...config.panelOrder];
    const [item] = nextOrder.splice(idx, 1);
    nextOrder.splice(target, 0, item);
    update({ panelOrder: nextOrder });
  };

  const updateWeight = (id: DockPanelId, value: number) => {
    update({
      panelWeights: {
        ...config.panelWeights,
        [id]: Math.max(1, Math.min(8, value)),
      },
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Personnaliser la disposition"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[#232830] bg-[#13161B] text-[#F1F5F9] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-[#232830] px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <h2 className="font-[Manrope] text-sm sm:text-base font-semibold text-white truncate">
              Personnaliser la disposition
            </h2>
            <p className="mt-0.5 text-xs text-[#94A3B8] tabular-nums">
              Écran détecté : {viewport.width} × {viewport.height} ·{' '}
              {categoryLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#94A3B8] hover:bg-[#232830] hover:text-white"
            aria-label="Fermer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-5 space-y-5">
          {/* Auto adapt toggle */}
          <label className="flex cursor-pointer items-center justify-between gap-4 rounded-lg border border-[#232830] bg-[#0F1216] px-3.5 py-3">
            <div>
              <div className="text-xs sm:text-sm font-medium text-white">
                Adaptation automatique à la résolution
              </div>
              <div className="mt-0.5 text-xs text-[#94A3B8]">
                Ajuste la hauteur des panneaux, la taille des contrôles et les
                moniteurs dès que vous changez de fenêtre ou d’écran.
              </div>
            </div>
            <input
              type="checkbox"
              checked={config.autoAdapt}
              onChange={(e) =>
                update({
                  autoAdapt: e.target.checked,
                  ...(e.target.checked ? { preset: 'auto' } : {}),
                })
              }
              className="h-4 w-4 shrink-0 accent-[#3B82F6] cursor-pointer"
            />
          </label>

          {/* Presets */}
          <div>
            <h3 className="mb-2 text-xs font-semibold text-[#CBD5E1]">
              Dispositions rapides
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {LAYOUT_PRESETS.map((preset) => {
                const active = config.preset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => update(preset.patch)}
                    className={`flex flex-col items-start rounded-lg border px-3 py-2.5 text-left transition-colors ${
                      active
                        ? 'border-[#3B82F6] bg-[#3B82F6]/15 text-white'
                        : 'border-[#232830] bg-[#161A20] text-[#CBD5E1] hover:border-[#374151] hover:text-white'
                    }`}
                  >
                    <span className="text-xs font-semibold whitespace-nowrap">
                      {preset.label}
                    </span>
                    <span className="mt-1 text-[11px] leading-snug text-[#94A3B8]">
                      {preset.description}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Dock position, Monitor arrangement & Density */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-[#232830] pt-4">
            <div>
              <div className="mb-2 text-xs font-semibold text-[#CBD5E1]">
                Position des panneaux (ordinateur)
              </div>
              <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-[#0F1216] p-1 border border-[#232830]">
                {(
                  [
                    { id: 'bottom', label: 'En bas', icon: LayoutPanelTop },
                    { id: 'left', label: 'Gauche', icon: LayoutPanelLeft },
                    { id: 'right', label: 'Droite', icon: LayoutPanelLeft },
                  ] as Array<{
                    id: DockPosition;
                    label: string;
                    icon: React.ComponentType<{ className?: string }>;
                  }>
                ).map((item) => {
                  const Icon = item.icon;
                  const active = config.dockPosition === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() =>
                        update({
                          dockPosition: item.id,
                          showDock: true,
                          ...(item.id !== 'bottom'
                            ? { monitorLayout: 'stacked' }
                            : {}),
                        })
                      }
                      className={`flex min-h-[34px] items-center justify-center gap-1 rounded-md px-2 text-xs font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#232830] text-white'
                          : 'text-[#94A3B8] hover:text-white'
                      }`}
                    >
                      <Icon
                        className={`h-3.5 w-3.5 shrink-0 ${
                          item.id === 'bottom'
                            ? 'rotate-180'
                            : item.id === 'right'
                              ? 'rotate-180'
                              : ''
                        }`}
                      />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="mb-2 text-xs font-semibold text-[#CBD5E1]">
                Moniteurs Aperçu / Direct
              </div>
              <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-[#0F1216] p-1 border border-[#232830]">
                {(
                  [
                    { id: 'auto', label: 'Auto', icon: Monitor },
                    { id: 'side', label: 'Côte à côte', icon: Columns2 },
                    { id: 'stacked', label: 'Empilé', icon: Rows2 },
                  ] as Array<{
                    id: MonitorLayoutMode;
                    label: string;
                    icon: React.ComponentType<{ className?: string }>;
                  }>
                ).map((item) => {
                  const Icon = item.icon;
                  const active = config.monitorLayout === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => update({ monitorLayout: item.id })}
                      className={`flex min-h-[34px] items-center justify-center gap-1 rounded-md px-2 text-xs font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#232830] text-white'
                          : 'text-[#94A3B8] hover:text-white'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="mb-2 text-xs font-semibold text-[#CBD5E1]">
                Densité de l’interface
              </div>
              <div className="grid grid-cols-4 gap-1 rounded-lg bg-[#0F1216] p-1 border border-[#232830]">
                {(
                  [
                    { id: 'auto', label: 'Auto' },
                    { id: 'compact', label: 'Compact' },
                    { id: 'normal', label: 'Normal' },
                    { id: 'comfortable', label: 'Grand' },
                  ] as Array<{ id: UiDensity; label: string }>
                ).map((item) => {
                  const active = config.uiDensity === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => update({ uiDensity: item.id })}
                      className={`min-h-[32px] rounded-md px-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#232830] text-white'
                          : 'text-[#94A3B8] hover:text-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#CBD5E1]">
                {config.dockPosition === 'bottom'
                  ? 'Hauteur des panneaux'
                  : 'Largeur du panneau latéral'}
              </div>
              {config.dockPosition === 'bottom' ? (
                <div className="flex items-center gap-3 pt-1">
                  <Sliders className="h-3.5 w-3.5 text-[#64748B] shrink-0" />
                  <input
                    type="range"
                    min={160}
                    max={460}
                    step={4}
                    value={config.dockHeightPx}
                    onChange={(e) =>
                      update({
                        autoAdapt: false,
                        dockHeightPx: Number(e.target.value),
                      })
                    }
                    aria-label="Hauteur des panneaux"
                    className="studio-slider studio-slider-accent flex-1"
                  />
                  <span className="w-12 text-right font-mono text-xs tabular-nums text-[#CBD5E1]">
                    {Math.round(config.dockHeightPx)}px
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-3 pt-1">
                  <Sliders className="h-3.5 w-3.5 text-[#64748B] shrink-0" />
                  <input
                    type="range"
                    min={260}
                    max={540}
                    step={8}
                    value={config.dockSideWidthPx}
                    onChange={(e) =>
                      update({
                        autoAdapt: false,
                        dockSideWidthPx: Number(e.target.value),
                      })
                    }
                    aria-label="Largeur du panneau latéral"
                    className="studio-slider studio-slider-accent flex-1"
                  />
                  <span className="w-12 text-right font-mono text-xs tabular-nums text-[#CBD5E1]">
                    {Math.round(config.dockSideWidthPx)}px
                  </span>
                </div>
              )}
              <p className="text-[11px] text-[#64748B]">
                Astuce : faites aussi glisser les séparateurs directement entre
                les zones du studio.
              </p>
            </div>
          </div>

          {/* Visibility toggles */}
          <div className="border-t border-[#232830] pt-4">
            <h3 className="mb-2 text-xs font-semibold text-[#CBD5E1]">
              Barres visibles
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  {
                    key: 'showDock',
                    label: 'Panneaux du studio',
                    value: config.showDock,
                  },
                  {
                    key: 'showBroadcastDeck',
                    label: 'Boutons REC / Direct',
                    value: config.showBroadcastDeck,
                  },
                  {
                    key: 'showToolbar',
                    label: 'Barre capture rapide',
                    value: config.showToolbar,
                  },
                ] as const
              ).map((toggle) => (
                <button
                  key={toggle.key}
                  type="button"
                  onClick={() => update({ [toggle.key]: !toggle.value })}
                  className={`flex min-h-[38px] items-center justify-between gap-2 rounded-lg border px-3 text-xs font-medium transition-colors ${
                    toggle.value
                      ? 'border-[#3B82F6]/50 bg-[#3B82F6]/10 text-white'
                      : 'border-[#232830] bg-[#0F1216] text-[#94A3B8] hover:text-white'
                  }`}
                >
                  <span className="truncate">{toggle.label}</span>
                  {toggle.value ? (
                    <Eye className="h-3.5 w-3.5 shrink-0 text-[#60A5FA]" />
                  ) : (
                    <EyeOff className="h-3.5 w-3.5 shrink-0 text-[#64748B]" />
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Individual panels: show/hide, reorder, resize */}
          <div className="border-t border-[#232830] pt-4">
            <h3 className="mb-2 text-xs font-semibold text-[#CBD5E1]">
              Ordre, affichage et taille des parties
            </h3>
            <div className="divide-y divide-[#232830] rounded-lg border border-[#232830] bg-[#0F1216]">
              {config.panelOrder.map((id, idx) => {
                const meta = PANEL_META[id];
                const isVisible = config.visiblePanels[id];
                const isOnlyVisible = isVisible && visibleCount <= 1;
                return (
                  <div
                    key={id}
                    className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5"
                  >
                    <div className="min-w-[140px] flex-1">
                      <div
                        className={`text-xs font-semibold ${
                          isVisible ? 'text-white' : 'text-[#64748B] line-through'
                        }`}
                      >
                        {meta.label}
                      </div>
                      <div className="text-[11px] text-[#64748B]">
                        {meta.description}
                      </div>
                    </div>

                    {config.dockPosition === 'bottom' && isVisible && (
                      <div className="flex items-center gap-2 min-w-[115px]">
                        <input
                          type="range"
                          min={1.2}
                          max={6.5}
                          step={0.1}
                          value={config.panelWeights[id]}
                          onChange={(e) =>
                            updateWeight(id, parseFloat(e.target.value))
                          }
                          aria-label={`Largeur relative de ${meta.label}`}
                          className="studio-slider w-20"
                        />
                        <span className="w-7 text-right font-mono text-[10px] tabular-nums text-[#94A3B8]">
                          {config.panelWeights[id].toFixed(1)}
                        </span>
                      </div>
                    )}

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => movePanel(id, -1)}
                        disabled={idx === 0}
                        className="flex h-7 w-7 items-center justify-center rounded border border-[#262B34] bg-[#161A20] text-[#CBD5E1] hover:text-white disabled:opacity-30"
                        title={
                          config.dockPosition === 'bottom'
                            ? 'Déplacer à gauche'
                            : 'Monter'
                        }
                        aria-label={`Déplacer ${meta.label} avant`}
                      >
                        {config.dockPosition === 'bottom' ? (
                          <ArrowLeft className="h-3.5 w-3.5" />
                        ) : (
                          <ArrowUp className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => movePanel(id, 1)}
                        disabled={idx === config.panelOrder.length - 1}
                        className="flex h-7 w-7 items-center justify-center rounded border border-[#262B34] bg-[#161A20] text-[#CBD5E1] hover:text-white disabled:opacity-30"
                        title={
                          config.dockPosition === 'bottom'
                            ? 'Déplacer à droite'
                            : 'Descendre'
                        }
                        aria-label={`Déplacer ${meta.label} après`}
                      >
                        {config.dockPosition === 'bottom' ? (
                          <ArrowRight className="h-3.5 w-3.5" />
                        ) : (
                          <ArrowDown className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => togglePanel(id)}
                        disabled={isOnlyVisible}
                        className={`flex h-7 items-center gap-1 rounded border px-2 text-[11px] font-medium transition-colors disabled:opacity-40 ${
                          isVisible
                            ? 'border-[#3B82F6]/40 bg-[#3B82F6]/15 text-[#93C5FD]'
                            : 'border-[#262B34] bg-[#161A20] text-[#94A3B8] hover:text-white'
                        }`}
                        title={isVisible ? 'Masquer cette partie' : 'Afficher cette partie'}
                      >
                        {isVisible ? (
                          <Eye className="h-3 w-3" />
                        ) : (
                          <EyeOff className="h-3 w-3" />
                        )}
                        <span className="hidden sm:inline">
                          {isVisible ? 'Visible' : 'Masqué'}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-[#232830] bg-[#101318] px-4 py-3 sm:px-5">
          <button
            type="button"
            onClick={() => {
              onReset();
              onChange(DEFAULT_LAYOUT_CONFIG);
            }}
            className="flex min-h-[34px] items-center gap-1.5 rounded-md border border-[#2C333F] bg-[#1A1E24] px-3 text-xs font-medium text-[#CBD5E1] hover:bg-[#232830] hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Réinitialiser</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[34px] rounded-md bg-[#3B82F6] px-4 text-xs font-semibold text-white hover:bg-[#2563EB]"
          >
            Terminer
          </button>
        </div>
      </div>
    </div>
  );
};

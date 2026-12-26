import React from 'react';
import { Activity, Cpu, Gauge, ShieldAlert, X } from 'lucide-react';
import { DEFAULT_PERFORMANCE_LIMITS } from '../data/presets';
import {
  PerformanceLimits,
  PerformanceStats,
  StudioSettings,
} from '../types/studio';

interface PerformanceModalProps {
  stats: PerformanceStats;
  settings: StudioSettings;
  onUpdateLimits: (patch: Partial<PerformanceLimits>) => void;
  onUpdateSettings: (patch: Partial<StudioSettings>) => void;
  onClose: () => void;
}

function barColor(pct: number): string {
  if (pct >= 80) return '#DC2626';
  if (pct >= 55) return '#D97706';
  return '#16A34A';
}

export const PerformanceModal: React.FC<PerformanceModalProps> = ({
  stats,
  settings,
  onUpdateLimits,
  onUpdateSettings,
  onClose,
}) => {
  const limits: PerformanceLimits = {
    ...DEFAULT_PERFORMANCE_LIMITS,
    ...(settings.performanceLimits || {}),
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl border border-[#262B34] bg-[#13161B] text-[#F1F5F9] sm:rounded-xl">
        <div className="flex items-center justify-between gap-4 border-b border-[#232830] px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <Activity className="h-4 w-4 text-[#60A5FA] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-[Manrope] text-base font-semibold text-white truncate">
                Processeur, carte graphique & limites
              </h2>
              <p className="text-xs text-[#94A3B8]">
                Surveillez la charge temps réel et limitez les effets pour éviter les ralentissements
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-md text-[#94A3B8] hover:bg-[#232830] hover:text-white shrink-0"
            aria-label="Fermer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Live meters */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-[#232830] bg-[#181C22] p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 text-[#CBD5E1]">
                  <Cpu className="h-3.5 w-3.5 text-[#60A5FA]" />
                  <span>Charge CPU (rendu)</span>
                </span>
                <span className="font-mono font-semibold tabular-nums text-white">
                  {Math.round(stats.cpuPct)}%
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded bg-[#0D0F12]">
                <div
                  className="h-full transition-all duration-200"
                  style={{
                    width: `${Math.min(100, stats.cpuPct)}%`,
                    backgroundColor: barColor(stats.cpuPct),
                  }}
                />
              </div>
              <div className="mt-1.5 font-mono text-[10px] tabular-nums text-[#94A3B8]">
                {stats.renderMs.toFixed(1)} ms / image · {stats.activeSources} source(s)
              </div>
            </div>

            <div className="rounded-lg border border-[#232830] bg-[#181C22] p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 text-[#CBD5E1]">
                  <Gauge className="h-3.5 w-3.5 text-[#60A5FA]" />
                  <span>Est. GPU (composition)</span>
                </span>
                <span className="font-mono font-semibold tabular-nums text-white">
                  {Math.round(stats.gpuPct)}%
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded bg-[#0D0F12]">
                <div
                  className="h-full transition-all duration-200"
                  style={{
                    width: `${Math.min(100, stats.gpuPct)}%`,
                    backgroundColor: barColor(stats.gpuPct),
                  }}
                />
              </div>
              <div className="mt-1.5 truncate font-mono text-[10px] tabular-nums text-[#94A3B8]">
                {stats.gpuRenderer || 'Accélération standard'}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-center font-mono">
            <div className="rounded-lg border border-[#232830] bg-[#101318] px-2.5 py-2">
              <div className="text-[10px] text-[#94A3B8]">Cadence</div>
              <div className="text-sm font-semibold tabular-nums text-white">
                {stats.fps} / {stats.targetFps} IPS
              </div>
            </div>
            <div className="rounded-lg border border-[#232830] bg-[#101318] px-2.5 py-2">
              <div className="text-[10px] text-[#94A3B8]">Images sautées</div>
              <div
                className={`text-sm font-semibold tabular-nums ${
                  stats.droppedFrames > 5 ? 'text-[#F87171]' : 'text-[#4ADE80]'
                }`}
              >
                {stats.droppedFrames}
              </div>
            </div>
            <div className="rounded-lg border border-[#232830] bg-[#101318] px-2.5 py-2">
              <div className="text-[10px] text-[#94A3B8]">Mémoire</div>
              <div className="text-sm font-semibold tabular-nums text-white">
                {stats.memoryMb !== null ? `${stats.memoryMb} Mo` : 'Auto'}
              </div>
            </div>
          </div>

          {(stats.cpuPct >= 75 || stats.gpuPct >= 75) && (
            <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/40 bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-200">
              <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
              <span>
                Charge élevée détectée. Activez le <strong>Mode Éco</strong>, réduisez l’aperçu à 15 IPS ou baissez la résolution en 720p pour garder un direct fluide.
              </span>
            </div>
          )}

          {/* Active Limiters */}
          <div className="space-y-3 border-t border-[#232830] pt-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-white">
                Limiteurs de ressources
              </span>
              <button
                type="button"
                onClick={() => {
                  const nextEco = !limits.ecoMode;
                  onUpdateLimits({
                    ecoMode: nextEco,
                    maxPreviewFps: nextEco ? 15 : 30,
                    maxProgramFps: nextEco ? 24 : settings.fps === 60 ? 60 : 30,
                    chromaScale: nextEco ? 0.5 : 0.75,
                  });
                }}
                className={`min-h-[30px] rounded-md border px-3 text-xs font-semibold transition-colors ${
                  limits.ecoMode
                    ? 'border-[#16A34A] bg-[#16A34A]/20 text-[#4ADE80]'
                    : 'border-[#2C333F] bg-[#1A1E24] text-[#CBD5E1] hover:text-white'
                }`}
              >
                {limits.ecoMode ? 'Mode Éco actif' : 'Activer le Mode Éco'}
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-[#94A3B8]">
                  Limite IPS de l’aperçu
                </label>
                <select
                  value={limits.maxPreviewFps}
                  onChange={(e) =>
                    onUpdateLimits({
                      maxPreviewFps: Number(
                        e.target.value
                      ) as PerformanceLimits['maxPreviewFps'],
                    })
                  }
                  className="w-full min-h-[36px] rounded-md border border-[#2C333F] bg-[#0D0F12] px-2.5 text-xs text-white outline-none focus:border-[#3B82F6]"
                >
                  <option value={60}>60 IPS (Fluide max)</option>
                  <option value={30}>30 IPS (Standard)</option>
                  <option value={15}>15 IPS (Économie CPU)</option>
                  <option value={10}>10 IPS (Économie forte)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#94A3B8]">
                  Limite IPS du direct (Programme)
                </label>
                <select
                  value={limits.maxProgramFps}
                  onChange={(e) =>
                    onUpdateLimits({
                      maxProgramFps: Number(
                        e.target.value
                      ) as PerformanceLimits['maxProgramFps'],
                    })
                  }
                  className="w-full min-h-[36px] rounded-md border border-[#2C333F] bg-[#0D0F12] px-2.5 text-xs text-white outline-none focus:border-[#3B82F6]"
                >
                  <option value={60}>60 IPS</option>
                  <option value={30}>30 IPS</option>
                  <option value={24}>24 IPS (Cinéma / Léger)</option>
                  <option value={15}>15 IPS (Secours CPU faible)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#94A3B8]">
                  Résolution du studio
                </label>
                <select
                  value={settings.resolution}
                  onChange={(e) =>
                    onUpdateSettings({
                      resolution: e.target.value as StudioSettings['resolution'],
                    })
                  }
                  className="w-full min-h-[36px] rounded-md border border-[#2C333F] bg-[#0D0F12] px-2.5 text-xs text-white outline-none focus:border-[#3B82F6]"
                >
                  <option value="480p">480p (Ultra léger)</option>
                  <option value="720p">720p HD (Équilibré)</option>
                  <option value="1080p">1080p Full HD</option>
                  <option value="1440p">1440p 2K</option>
                  <option value="2160p">2160p 4K</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#94A3B8]">
                  Précision incrustation (fond vert)
                </label>
                <select
                  value={limits.chromaScale}
                  onChange={(e) =>
                    onUpdateLimits({
                      chromaScale: Number(
                        e.target.value
                      ) as PerformanceLimits['chromaScale'],
                    })
                  }
                  className="w-full min-h-[36px] rounded-md border border-[#2C333F] bg-[#0D0F12] px-2.5 text-xs text-white outline-none focus:border-[#3B82F6]"
                >
                  <option value={1}>100% (Qualité max · lourd)</option>
                  <option value={0.75}>75% (Recommandé)</option>
                  <option value={0.5}>50% (Rapide · faible CPU)</option>
                </select>
              </div>
            </div>

            <div className="space-y-2 pt-1 text-xs text-[#CBD5E1]">
              <label className="flex cursor-pointer items-center justify-between gap-3">
                <span>Désactiver temporairement les incrustations fond vert</span>
                <input
                  type="checkbox"
                  checked={limits.disableChromaKey}
                  onChange={(e) =>
                    onUpdateLimits({ disableChromaKey: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#3B82F6]"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between gap-3">
                <span>Mettre en pause le rendu du moniteur Aperçu</span>
                <input
                  type="checkbox"
                  checked={limits.pausePreviewRender}
                  onChange={(e) =>
                    onUpdateLimits({ pausePreviewRender: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#3B82F6]"
                />
              </label>
            </div>
          </div>

          <p className="text-[11px] leading-relaxed text-[#64748B]">
            Note : les navigateurs ne fournissent pas directement le compteur GPU matériel du système d’exploitation. La valeur GPU est une estimation temps réel basée sur la résolution active, le nombre de flux vidéo, les incrustations et le temps de rendu par image.
          </p>
        </div>

        <div className="flex items-center justify-end border-t border-[#232830] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] rounded-md bg-[#3B82F6] px-4 text-xs font-medium text-white hover:bg-[#2563EB]"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
};

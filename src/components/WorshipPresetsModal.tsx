import React from 'react';
import { Check, Sliders, Sparkles, Sun, Volume2, X } from 'lucide-react';
import { WORSHIP_PRESETS, WorshipPreset } from '../data/worshipPresets';

interface WorshipPresetsModalProps {
  activePresetId?: string;
  onApplyPreset: (preset: WorshipPreset) => void;
  onClose: () => void;
}

export const WorshipPresetsModal: React.FC<WorshipPresetsModalProps> = ({
  activePresetId,
  onApplyPreset,
  onClose,
}) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-6 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[#2C333F] bg-[#11151B] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#232830] bg-[#141921] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500/20 text-amber-400">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-white">
                10 Préréglages Culte — Son &amp; Vidéo
              </h2>
              <p className="text-xs text-[#94A3B8]">
                Appliquez instantanément les réglages audio (prédicateur, louange, radio) et lumière vidéo
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#2C333F] bg-[#1A1E24] text-[#94A3B8] hover:text-white"
            aria-label="Fermer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {WORSHIP_PRESETS.map((preset) => {
              const active = preset.id === activePresetId;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onApplyPreset(preset)}
                  className={`flex flex-col rounded-xl border p-4 text-left transition-all ${
                    active
                      ? 'border-[#3B82F6] bg-[#3B82F6]/12 shadow-lg'
                      : 'border-[#262B34] bg-[#161B23] hover:border-[#3B82F6]/50 hover:bg-[#1A202B]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-xs font-bold text-white"
                        style={{ backgroundColor: preset.accentColor }}
                      >
                        {preset.number}
                      </span>
                      <div>
                        <div className="text-sm font-bold text-white">
                          {preset.name}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[10px] font-medium text-[#94A3B8]">
                          {preset.audioFilters && (
                            <span className="inline-flex items-center gap-1 rounded bg-[#0D1015] px-1.5 py-0.5 text-[#60A5FA]">
                              <Volume2 className="h-2.5 w-2.5" /> Audio
                            </span>
                          )}
                          {preset.videoAdjust && (
                            <span className="inline-flex items-center gap-1 rounded bg-[#0D1015] px-1.5 py-0.5 text-amber-300">
                              <Sun className="h-2.5 w-2.5" /> Lumière +
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    {active && (
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#22C55E]/20 text-[#4ADE80]">
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </div>
                  <p className="mt-2.5 text-xs leading-relaxed text-[#CBD5E1]">
                    {preset.description}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2 text-[10px] font-mono text-[#94A3B8]">
                    {preset.audioFilters?.gainDb !== undefined && (
                      <span>Gain {preset.audioFilters.gainDb >= 0 ? `+${preset.audioFilters.gainDb}` : preset.audioFilters.gainDb} dB</span>
                    )}
                    {preset.audioFilters?.highPassFreq && (
                      <span>HP {preset.audioFilters.highPassFreq} Hz</span>
                    )}
                    {preset.videoAdjust?.cameraBrightness !== undefined && (
                      <span>Lum {Math.round(preset.videoAdjust.cameraBrightness * 100)}%</span>
                    )}
                    {preset.videoAdjust?.cameraContrast !== undefined && (
                      <span>Ctr {Math.round(preset.videoAdjust.cameraContrast * 100)}%</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-[#232830] bg-[#0D1015] px-5 py-3 text-xs text-[#94A3B8]">
          <span className="flex items-center gap-1.5">
            <Sliders className="h-3.5 w-3.5 text-[#60A5FA]" />
            Vous pouvez affiner chaque réglage dans le mixeur audio ou les paramètres caméra.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#232830] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2F3744]"
          >
            Terminer
          </button>
        </div>
      </div>
    </div>
  );
};

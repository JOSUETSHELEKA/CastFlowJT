import React, { useEffect, useRef } from 'react';
import { Mic, SlidersHorizontal, X } from 'lucide-react';
import { AUDIO_FILTER_PRESETS } from '../data/presets';
import { StudioAudioEngine } from '../engine/audioEngine';
import { AudioChannelState, AudioFilterSettings } from '../types/studio';

interface AudioFiltersModalProps {
  channel: AudioChannelState;
  audioEngine: StudioAudioEngine;
  isMicActive: boolean;
  onActivateMic: () => void;
  onChangeFilters: (filters: AudioFilterSettings) => void;
  onClose: () => void;
}

export const AudioFiltersModal: React.FC<AudioFiltersModalProps> = ({
  channel,
  audioEngine,
  isMicActive,
  onActivateMic,
  onChangeFilters,
  onClose,
}) => {
  const scopeRef = useRef<HTMLCanvasElement | null>(null);
  const reductionRef = useRef<HTMLSpanElement | null>(null);
  const gateStatusRef = useRef<HTMLSpanElement | null>(null);

  const f = channel.filters;

  const update = (patch: Partial<AudioFilterSettings>) => {
    onChangeFilters({ ...f, ...patch });
  };

  useEffect(() => {
    let rafId = 0;

    const draw = () => {
      const snap = audioEngine.sampleMeter(channel.id);

      if (reductionRef.current) {
        reductionRef.current.textContent = `${snap.reductionDb.toFixed(1)} dB`;
      }
      if (gateStatusRef.current) {
        gateStatusRef.current.textContent = !f.noiseGateEnabled
          ? 'Désactivé'
          : snap.gateClosed
            ? 'Porte fermée'
            : 'Signal ouvert';
        gateStatusRef.current.className = !f.noiseGateEnabled
          ? 'text-[#64748B]'
          : snap.gateClosed
            ? 'text-amber-400'
            : 'text-[#4ADE80]';
      }

      const canvas = scopeRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.fillStyle = '#090B0E';
          ctx.fillRect(0, 0, w, h);

          // Subtle center grid line
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, h / 2);
          ctx.lineTo(w, h / 2);
          ctx.stroke();

          // Live FFT spectrum bars
          const bins = Math.min(48, snap.spectrum.length);
          const barW = w / bins;
          for (let i = 0; i < bins; i++) {
            const val = snap.spectrum[i] / 255;
            const barH = val * h * 0.85;
            ctx.fillStyle =
              val > 0.8
                ? 'rgba(229, 57, 53, 0.45)'
                : 'rgba(59, 130, 246, 0.28)';
            ctx.fillRect(i * barW + 1, h - barH, barW - 2, barH);
          }

          // Live oscilloscope waveform overlay
          ctx.strokeStyle = '#60A5FA';
          ctx.lineWidth = 2;
          ctx.beginPath();
          const slice = w / snap.waveform.length;
          for (let i = 0; i < snap.waveform.length; i++) {
            const v = snap.waveform[i];
            const y = h / 2 + v * h * 0.45;
            if (i === 0) ctx.moveTo(0, y);
            else ctx.lineTo(i * slice, y);
          }
          ctx.stroke();
        }
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [audioEngine, channel.id, f.noiseGateEnabled]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-[#262B34] bg-[#13161B] text-[#F1F5F9] sm:rounded-xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-[#232830] px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <SlidersHorizontal className="h-4 w-4 text-[#60A5FA] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-[Manrope] text-base font-semibold text-white truncate">
                Filtres audio temps réel — {channel.name}
              </h2>
              <p className="text-xs text-[#94A3B8]">
                Traitement DSP direct sur navigateur, Android et iOS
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

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Live spectrum / oscilloscope */}
          <div className="overflow-hidden rounded-lg border border-[#232830] bg-[#090B0E]">
            <div className="flex items-center justify-between border-b border-[#1E232B] px-3 py-2 text-xs">
              <div className="flex items-center gap-3 text-[#94A3B8]">
                <span>Analyseur temps réel</span>
                <span aria-hidden="true">·</span>
                <span ref={gateStatusRef}>Signal</span>
              </div>
              <div className="flex items-center gap-2 font-mono tabular-nums text-[#94A3B8]">
                <span>Réduction compresseur :</span>
                <span ref={reductionRef} className="text-[#E2E8F0]">
                  0.0 dB
                </span>
              </div>
            </div>
            <div className="relative">
              <canvas
                ref={scopeRef}
                width={640}
                height={110}
                className="block h-[96px] w-full"
              />
              {channel.id === 'mic' && !isMicActive && (
                <div className="absolute inset-0 flex items-center justify-center bg-[#090B0E]/75">
                  <button
                    type="button"
                    onClick={onActivateMic}
                    className="flex items-center gap-2 rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-medium text-white hover:bg-[#2563EB] min-h-[40px]"
                  >
                    <Mic className="h-3.5 w-3.5" />
                    Activer le microphone pour tester
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Presets */}
          <div>
            <div className="mb-2 text-xs font-medium text-[#CBD5E1]">
              Préréglages rapides
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {AUDIO_FILTER_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onChangeFilters({ ...preset.filters })}
                  className="rounded-lg border border-[#262B34] bg-[#181C22] px-3 py-2.5 text-left transition-colors hover:border-[#3B82F6]/60 hover:bg-[#1E242C]"
                >
                  <div className="text-xs font-semibold text-white truncate">
                    {preset.label}
                  </div>
                  <div className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-[#94A3B8]">
                    {preset.description}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Input Gain & High/Low Pass */}
          <div className="grid grid-cols-1 gap-4 border-t border-[#232830] pt-4 sm:grid-cols-2">
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="font-medium text-[#E2E8F0]">Gain d’entrée</span>
                <span className="font-mono tabular-nums text-[#94A3B8]">
                  {f.gainDb > 0 ? `+${f.gainDb}` : f.gainDb} dB
                </span>
              </div>
              <input
                type="range"
                min={-12}
                max={18}
                step={0.5}
                value={f.gainDb}
                onChange={(e) => update({ gainDb: parseFloat(e.target.value) })}
                className="studio-slider studio-slider-accent w-full"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <label className="flex items-center gap-2 font-medium text-[#E2E8F0] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={f.noiseGateEnabled}
                    onChange={(e) =>
                      update({ noiseGateEnabled: e.target.checked })
                    }
                    className="h-4 w-4 accent-[#3B82F6]"
                  />
                  Noise Gate (Porte de bruit)
                </label>
                <span className="font-mono tabular-nums text-[#94A3B8]">
                  {f.noiseGateThresholdDb} dB
                </span>
              </div>
              <input
                type="range"
                min={-65}
                max={-15}
                step={1}
                disabled={!f.noiseGateEnabled}
                value={f.noiseGateThresholdDb}
                onChange={(e) =>
                  update({ noiseGateThresholdDb: parseFloat(e.target.value) })
                }
                className="studio-slider w-full disabled:opacity-40"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <label className="flex items-center gap-2 font-medium text-[#E2E8F0] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={f.highPassEnabled}
                    onChange={(e) =>
                      update({ highPassEnabled: e.target.checked })
                    }
                    className="h-4 w-4 accent-[#3B82F6]"
                  />
                  Suppression grondements (Coupe-bas)
                </label>
                <span className="font-mono tabular-nums text-[#94A3B8]">
                  {f.highPassFreq} Hz
                </span>
              </div>
              <input
                type="range"
                min={40}
                max={280}
                step={5}
                disabled={!f.highPassEnabled}
                value={f.highPassFreq}
                onChange={(e) =>
                  update({ highPassFreq: parseFloat(e.target.value) })
                }
                className="studio-slider w-full disabled:opacity-40"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <label className="flex items-center gap-2 font-medium text-[#E2E8F0] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={f.lowPassEnabled}
                    onChange={(e) =>
                      update({ lowPassEnabled: e.target.checked })
                    }
                    className="h-4 w-4 accent-[#3B82F6]"
                  />
                  Atténuation souffle (Coupe-haut)
                </label>
                <span className="font-mono tabular-nums text-[#94A3B8]">
                  {f.lowPassFreq} Hz
                </span>
              </div>
              <input
                type="range"
                min={4500}
                max={18000}
                step={250}
                disabled={!f.lowPassEnabled}
                value={f.lowPassFreq}
                onChange={(e) =>
                  update({ lowPassFreq: parseFloat(e.target.value) })
                }
                className="studio-slider w-full disabled:opacity-40"
              />
            </div>
          </div>

          {/* 3-Band EQ */}
          <div className="border-t border-[#232830] pt-4">
            <label className="mb-3 flex items-center gap-2 text-xs font-medium text-[#E2E8F0] cursor-pointer">
              <input
                type="checkbox"
                checked={f.eqEnabled}
                onChange={(e) => update({ eqEnabled: e.target.checked })}
                className="h-4 w-4 accent-[#3B82F6]"
              />
              Égaliseur 3 bandes
            </label>
            <div
              className={`grid grid-cols-3 gap-4 ${!f.eqEnabled ? 'opacity-40' : ''}`}
            >
              <div>
                <div className="mb-1 flex justify-between text-xs text-[#94A3B8]">
                  <span>Graves</span>
                  <span className="font-mono tabular-nums">
                    {f.eqBassDb > 0 ? `+${f.eqBassDb}` : f.eqBassDb} dB
                  </span>
                </div>
                <input
                  type="range"
                  min={-12}
                  max={12}
                  step={0.5}
                  disabled={!f.eqEnabled}
                  value={f.eqBassDb}
                  onChange={(e) =>
                    update({ eqBassDb: parseFloat(e.target.value) })
                  }
                  className="studio-slider w-full"
                />
              </div>
              <div>
                <div className="mb-1 flex justify-between text-xs text-[#94A3B8]">
                  <span>Médiums</span>
                  <span className="font-mono tabular-nums">
                    {f.eqMidDb > 0 ? `+${f.eqMidDb}` : f.eqMidDb} dB
                  </span>
                </div>
                <input
                  type="range"
                  min={-12}
                  max={12}
                  step={0.5}
                  disabled={!f.eqEnabled}
                  value={f.eqMidDb}
                  onChange={(e) =>
                    update({ eqMidDb: parseFloat(e.target.value) })
                  }
                  className="studio-slider w-full"
                />
              </div>
              <div>
                <div className="mb-1 flex justify-between text-xs text-[#94A3B8]">
                  <span>Aigus</span>
                  <span className="font-mono tabular-nums">
                    {f.eqTrebleDb > 0 ? `+${f.eqTrebleDb}` : f.eqTrebleDb} dB
                  </span>
                </div>
                <input
                  type="range"
                  min={-12}
                  max={12}
                  step={0.5}
                  disabled={!f.eqEnabled}
                  value={f.eqTrebleDb}
                  onChange={(e) =>
                    update({ eqTrebleDb: parseFloat(e.target.value) })
                  }
                  className="studio-slider w-full"
                />
              </div>
            </div>
          </div>

          {/* Compressor */}
          <div className="border-t border-[#232830] pt-4">
            <label className="mb-3 flex items-center gap-2 text-xs font-medium text-[#E2E8F0] cursor-pointer">
              <input
                type="checkbox"
                checked={f.compressorEnabled}
                onChange={(e) =>
                  update({ compressorEnabled: e.target.checked })
                }
                className="h-4 w-4 accent-[#3B82F6]"
              />
              Compresseur dynamique (Évite la saturation)
            </label>
            <div
              className={`grid grid-cols-1 gap-4 sm:grid-cols-2 ${!f.compressorEnabled ? 'opacity-40' : ''}`}
            >
              <div>
                <div className="mb-1 flex justify-between text-xs text-[#94A3B8]">
                  <span>Seuil</span>
                  <span className="font-mono tabular-nums">
                    {f.compressorThresholdDb} dB
                  </span>
                </div>
                <input
                  type="range"
                  min={-48}
                  max={0}
                  step={1}
                  disabled={!f.compressorEnabled}
                  value={f.compressorThresholdDb}
                  onChange={(e) =>
                    update({
                      compressorThresholdDb: parseFloat(e.target.value),
                    })
                  }
                  className="studio-slider w-full"
                />
              </div>
              <div>
                <div className="mb-1 flex justify-between text-xs text-[#94A3B8]">
                  <span>Ratio</span>
                  <span className="font-mono tabular-nums">
                    {f.compressorRatio}:1
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={16}
                  step={0.5}
                  disabled={!f.compressorEnabled}
                  value={f.compressorRatio}
                  onChange={(e) =>
                    update({ compressorRatio: parseFloat(e.target.value) })
                  }
                  className="studio-slider w-full"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-[#232830] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] rounded-lg bg-[#3B82F6] px-5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#2563EB]"
          >
            Terminer
          </button>
        </div>
      </div>
    </div>
  );
};

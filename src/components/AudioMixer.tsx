import React, { useEffect, useRef } from 'react';
import {
  Headphones,
  Mic,
  MicOff,
  Radio,
  SlidersHorizontal,
  Tv,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { StudioAudioEngine } from '../engine/audioEngine';
import { MediaDeviceOption } from '../engine/mediaManager';
import { AudioBusSettings, AudioChannelId, AudioChannelState } from '../types/studio';

interface AudioMixerProps {
  channels: AudioChannelState[];
  audioEngine: StudioAudioEngine;
  micActive: boolean;
  screenAudioActive: boolean;
  onToggleMic: () => void;
  onUpdateChannel: (
    id: AudioChannelId,
    patch: Partial<AudioChannelState>
  ) => void;
  onOpenFilters: (id: AudioChannelId) => void;
  microphones?: MediaDeviceOption[];
  onSelectMicrophone?: (deviceId: string, label: string) => void;
  audioBuses?: AudioBusSettings;
  onUpdateAudioBuses?: (patch: Partial<AudioBusSettings>) => void;
  compact?: boolean;
}

function dbToPercent(db: number): number {
  const clamped = Math.max(-60, Math.min(0, db));
  return ((clamped + 60) / 60) * 100;
}

function volumeToDbLabel(vol: number, muted: boolean): string {
  if (muted || vol <= 0.001) return '-∞ dB';
  const db = 20 * Math.log10(vol);
  return `${db > 0 ? '+' : ''}${db.toFixed(1)} dB`;
}

export const AudioMixer: React.FC<AudioMixerProps> = ({
  channels,
  audioEngine,
  micActive,
  screenAudioActive,
  onToggleMic,
  onUpdateChannel,
  onOpenFilters,
  microphones = [],
  onSelectMicrophone,
  audioBuses,
  onUpdateAudioBuses,
  compact = false,
}) => {
  const barRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const holdRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const dbRefs = useRef<Record<string, HTMLSpanElement | null>>({});
  const gateRefs = useRef<Record<string, HTMLSpanElement | null>>({});

  useEffect(() => {
    let rafId = 0;

    const tick = () => {
      for (const ch of channels) {
        const snap = audioEngine.sampleMeter(ch.id);
        const pct = ch.muted ? 0 : dbToPercent(snap.rmsDb);
        const peakPct = ch.muted ? 0 : dbToPercent(snap.peakHoldDb);

        const barEl = barRefs.current[ch.id];
        if (barEl) {
          barEl.style.width = `${pct.toFixed(1)}%`;
        }
        const holdEl = holdRefs.current[ch.id];
        if (holdEl) {
          holdEl.style.left = `${peakPct.toFixed(1)}%`;
          holdEl.style.opacity = peakPct > 1 ? '1' : '0';
        }
        const dbEl = dbRefs.current[ch.id];
        if (dbEl) {
          const shown = ch.muted ? -60 : snap.peakDb;
          dbEl.textContent = shown <= -59 ? '-∞' : `${shown.toFixed(0)} dB`;
        }
        const gateEl = gateRefs.current[ch.id];
        if (gateEl) {
          gateEl.style.opacity =
            ch.filters.noiseGateEnabled && snap.gateClosed ? '0.9' : '0.35';
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [audioEngine, channels]);

  return (
    <div className={`flex flex-col ${compact ? 'gap-3' : 'gap-2.5'}`}>
      {channels.map((ch) => {
        const isMic = ch.id === 'mic';
        const isConnected = isMic ? micActive : screenAudioActive;
        const activeFilterCount =
          (ch.filters.highPassEnabled ? 1 : 0) +
          (ch.filters.lowPassEnabled ? 1 : 0) +
          (ch.filters.noiseGateEnabled ? 1 : 0) +
          (ch.filters.eqEnabled ? 1 : 0) +
          (ch.filters.compressorEnabled ? 1 : 0);

        return (
          <div
            key={ch.id}
            className="border-b border-[#232830] pb-2.5 last:border-b-0 last:pb-0"
          >
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <div className="flex items-center gap-2 min-w-0">
                {isMic ? (
                  <button
                    type="button"
                    onClick={onToggleMic}
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border transition-colors ${
                      micActive
                        ? 'border-[#16A34A]/40 bg-[#16A34A]/15 text-[#4ADE80]'
                        : 'border-[#2C333F] bg-[#1A1E24] text-[#94A3B8] hover:text-white'
                    }`}
                    title={micActive ? 'Couper le micro' : 'Activer le micro'}
                    aria-label={micActive ? 'Couper le micro' : 'Activer le micro'}
                  >
                    {micActive ? (
                      <Mic className="h-3.5 w-3.5" />
                    ) : (
                      <MicOff className="h-3.5 w-3.5" />
                    )}
                  </button>
                ) : (
                  <div
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border ${
                      screenAudioActive
                        ? 'border-[#3B82F6]/40 bg-[#3B82F6]/15 text-[#60A5FA]'
                        : 'border-[#262B34] bg-[#171B21] text-[#64748B]'
                    }`}
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                  </div>
                )}

                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-xs font-medium text-[#E2E8F0]">
                      {ch.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-[#64748B] font-mono tabular-nums">
                    <span>
                      {isConnected
                        ? volumeToDbLabel(ch.volume, ch.muted)
                        : isMic
                          ? 'Inactif'
                          : 'Aucun flux'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span
                      ref={(el) => {
                        gateRefs.current[ch.id] = el;
                      }}
                      className="text-[#94A3B8] transition-opacity"
                    >
                      {activeFilterCount} filtre{activeFilterCount > 1 ? 's' : ''}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <span
                  ref={(el) => {
                    dbRefs.current[ch.id] = el;
                  }}
                  className="font-mono text-[11px] tabular-nums text-[#94A3B8] w-11 text-right"
                >
                  -∞
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateChannel(ch.id, { monitoring: !ch.monitoring })
                  }
                  className={`flex h-8 w-8 lg:h-7 lg:w-7 items-center justify-center rounded-md transition-colors ${
                    ch.monitoring
                      ? 'bg-[#3B82F6]/20 text-[#60A5FA]'
                      : 'text-[#64748B] hover:bg-[#232830] hover:text-[#E2E8F0]'
                  }`}
                  title="Écoute directe (Monitoring)"
                  aria-label="Écoute directe"
                >
                  <Headphones className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenFilters(ch.id)}
                  className="flex h-8 w-8 lg:h-7 lg:w-7 items-center justify-center rounded-md text-[#94A3B8] transition-colors hover:bg-[#232830] hover:text-white"
                  title="Filtres audio temps réel"
                  aria-label="Filtres audio temps réel"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateChannel(ch.id, { muted: !ch.muted })}
                  className={`flex h-8 w-8 lg:h-7 lg:w-7 items-center justify-center rounded-md transition-colors ${
                    ch.muted
                      ? 'bg-[#E53935]/20 text-[#F87171]'
                      : 'text-[#94A3B8] hover:bg-[#232830] hover:text-white'
                  }`}
                  title={ch.muted ? 'Réactiver le son' : 'Couper le son'}
                  aria-label={ch.muted ? 'Réactiver le son' : 'Couper le son'}
                >
                  {ch.muted ? (
                    <VolumeX className="h-3.5 w-3.5" />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>

            {/* Real-time stereo dB VU meter bar */}
            <div className="relative h-2 w-full overflow-hidden rounded-full bg-[#090B0E]">
              <div
                ref={(el) => {
                  barRefs.current[ch.id] = el;
                }}
                className="h-full transition-[width] duration-75 ease-out"
                style={{
                  width: '0%',
                  background:
                    'linear-gradient(90deg, #16A34A 0%, #16A34A 68%, #D97706 84%, #DC2626 98%)',
                }}
              />
              <div
                ref={(el) => {
                  holdRefs.current[ch.id] = el;
                }}
                className="absolute top-0 bottom-0 w-0.5 bg-white opacity-0 transition-opacity"
                style={{ left: '0%' }}
              />
            </div>

            {/* dB tick marks + volume fader */}
            <div className="mt-1.5 flex items-center gap-2">
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.01}
                value={ch.muted ? 0 : ch.volume}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  onUpdateChannel(ch.id, {
                    volume: val,
                    muted: val === 0 ? true : false,
                  });
                }}
                className="studio-slider flex-1"
                aria-label={`Volume ${ch.name}`}
              />
              <span className="font-mono text-[10px] tabular-nums text-[#64748B] w-9 text-right">
                {Math.round((ch.muted ? 0 : ch.volume) * 100)}%
              </span>
            </div>

            {isMic && onSelectMicrophone && microphones.length > 0 && (
              <div className="mt-1.5">
                <select
                  value={ch.deviceId || ''}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    const found = microphones.find((m) => m.deviceId === nextId);
                    onSelectMicrophone(nextId, found?.label || 'Microphone');
                  }}
                  aria-label="Choisir le microphone"
                  className="w-full min-h-[28px] rounded border border-[#262B34] bg-[#0F1216] px-2 text-[11px] text-[#CBD5E1] outline-none focus:border-[#3B82F6] cursor-pointer"
                >
                  <option value="">Micro par défaut</option>
                  {microphones.map((m, idx) => (
                    <option key={m.deviceId || idx} value={m.deviceId}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        );
      })}

      {/* Independent Output Buses: decouple local audition from Studio, Radio & TV outputs */}
      {audioBuses && onUpdateAudioBuses && (
        <div className="mt-1 space-y-2 border-t border-[#262B34] pt-2.5">
          <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">
            <span>Sorties séparées (Bus)</span>
            <span className="font-normal normal-case text-[#64748B]">0–200%</span>
          </div>
          {(
            [
              {
                key: 'studio',
                label: 'Logiciel / Direct',
                gain: audioBuses.studioOutGain,
                muted: audioBuses.studioOutMuted,
                icon: <Volume2 className="h-3 w-3 text-[#60A5FA]" />,
                gainField: 'studioOutGain' as const,
                muteField: 'studioOutMuted' as const,
              },
              {
                key: 'monitor',
                label: 'Écoute locale (Casque)',
                gain: audioBuses.monitorGain,
                muted: audioBuses.monitorMuted,
                icon: <Headphones className="h-3 w-3 text-amber-400" />,
                gainField: 'monitorGain' as const,
                muteField: 'monitorMuted' as const,
              },
              {
                key: 'radio',
                label: 'Sortie Radio',
                gain: audioBuses.radioOutGain,
                muted: audioBuses.radioOutMuted,
                icon: <Radio className="h-3 w-3 text-pink-400" />,
                gainField: 'radioOutGain' as const,
                muteField: 'radioOutMuted' as const,
              },
              {
                key: 'tv',
                label: 'Sortie TV',
                gain: audioBuses.tvOutGain,
                muted: audioBuses.tvOutMuted,
                icon: <Tv className="h-3 w-3 text-[#4ADE80]" />,
                gainField: 'tvOutGain' as const,
                muteField: 'tvOutMuted' as const,
              },
            ] as const
          ).map((bus) => (
            <div key={bus.key} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="flex items-center gap-1.5 truncate text-[#CBD5E1]">
                  {bus.icon}
                  <span className="truncate">{bus.label}</span>
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="w-9 text-right font-mono text-[10px] tabular-nums text-[#94A3B8]">
                    {bus.muted ? '0%' : `${Math.round(bus.gain * 100)}%`}
                  </span>
                  <button
                    type="button"
                    onClick={() => onUpdateAudioBuses({ [bus.muteField]: !bus.muted })}
                    className={`flex h-5 w-5 items-center justify-center rounded transition-colors ${
                      bus.muted
                        ? 'bg-[#E53935]/20 text-[#F87171]'
                        : 'text-[#64748B] hover:bg-[#232830] hover:text-white'
                    }`}
                    title={bus.muted ? `Réactiver ${bus.label}` : `Couper ${bus.label}`}
                    aria-label={bus.muted ? `Réactiver ${bus.label}` : `Couper ${bus.label}`}
                  >
                    {bus.muted ? <VolumeX className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
                  </button>
                </div>
              </div>
              <input
                type="range"
                min={0}
                max={2}
                step={0.05}
                value={bus.muted ? 0 : bus.gain}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  onUpdateAudioBuses({
                    [bus.gainField]: val,
                    [bus.muteField]: val === 0,
                  });
                }}
                className="studio-slider w-full"
                aria-label={bus.label}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

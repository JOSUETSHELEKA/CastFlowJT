import React, { useCallback, useEffect, useState } from 'react';
import {
  Camera,
  Check,
  Mic,
  Monitor,
  Plus,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  EnumeratedMediaDevices,
  listMediaDevices,
  requestMediaPermissions,
} from '../engine/mediaManager';

interface DevicesModalProps {
  onClose: () => void;
  activeMicDeviceId?: string;
  micActive: boolean;
  activeCameraDeviceIds: Set<string>;
  onAddCameraDevice: (deviceId: string, label: string) => void;
  onSelectMicDevice: (deviceId: string, label: string) => void;
  onToggleScreen: () => void;
  onDevicesUpdated?: (devices: EnumeratedMediaDevices) => void;
}

export const DevicesModal: React.FC<DevicesModalProps> = ({
  onClose,
  activeMicDeviceId,
  micActive,
  activeCameraDeviceIds,
  onAddCameraDevice,
  onSelectMicDevice,
  onToggleScreen,
  onDevicesUpdated,
}) => {
  const [devices, setDevices] = useState<EnumeratedMediaDevices>({
    cameras: [],
    microphones: [],
    speakers: [],
    hasLabels: false,
  });
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const next = await listMediaDevices();
      setDevices(next);
      onDevicesUpdated?.(next);
    } finally {
      setLoading(false);
    }
  }, [onDevicesUpdated]);

  useEffect(() => {
    void refresh();
    const md = navigator.mediaDevices;
    if (!md?.addEventListener) return;
    const onChange = () => void refresh();
    md.addEventListener('devicechange', onChange);
    return () => md.removeEventListener('devicechange', onChange);
  }, [refresh]);

  const handleGrantAndRefresh = async () => {
    setLoading(true);
    await requestMediaPermissions();
    await refresh();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="devices-modal-title"
    >
      <div className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-[#262B34] bg-[#13161B] text-[#F1F5F9] sm:rounded-xl">
        <div className="flex items-center justify-between gap-4 border-b border-[#232830] px-5 py-4 shrink-0">
          <div>
            <h2
              id="devices-modal-title"
              className="font-[Manrope] text-base font-semibold text-white"
            >
              Périphériques de capture &amp; audio
            </h2>
            <p className="text-xs text-[#94A3B8]">
              Ajoutez vos webcams, cartes HDMI/USB, écrans et microphones en un
              clic
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void refresh()}
              className="flex h-8 items-center gap-1.5 rounded-md border border-[#2C333F] bg-[#1A1E24] px-2.5 text-xs font-medium text-[#CBD5E1] hover:bg-[#232830] hover:text-white"
              title="Rafraîchir la liste des périphériques"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
              />
              <span className="hidden sm:inline">Rafraîchir</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-md text-[#94A3B8] hover:bg-[#232830] hover:text-white"
              aria-label="Fermer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {!devices.hasLabels && (
            <div className="flex flex-col gap-2.5 rounded-lg border border-amber-500/35 bg-amber-500/10 p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5 text-xs text-amber-100">
                <ShieldCheck className="h-4 w-4 shrink-0 text-amber-300 mt-0.5" />
                <span>
                  Autorisez l’accès caméra/micro pour afficher les noms exacts
                  de vos périphériques branchés.
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleGrantAndRefresh()}
                className="min-h-[34px] shrink-0 rounded-md bg-amber-500/20 border border-amber-400/40 px-3 text-xs font-semibold text-amber-100 hover:bg-amber-500/30 whitespace-nowrap"
              >
                Détecter les noms
              </button>
            </div>
          )}

          {/* Video capture devices */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <Camera className="h-4 w-4 text-[#60A5FA]" />
                <span>
                  Caméras &amp; cartes de capture ({devices.cameras.length})
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  onToggleScreen();
                  onClose();
                }}
                className="flex min-h-[30px] items-center gap-1.5 rounded-md border border-[#2C333F] bg-[#1A1E24] px-2.5 text-[11px] font-medium text-[#CBD5E1] hover:border-[#3B82F6]/60 hover:text-white"
              >
                <Monitor className="h-3.5 w-3.5 text-[#93C5FD]" />
                <span>+ Capture d’écran</span>
              </button>
            </div>

            {devices.cameras.length === 0 ? (
              <div className="rounded-lg border border-[#232830] bg-[#161A20] p-4 text-center text-xs text-[#94A3B8]">
                Aucune caméra ou carte de capture détectée. Branchez un
                périphérique puis cliquez sur <strong>Rafraîchir</strong>.
              </div>
            ) : (
              <div className="space-y-1.5">
                {devices.cameras.map((cam, idx) => {
                  const isActive = activeCameraDeviceIds.has(cam.deviceId);
                  return (
                    <div
                      key={cam.deviceId || `cam-${idx}`}
                      className="flex items-center justify-between gap-3 rounded-lg border border-[#232830] bg-[#161A20] px-3.5 py-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-medium text-white">
                          {cam.label}
                        </div>
                        <div className="text-[11px] text-[#64748B]">
                          {isActive
                            ? 'Active dans la scène'
                            : 'Disponible — prêt à ajouter'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onAddCameraDevice(cam.deviceId, cam.label)}
                        className={`flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                          isActive
                            ? 'border border-[#16A34A]/50 bg-[#16A34A]/15 text-[#4ADE80]'
                            : 'bg-[#3B82F6] text-white hover:bg-[#2563EB]'
                        }`}
                      >
                        {isActive ? (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            <span>Ajouter aussi</span>
                          </>
                        ) : (
                          <>
                            <Plus className="h-3.5 w-3.5" />
                            <span>Ajouter</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Audio input devices */}
          <section className="space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-white">
              <Mic className="h-4 w-4 text-[#22C55E]" />
              <span>
                Microphones &amp; interfaces audio ({devices.microphones.length})
              </span>
            </div>

            {devices.microphones.length === 0 ? (
              <div className="rounded-lg border border-[#232830] bg-[#161A20] p-4 text-center text-xs text-[#94A3B8]">
                Aucun microphone détecté. Vérifiez les branchements puis
                cliquez sur <strong>Rafraîchir</strong>.
              </div>
            ) : (
              <div className="space-y-1.5">
                {devices.microphones.map((mic, idx) => {
                  const selected =
                    micActive &&
                    (activeMicDeviceId === mic.deviceId ||
                      (!activeMicDeviceId && idx === 0));
                  return (
                    <div
                      key={mic.deviceId || `mic-${idx}`}
                      className="flex items-center justify-between gap-3 rounded-lg border border-[#232830] bg-[#161A20] px-3.5 py-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-medium text-white">
                          {mic.label}
                        </div>
                        <div className="text-[11px] text-[#64748B]">
                          {selected
                            ? 'Source micro active avec filtres temps réel'
                            : 'Entrée audio prête'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onSelectMicDevice(mic.deviceId, mic.label)
                        }
                        className={`flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                          selected
                            ? 'border border-[#16A34A]/50 bg-[#16A34A]/15 text-[#4ADE80]'
                            : 'border border-[#2C333F] bg-[#1E232B] text-[#E2E8F0] hover:border-[#3B82F6]/60 hover:text-white'
                        }`}
                      >
                        {selected ? (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            <span>Actif</span>
                          </>
                        ) : (
                          <span>Utiliser</span>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        <div className="flex justify-end border-t border-[#232830] px-5 py-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] rounded-lg border border-[#2C333F] px-4 text-xs font-medium text-[#CBD5E1] hover:bg-[#1E232B] hover:text-white"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
};

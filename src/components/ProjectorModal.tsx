import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Maximize2,
  Monitor,
  Smartphone,
  Square,
  Tv,
  Wifi,
  X,
} from 'lucide-react';
import { Scene } from '../types/studio';

export interface ProjectorConfig {
  active: boolean;
  roomId: string;
  target: 'program' | 'preview' | string; // 'program', 'preview', or scene.id
  fps: 15 | 10 | 5;
  quality: number; // 0.45..0.85
}

interface ProjectorModalProps {
  scenes: Scene[];
  config: ProjectorConfig;
  viewersCount: number;
  connected: boolean;
  onChangeConfig: (patch: Partial<ProjectorConfig>) => void;
  onEnterLocalFullscreen: (target: 'program' | 'preview' | string) => void;
  onClose: () => void;
}

export const ProjectorModal: React.FC<ProjectorModalProps> = ({
  scenes,
  config,
  viewersCount,
  connected,
  onChangeConfig,
  onEnterLocalFullscreen,
  onClose,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [lanUrls, setLanUrls] = useState<string[]>([]);
  const [useLanUrl, setUseLanUrl] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/network/info')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { lanIps?: string[]; port?: number } | null) => {
        if (!active || !data?.lanIps?.length) return;
        const port = data.port || 3000;
        setLanUrls(data.lanIps.map((ip) => `http://${ip}:${port}`));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const origin =
    useLanUrl && lanUrls[0]
      ? lanUrls[0]
      : typeof window !== 'undefined'
        ? window.location.origin
        : '';
  const projectorUrl = `${origin}/?projector=${encodeURIComponent(config.roomId)}&view=${encodeURIComponent(config.target)}`;

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(projectorUrl, {
      margin: 1,
      width: 220,
      color: { dark: '#0B0F17', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [projectorUrl]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(projectorUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const targetLabel =
    config.target === 'program'
      ? 'Programme (Direct)'
      : config.target === 'preview'
        ? 'Aperçu'
        : config.target === 'cameras'
          ? 'Retour Caméras'
          : scenes.find((s) => s.id === config.target)?.name || 'Scène';

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-[#262B34] bg-[#13161B] text-[#F1F5F9] sm:rounded-xl">
        <div className="flex items-center justify-between gap-4 border-b border-[#232830] px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <Tv className="h-4 w-4 text-[#60A5FA] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-[Manrope] text-base font-semibold text-white truncate">
                Projecteur d’écran, scène & téléphone
              </h2>
              <p className="text-xs text-[#94A3B8]">
                Projetez le Direct, l’Aperçu, le retour caméras ou une scène vers un autre écran ou mobile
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
          {/* Source target selector */}
          <div>
            <label className="mb-2 block text-xs font-semibold text-[#CBD5E1]">
              Que souhaitez-vous projeter ?
            </label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => onChangeConfig({ target: 'program' })}
                className={`min-h-[40px] rounded-lg border px-3 text-left text-xs font-medium transition-colors ${
                  config.target === 'program'
                    ? 'border-[#E53935] bg-[#E53935]/15 text-white'
                    : 'border-[#262B34] bg-[#181C22] text-[#CBD5E1] hover:border-[#3A4352]'
                }`}
              >
                Programme (Direct)
              </button>
              <button
                type="button"
                onClick={() => onChangeConfig({ target: 'preview' })}
                className={`min-h-[40px] rounded-lg border px-3 text-left text-xs font-medium transition-colors ${
                  config.target === 'preview'
                    ? 'border-[#16A34A] bg-[#16A34A]/15 text-white'
                    : 'border-[#262B34] bg-[#181C22] text-[#CBD5E1] hover:border-[#3A4352]'
                }`}
              >
                Aperçu en cours
              </button>
              <button
                type="button"
                onClick={() => onChangeConfig({ target: 'cameras' })}
                className={`min-h-[40px] rounded-lg border px-3 text-left text-xs font-medium transition-colors ${
                  config.target === 'cameras'
                    ? 'border-[#8B5CF6] bg-[#8B5CF6]/20 text-white'
                    : 'border-[#262B34] bg-[#181C22] text-[#CBD5E1] hover:border-[#3A4352]'
                }`}
              >
                Retour Caméras
              </button>
              {scenes.map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => onChangeConfig({ target: sc.id })}
                  className={`min-h-[40px] truncate rounded-lg border px-3 text-left text-xs font-medium transition-colors ${
                    config.target === sc.id
                      ? 'border-[#3B82F6] bg-[#3B82F6]/20 text-white'
                      : 'border-[#262B34] bg-[#181C22] text-[#CBD5E1] hover:border-[#3A4352]'
                  }`}
                >
                  Scène : {sc.name}
                </button>
              ))}
            </div>
          </div>

          {/* Local fullscreen projector */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#232830] bg-[#181C22] p-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <Monitor className="h-4 w-4 text-[#60A5FA]" />
                <span>Projection plein écran (cet écran ou vidéoprojecteur)</span>
              </div>
              <p className="mt-1 text-[11px] text-[#94A3B8]">
                Affiche « {targetLabel} » seul en plein écran sans boutons (appuyez sur Échap pour quitter).
              </p>
            </div>
            <button
              type="button"
              onClick={() => onEnterLocalFullscreen(config.target)}
              className="flex min-h-[38px] items-center gap-1.5 rounded-md bg-[#3B82F6] px-4 text-xs font-semibold text-white hover:bg-[#2563EB] whitespace-nowrap"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              <span>Plein écran</span>
            </button>
          </div>

          {/* Phone & second-screen network projection */}
          <div className="rounded-lg border border-[#232830] bg-[#181C22] p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <Smartphone className="h-4 w-4 text-[#4ADE80]" />
                <span>Projeter sur un téléphone ou un 2ᵉ écran (lien isolé)</span>
              </div>
              <button
                type="button"
                onClick={() => onChangeConfig({ active: !config.active })}
                className={`flex min-h-[34px] items-center gap-1.5 rounded-md px-3.5 text-xs font-semibold text-white transition-colors whitespace-nowrap ${
                  config.active
                    ? 'bg-[#E53935] hover:bg-[#DC2626]'
                    : 'bg-[#16A34A] hover:bg-[#15803D]'
                }`}
              >
                {config.active ? (
                  <>
                    <Square className="h-3 w-3 fill-current" />
                    <span>Arrêter l’envoi</span>
                  </>
                ) : (
                  <>
                    <Tv className="h-3.5 w-3.5" />
                    <span>Démarrer la projection</span>
                  </>
                )}
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-[170px_1fr] items-center">
              <div className="mx-auto flex h-[170px] w-[170px] items-center justify-center rounded-lg bg-white p-2">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="QR code projecteur"
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <span className="text-[11px] text-slate-600">Chargement…</span>
                )}
              </div>

              <div className="space-y-3 min-w-0">
                <p className="text-xs leading-relaxed text-[#CBD5E1]">
                  Scannez ce QR code avec un téléphone ou ouvrez ce lien sur un deuxième ordinateur/écran. Il affiche <strong>uniquement</strong> la vidéo projetée (jamais l’interface du studio).
                </p>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={projectorUrl}
                    className="min-w-0 flex-1 rounded-md border border-[#2C333F] bg-[#0D0F12] px-2.5 py-2 font-mono text-[11px] text-[#E2E8F0]"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className="flex min-h-[34px] shrink-0 items-center gap-1 rounded-md border border-[#2C333F] bg-[#13161B] px-3 text-xs font-medium text-white hover:bg-[#232830]"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#4ADE80]" />
                        <span>Copié</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copier</span>
                      </>
                    )}
                  </button>
                </div>

                {lanUrls.length > 0 && (
                  <label className="flex cursor-pointer items-center gap-2 text-[11px] text-[#94A3B8]">
                    <input
                      type="checkbox"
                      checked={useLanUrl}
                      onChange={(e) => setUseLanUrl(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[#3B82F6]"
                    />
                    <Wifi className="h-3 w-3 text-[#60A5FA]" />
                    <span>Utiliser l’adresse Wi-Fi locale ({lanUrls[0]})</span>
                  </label>
                )}

                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <label className="text-[11px] text-[#94A3B8]">
                    <span className="mb-1 block">Cadence réseau</span>
                    <select
                      value={config.fps}
                      onChange={(e) =>
                        onChangeConfig({
                          fps: Number(e.target.value) as 15 | 10 | 5,
                        })
                      }
                      className="w-full min-h-[32px] rounded border border-[#2C333F] bg-[#0D0F12] px-2 text-xs text-white"
                    >
                      <option value={15}>15 IPS (Fluide Wi-Fi)</option>
                      <option value={10}>10 IPS (Équilibré)</option>
                      <option value={5}>5 IPS (Économie data)</option>
                    </select>
                  </label>
                  <label className="text-[11px] text-[#94A3B8]">
                    <span className="mb-1 block">
                      Qualité image ({Math.round(config.quality * 100)}%)
                    </span>
                    <input
                      type="range"
                      min={0.45}
                      max={0.85}
                      step={0.05}
                      value={config.quality}
                      onChange={(e) =>
                        onChangeConfig({ quality: Number(e.target.value) })
                      }
                      className="studio-slider mt-2 w-full"
                    />
                  </label>
                </div>

                <div className="font-mono text-[11px] tabular-nums text-[#94A3B8]">
                  {config.active
                    ? connected
                      ? `Projection active · ${viewersCount} écran(s) connecté(s)`
                      : 'Connexion au relais de projection…'
                    : 'Projection arrêtée — cliquez sur Démarrer la projection'}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end border-t border-[#232830] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] rounded-md border border-[#2C333F] bg-[#1A1E24] px-4 text-xs font-medium text-white hover:bg-[#232830]"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
};

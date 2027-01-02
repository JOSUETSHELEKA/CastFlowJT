import React, { useState } from 'react';
import {
  Check,
  Copy,
  Maximize2,
  Minimize2,
  Plus,
  Radio,
  Trash2,
  Tv,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { FollowedChannel } from '../types/studio';
import {
  buildMultiviewSecondScreenUrl,
  parseStreamLink,
} from '../utils/streamLinks';
import { ChannelPlayer } from './ChannelPlayer';

interface MultiviewWallProps {
  channels: FollowedChannel[];
  standalone?: boolean;
  onAddChannel: (name: string, url: string) => boolean;
  onRemoveChannel: (id: string) => void;
  onToggleMute: (id: string) => void;
  onSendToStudio?: (channel: FollowedChannel) => void;
  onClose?: () => void;
}

export const MultiviewWall: React.FC<MultiviewWallProps> = ({
  channels,
  standalone = false,
  onAddChannel,
  onRemoveChannel,
  onToggleMute,
  onSendToStudio,
  onClose,
}) => {
  const [nameInput, setNameInput] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const focusedChannel = focusedId
    ? channels.find((c) => c.id === focusedId) || null
    : null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedUrl = urlInput.trim();
    const parsed = parseStreamLink(cleanedUrl);
    if (!parsed) {
      setFormError(
        'Entrez un lien https:// valide (YouTube, Twitch, Kick, Facebook, Vimeo, .m3u8 ou .mp4).'
      );
      return;
    }
    const label = nameInput.trim() || parsed.providerLabel;
    const ok = onAddChannel(label, cleanedUrl);
    if (ok) {
      setNameInput('');
      setUrlInput('');
      setFormError(null);
    }
  };

  const handleCopySecondScreen = async () => {
    try {
      await navigator.clipboard.writeText(buildMultiviewSecondScreenUrl());
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore
    }
  };

  const gridColsClass =
    channels.length <= 1
      ? 'grid-cols-1'
      : channels.length === 2
        ? 'grid-cols-1 md:grid-cols-2'
        : channels.length <= 4
          ? 'grid-cols-1 sm:grid-cols-2'
          : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';

  return (
    <div
      className={`${
        standalone ? 'h-dvh w-full' : 'fixed inset-0 z-50'
      } flex flex-col bg-[#0D0F12] text-[#F1F5F9]`}
    >
      {/* Header */}
      <header className="pt-safe flex h-12 shrink-0 items-center justify-between gap-3 border-b border-[#232830] bg-[#13161B] px-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <Tv className="h-4 w-4 text-[#60A5FA] shrink-0" />
          <div className="min-w-0">
            <h1 className="font-[Manrope] text-sm font-bold text-white truncate">
              {standalone
                ? 'JT STUDIO 2026 — Écran de suivi des chaînes'
                : `Suivi des chaînes (${channels.length})`}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!standalone && (
            <button
              type="button"
              onClick={() => void handleCopySecondScreen()}
              className="flex min-h-[32px] items-center gap-1.5 rounded-md border border-[#2C333F] bg-[#1A1E24] px-2.5 text-xs font-medium text-[#E2E8F0] hover:bg-[#232830] whitespace-nowrap"
              title="Copier le lien à ouvrir sur un 2e écran, tablette ou téléphone"
            >
              {copiedLink ? (
                <Check className="h-3.5 w-3.5 text-[#4ADE80]" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">
                {copiedLink ? 'Lien copié' : 'Lien 2e écran'}
              </span>
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-md text-[#94A3B8] hover:bg-[#232830] hover:text-white"
              aria-label="Fermer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </header>

      {/* Add Channel Bar */}
      <form
        onSubmit={handleSubmit}
        className="flex shrink-0 flex-col gap-2 border-b border-[#232830] bg-[#111419] px-4 py-2.5 sm:flex-row sm:items-center"
      >
        <input
          type="text"
          maxLength={40}
          value={nameInput}
          onChange={(e) => setNameInput(e.target.value)}
          placeholder="Nom de la chaîne (ex. Chaîne info)"
          className="min-h-[36px] rounded-md border border-[#2C333F] bg-[#0D0F12] px-3 text-xs text-white placeholder:text-[#64748B] outline-none focus:border-[#3B82F6] sm:w-52"
        />
        <input
          type="url"
          value={urlInput}
          onChange={(e) => {
            setUrlInput(e.target.value);
            if (formError) setFormError(null);
          }}
          placeholder="Collez un lien YouTube, Twitch, Kick, Facebook, Vimeo ou .m3u8..."
          className="min-h-[36px] flex-1 rounded-md border border-[#2C333F] bg-[#0D0F12] px-3 font-mono text-xs text-white placeholder:text-[#64748B] outline-none focus:border-[#3B82F6]"
        />
        <button
          type="submit"
          className="flex min-h-[36px] items-center justify-center gap-1.5 rounded-md bg-[#3B82F6] px-4 text-xs font-semibold text-white hover:bg-[#2563EB] whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Suivre la chaîne</span>
        </button>
      </form>

      {formError && (
        <div className="shrink-0 border-b border-[#E53935]/40 bg-[#1F1214] px-4 py-1.5 text-xs text-[#FCA5A5]">
          {formError}
        </div>
      )}

      {/* Multiview Grid or Focused Fullscreen Channel */}
      <main className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4">
        {channels.length === 0 ? (
          <div className="flex h-full min-h-[260px] flex-col items-center justify-center rounded-xl border border-dashed border-[#2C333F] bg-[#13161B] p-6 text-center">
            <Tv className="h-8 w-8 text-[#64748B]" />
            <h2 className="mt-3 font-[Manrope] text-base font-semibold text-white">
              Aucune chaîne suivie pour l’instant
            </h2>
            <p className="mt-1 max-w-md text-xs text-[#94A3B8]">
              Ajoutez un lien partagé ci-dessus pour surveiller plusieurs directs simultanément ici — ou ouvrez le <strong>Lien 2e écran</strong> sur une tablette, un téléphone ou un autre moniteur.
            </p>
          </div>
        ) : focusedChannel ? (
          <div className="flex h-full flex-col overflow-hidden rounded-lg border border-[#3B82F6]/60 bg-black">
            <div className="flex items-center justify-between gap-2 border-b border-[#232830] bg-[#13161B] px-3 py-2 text-xs">
              <span className="truncate font-semibold text-white">
                {focusedChannel.name}
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                {onSendToStudio && (
                  <button
                    type="button"
                    onClick={() => onSendToStudio(focusedChannel)}
                    className="flex h-7 items-center gap-1 rounded bg-[#E53935] px-2.5 text-[11px] font-semibold text-white hover:bg-[#DC2626]"
                  >
                    <Radio className="h-3 w-3" />
                    <span>Diffuser</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onToggleMute(focusedChannel.id)}
                  className="flex h-7 w-7 items-center justify-center rounded bg-[#1A1E24] text-[#CBD5E1] hover:text-white"
                  aria-label={focusedChannel.muted ? 'Activer le son' : 'Couper le son'}
                >
                  {focusedChannel.muted ? (
                    <VolumeX className="h-3.5 w-3.5 text-[#F87171]" />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5 text-[#4ADE80]" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setFocusedId(null)}
                  className="flex h-7 items-center gap-1 rounded border border-[#2C333F] bg-[#1A1E24] px-2 text-[11px] text-[#E2E8F0]"
                >
                  <Minimize2 className="h-3 w-3" />
                  <span>Grille</span>
                </button>
              </div>
            </div>
            <div className="flex-1 min-h-0">
              <ChannelPlayer
                url={focusedChannel.url}
                title={focusedChannel.name}
                muted={focusedChannel.muted}
                className="h-full w-full"
              />
            </div>
          </div>
        ) : (
          <div className={`grid gap-3 ${gridColsClass}`}>
            {channels.map((ch) => {
              const info = parseStreamLink(ch.url);
              return (
                <div
                  key={ch.id}
                  className="flex flex-col overflow-hidden rounded-lg border border-[#262B34] bg-[#13161B]"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-[#232830] px-3 py-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="truncate font-semibold text-white">
                        {ch.name}
                      </span>
                      <span className="text-[11px] text-[#64748B] shrink-0">
                        · {info?.providerLabel || 'Lien'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {onSendToStudio && (
                        <button
                          type="button"
                          onClick={() => onSendToStudio(ch)}
                          className="flex h-7 items-center gap-1 rounded bg-[#E53935]/90 px-2 text-[11px] font-semibold text-white hover:bg-[#DC2626] whitespace-nowrap"
                          title="Ajouter automatiquement dans Sources et charger en Aperçu (prêt pour Transition vers Direct)"
                        >
                          <Radio className="h-3 w-3" />
                          <span>Diffuser</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onToggleMute(ch.id)}
                        className="flex h-7 w-7 items-center justify-center rounded text-[#94A3B8] hover:bg-[#232830] hover:text-white"
                        title={ch.muted ? 'Activer le son' : 'Couper le son'}
                      >
                        {ch.muted ? (
                          <VolumeX className="h-3.5 w-3.5 text-[#F87171]" />
                        ) : (
                          <Volume2 className="h-3.5 w-3.5 text-[#4ADE80]" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setFocusedId(ch.id)}
                        className="flex h-7 w-7 items-center justify-center rounded text-[#94A3B8] hover:bg-[#232830] hover:text-white"
                        title="Agrandir cette chaîne"
                      >
                        <Maximize2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveChannel(ch.id)}
                        className="flex h-7 w-7 items-center justify-center rounded text-[#94A3B8] hover:bg-[#E53935]/20 hover:text-[#F87171]"
                        title="Retirer cette chaîne"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="aspect-video w-full bg-black">
                    <ChannelPlayer
                      url={ch.url}
                      title={ch.name}
                      muted={ch.muted}
                      className="h-full w-full"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
};

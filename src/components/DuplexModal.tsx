import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Columns2,
  Copy,
  Mic,
  MicOff,
  Radio,
  RefreshCw,
  Send,
  Share2,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { buildDuplexInviteUrl } from '../engine/duplexClient';
import { DuplexGuestInfo } from '../types/studio';

interface DuplexModalProps {
  roomId: string;
  status: 'connecting' | 'connected' | 'offline';
  guests: DuplexGuestInfo[];
  onRegenerateRoom: () => void;
  onToggleGuestOnAir: (guest: DuplexGuestInfo) => void;
  onCreateSplitDuplex: (guest: DuplexGuestInfo) => void;
  onMuteGuest: (guestId: string, muted: boolean) => void;
  onKickGuest: (guestId: string) => void;
  onSendCue: (text: string, targetId?: string | 'all') => void;
  onClose: () => void;
}

const GuestThumbnail: React.FC<{ stream?: MediaStream }> = ({ stream }) => {
  const ref = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    if (ref.current) {
      ref.current.srcObject = stream || null;
      if (stream) void ref.current.play().catch(() => {});
    }
  }, [stream]);

  if (!stream) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#090B0E] text-[10px] text-[#64748B]">
        Connexion vidéo...
      </div>
    );
  }
  return (
    <video
      ref={ref}
      muted
      playsInline
      autoPlay
      className="h-full w-full object-cover"
    />
  );
};

const QUICK_CUES = [
  'À l’antenne dans 30 s',
  'À vous la parole',
  'Merci, retour studio',
];

export const DuplexModal: React.FC<DuplexModalProps> = ({
  roomId,
  status,
  guests,
  onRegenerateRoom,
  onToggleGuestOnAir,
  onCreateSplitDuplex,
  onMuteGuest,
  onKickGuest,
  onSendCue,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);
  const [cueInput, setCueInput] = useState('');

  const inviteUrl = buildDuplexInviteUrl(roomId);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard fallback
    }
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Invitation Duplex JT STUDIO 2026',
          text: 'Cliquez sur ce lien pour passer en direct en duplex avec le studio.',
          url: inviteUrl,
        });
      } catch {
        // user cancelled share
      }
    } else {
      void handleCopy();
    }
  };

  const handleSubmitCue = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = cueInput.trim();
    if (!cleaned) return;
    onSendCue(cleaned, 'all');
    setCueInput('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-[#262B34] bg-[#13161B] text-[#F1F5F9] sm:rounded-xl">
        <div className="flex items-center justify-between gap-4 border-b border-[#232830] px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <Users className="h-4 w-4 text-[#60A5FA] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-[Manrope] text-base font-semibold text-white truncate">
                Régie Duplex à distance
              </h2>
              <p className="text-xs text-[#94A3B8]">
                {status === 'connected'
                  ? `Serveur prêt · ${guests.length} invité${guests.length > 1 ? 's' : ''} connecté${guests.length > 1 ? 's' : ''}`
                  : status === 'connecting'
                    ? 'Connexion au serveur duplex...'
                    : 'Serveur hors ligne — nouvelle tentative...'}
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
          {/* Invite Link Card */}
          <div className="rounded-lg border border-[#2C333F] bg-[#181C22] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white">
                Lien d’invitation pour les intervenants à distance
              </span>
              <button
                type="button"
                onClick={onRegenerateRoom}
                className="flex items-center gap-1 text-[11px] text-[#94A3B8] hover:text-white"
              >
                <RefreshCw className="h-3 w-3" />
                <span>Nouveau lien</span>
              </button>
            </div>
            <p className="text-xs text-[#94A3B8]">
              Partagez ce lien par WhatsApp, SMS ou e-mail : votre invité clique, active sa caméra (Android, iOS ou PC) et apparaît ici en temps réel.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                readOnly
                value={inviteUrl}
                onFocus={(e) => e.currentTarget.select()}
                className="min-h-[40px] flex-1 rounded-md border border-[#2C333F] bg-[#0D0F12] px-3 font-mono text-xs text-[#E2E8F0] outline-none"
              />
              <div className="flex gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-md bg-[#3B82F6] px-4 text-xs font-semibold text-white hover:bg-[#2563EB] whitespace-nowrap"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{copied ? 'Copié' : 'Copier'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleShare()}
                  className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-md border border-[#2C333F] bg-[#13161B] px-3 text-xs font-medium text-[#E2E8F0] hover:bg-[#232830] whitespace-nowrap"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  <span>Partager</span>
                </button>
              </div>
            </div>
          </div>

          {/* Connected Guests */}
          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-[#CBD5E1]">
              Invités connectés ({guests.length})
            </div>

            {guests.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#2C333F] bg-[#151920] px-4 py-8 text-center">
                <Users className="mx-auto h-6 w-6 text-[#64748B]" />
                <p className="mt-2 text-xs font-medium text-[#CBD5E1]">
                  Aucun invité dans la salle d’attente
                </p>
                <p className="mt-1 text-[11px] text-[#64748B]">
                  Dès qu’une personne ouvre le lien ci-dessus, son retour vidéo apparaîtra ici.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {guests.map((guest) => (
                  <div
                    key={guest.id}
                    className={`flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center ${
                      guest.onAir
                        ? 'border-[#E53935]/70 bg-[#1D1316]'
                        : 'border-[#262B34] bg-[#181C22]'
                    }`}
                  >
                    <div className="relative aspect-video w-full overflow-hidden rounded-md border border-[#262B34] bg-black sm:w-32 shrink-0">
                      <GuestThumbnail stream={guest.stream} />
                      <span
                        className={`absolute left-1.5 top-1.5 rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold text-white ${
                          guest.onAir ? 'bg-[#E53935]' : 'bg-black/65'
                        }`}
                      >
                        {guest.onAir ? 'ANTENNE' : 'COULISSES'}
                      </span>
                    </div>

                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-white">
                            {guest.name}
                          </div>
                          <div className="text-[11px] text-[#94A3B8]">
                            {guest.connectionState === 'connected'
                              ? 'Flux vidéo actif'
                              : 'Connexion en cours'}{' '}
                            · {guest.audioMuted ? 'Micro coupé' : 'Micro actif'}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onToggleGuestOnAir(guest)}
                          className={`flex min-h-[34px] items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                            guest.onAir
                              ? 'bg-[#E53935] text-white hover:bg-[#DC2626]'
                              : 'bg-[#3B82F6] text-white hover:bg-[#2563EB]'
                          }`}
                        >
                          <Radio className="h-3.5 w-3.5" />
                          <span>
                            {guest.onAir ? 'Masquer en aperçu' : 'Mettre en aperçu'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onCreateSplitDuplex(guest)}
                          className="flex min-h-[34px] items-center gap-1 rounded-md border border-[#2C333F] bg-[#13161B] px-2.5 text-xs font-medium text-[#E2E8F0] hover:bg-[#232830] whitespace-nowrap"
                          title="Créer un écran partagé 50/50 avec cet invité"
                        >
                          <Columns2 className="h-3.5 w-3.5" />
                          <span>Duplex 50/50</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            onMuteGuest(guest.id, !guest.audioMuted)
                          }
                          className={`flex h-[34px] w-[34px] items-center justify-center rounded-md border ${
                            guest.audioMuted
                              ? 'border-[#E53935]/60 bg-[#E53935]/20 text-[#F87171]'
                              : 'border-[#2C333F] bg-[#13161B] text-[#CBD5E1] hover:text-white'
                          }`}
                          title={
                            guest.audioMuted
                              ? 'Réactiver le micro'
                              : 'Couper le micro'
                          }
                        >
                          {guest.audioMuted ? (
                            <MicOff className="h-3.5 w-3.5" />
                          ) : (
                            <Mic className="h-3.5 w-3.5" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => onKickGuest(guest.id)}
                          className="flex h-[34px] w-[34px] items-center justify-center rounded-md border border-[#2C333F] bg-[#13161B] text-[#94A3B8] hover:border-[#E53935]/60 hover:text-[#F87171]"
                          title="Déconnecter l’invité"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Director Backstage Cue */}
          <form
            onSubmit={handleSubmitCue}
            className="space-y-2 border-t border-[#232830] pt-4"
          >
            <label className="block text-xs font-semibold text-[#CBD5E1]">
              Envoyer un message régie aux invités (invisible en direct)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_CUES.map((cue) => (
                <button
                  key={cue}
                  type="button"
                  onClick={() => onSendCue(cue, 'all')}
                  className="rounded-md border border-[#2C333F] bg-[#181C22] px-2.5 py-1 text-[11px] text-[#CBD5E1] hover:border-[#3B82F6]/60 hover:text-white"
                >
                  {cue}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                maxLength={160}
                value={cueInput}
                onChange={(e) => setCueInput(e.target.value)}
                placeholder="Ex. On lance le jingle puis à toi..."
                className="min-h-[38px] flex-1 rounded-md border border-[#2C333F] bg-[#0D0F12] px-3 text-xs text-white placeholder:text-[#64748B] outline-none focus:border-[#3B82F6]"
              />
              <button
                type="submit"
                className="flex min-h-[38px] items-center gap-1.5 rounded-md bg-[#3B82F6] px-4 text-xs font-semibold text-white hover:bg-[#2563EB]"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Envoyer</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

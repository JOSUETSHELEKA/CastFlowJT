import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Hand,
  Lock,
  MicOff,
  MonitorUp,
  Send,
  Trash2,
  Unlock,
  Users,
  Video,
  X,
} from 'lucide-react';
import { ConferenceParticipant } from '../types/studio';

interface ConferenceModalProps {
  roomId: string;
  onClose: () => void;
}

export const ConferenceModal: React.FC<ConferenceModalProps> = ({ roomId, onClose }) => {
  const [participants, setParticipants] = useState<ConferenceParticipant[]>([]);
  const [locked, setLocked] = useState(false);
  const [chat, setChat] = useState<Array<{ id: string; author: string; text: string; at: number }>>([]);
  const [chatDraft, setChatDraft] = useState('');
  const [copied, setCopied] = useState(false);
  const [qrUrl, setQrUrl] = useState('');
  const wsRef = useRef<WebSocket | null>(null);

  const joinUrl = `${window.location.origin}/?conf=${encodeURIComponent(roomId)}`;

  useEffect(() => {
    void QRCode.toDataURL(joinUrl, { width: 170, margin: 1 })
      .then(setQrUrl)
      .catch(() => {});
  }, [joinUrl]);

  useEffect(() => {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws/conference`);
    wsRef.current = ws;

    ws.onopen = () => {
      ws.send(JSON.stringify({
        type: 'conf:join',
        roomId,
        name: 'Régie JT STUDIO 2026',
        role: 'host',
        muted: false,
        camOff: true,
      }));
    };

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data));
        if (msg.type === 'conf:welcome' && Array.isArray(msg.chat)) {
          setChat(msg.chat);
        } else if (msg.type === 'conf:state') {
          setParticipants(Array.isArray(msg.participants) ? msg.participants : []);
          setLocked(Boolean(msg.locked));
        } else if (msg.type === 'conf:chat' && msg.message) {
          setChat((prev) => [...prev, msg.message].slice(-100));
        }
      } catch {
        // ignore
      }
    };

    return () => ws.close();
  }, [roomId]);

  const sendAction = (action: 'muteAll' | 'toggleLock' | 'kick', targetId?: string) => {
    wsRef.current?.send(JSON.stringify({ type: 'conf:host-action', action, targetId }));
  };

  const sendChat = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = chatDraft.trim();
    if (!clean) return;
    wsRef.current?.send(JSON.stringify({ type: 'conf:chat', text: clean }));
    setChatDraft('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-[#2C333F] bg-[#11151B] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#232830] bg-[#141921] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-cyan-500/20 text-cyan-400">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-white">
                Visioconférence jusqu’à 100 participants + Projection d’écran
              </h2>
              <p className="text-xs text-[#94A3B8]">
                {participants.length} / 100 connectés · Partagez le lien ou le QR code pour inviter vos participants
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#2C333F] bg-[#1A1E24] text-[#94A3B8] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            {/* Invite & Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-500/30 bg-[#0D171F] p-4">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                {qrUrl && (
                  <img src={qrUrl} alt="QR Visio" className="h-20 w-20 shrink-0 rounded-lg bg-white p-1" />
                )}
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="truncate rounded border border-[#2C333F] bg-[#0B0F14] px-2.5 py-1.5 font-mono text-[11px] text-[#E2E8F0]">
                    {joinUrl}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(joinUrl).then(() => {
                          setCopied(true);
                          setTimeout(() => setCopied(false), 1800);
                        });
                      }}
                      className="flex items-center gap-1.5 rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-500"
                    >
                      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copied ? 'Copié !' : 'Copier le lien (100 places)'}</span>
                    </button>
                    <a
                      href={joinUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-1.5 rounded-lg border border-[#2C333F] bg-[#1A1E24] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#242B36]"
                    >
                      <Video className="h-3.5 w-3.5" />
                      <span>Ouvrir la salle</span>
                    </a>
                  </div>
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => sendAction('muteAll')}
                  className="flex items-center gap-1.5 rounded-lg border border-[#2C333F] bg-[#1A1E24] px-2.5 py-1.5 text-xs text-[#E2E8F0] hover:bg-[#242B36]"
                >
                  <MicOff className="h-3.5 w-3.5 text-amber-400" />
                  <span>Couper tous</span>
                </button>
                <button
                  type="button"
                  onClick={() => sendAction('toggleLock')}
                  className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                    locked
                      ? 'border-amber-500/60 bg-amber-500/20 text-amber-200'
                      : 'border-[#2C333F] bg-[#1A1E24] text-[#E2E8F0]'
                  }`}
                >
                  {locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                  <span>{locked ? 'Verrouillée' : 'Verrouiller'}</span>
                </button>
              </div>
            </div>

            {/* Participants list */}
            <div className="rounded-xl border border-[#262B34] bg-[#161B23] p-4">
              <div className="mb-3 flex items-center justify-between text-xs font-bold uppercase tracking-wide text-[#94A3B8]">
                <span>Participants ({participants.length}/100)</span>
                <span className="text-[10px] font-normal text-[#64748B]">
                  Projection d’écran active en temps réel
                </span>
              </div>
              <div className="grid max-h-[300px] grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
                {participants.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[#232830] bg-[#0D1015] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate font-semibold text-white">{p.name}</span>
                        {p.role === 'host' && (
                          <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-[9px] font-bold text-cyan-300">
                            HÔTE
                          </span>
                        )}
                        {p.handRaised && <Hand className="h-3.5 w-3.5 text-amber-400" />}
                        {p.screenSharing && <MonitorUp className="h-3.5 w-3.5 text-[#4ADE80]" />}
                      </div>
                      <div className="text-[10px] text-[#64748B]">
                        {p.muted ? 'Micro coupé' : 'Micro actif'} · {p.camOff ? 'Cam off' : 'Cam on'}
                      </div>
                    </div>
                    {p.role !== 'host' && (
                      <button
                        type="button"
                        onClick={() => sendAction('kick', p.id)}
                        className="text-[#94A3B8] hover:text-[#FCA5A5]"
                        title="Retirer de la salle"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Room chat */}
          <div className="flex flex-col rounded-xl border border-[#262B34] bg-[#161B23] p-4">
            <div className="mb-2 text-xs font-bold uppercase tracking-wide text-[#94A3B8]">
              Chat de la conférence
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto rounded-lg bg-[#0D1015] p-2.5 min-h-[240px] max-h-[340px]">
              {chat.length === 0 ? (
                <div className="text-center text-[11px] text-[#64748B] pt-8">
                  Aucun message pour l’instant.
                </div>
              ) : (
                chat.map((c) => (
                  <div key={c.id} className="rounded-md bg-[#161B23] px-2.5 py-1.5 text-xs">
                    <div className="font-semibold text-cyan-300">{c.author}</div>
                    <div className="text-[#E2E8F0]">{c.text}</div>
                  </div>
                ))
              )}
            </div>
            <form onSubmit={sendChat} className="mt-2 flex gap-1.5">
              <input
                type="text"
                value={chatDraft}
                onChange={(e) => setChatDraft(e.target.value)}
                placeholder="Écrire aux participants..."
                className="flex-1 rounded-lg border border-[#2C333F] bg-[#0D1015] px-2.5 py-1.5 text-xs text-white outline-none focus:border-cyan-400"
              />
              <button
                type="submit"
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-600 text-white hover:bg-cyan-500"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};

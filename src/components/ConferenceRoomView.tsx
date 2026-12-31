import React, { useEffect, useRef, useState } from 'react';
import {
  Hand,
  LogOut,
  Mic,
  MicOff,
  MonitorUp,
  Send,
  Users,
  Video,
  VideoOff,
} from 'lucide-react';
import { ConferenceParticipant } from '../types/studio';

interface ConferenceRoomViewProps {
  roomId: string;
  onExit: () => void;
}

export const ConferenceRoomView: React.FC<ConferenceRoomViewProps> = ({ roomId, onExit }) => {
  const [name, setName] = useState('');
  const [joined, setJoined] = useState(false);
  const [selfId, setSelfId] = useState('');
  const [participants, setParticipants] = useState<ConferenceParticipant[]>([]);
  const [muted, setMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [handRaised, setHandRaised] = useState(false);
  const [chat, setChat] = useState<Array<{ id: string; author: string; text: string; at: number }>>([]);
  const [chatDraft, setChatDraft] = useState('');
  const [error, setError] = useState('');

  const wsRef = useRef<WebSocket | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);

  const joinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    const displayName = name.trim() || 'Invité';
    setError('');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      localStreamRef.current = stream;
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
        void localVideoRef.current.play().catch(() => {});
      }
    } catch {
      setCamOff(true);
      setMuted(true);
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws/conference`);
    wsRef.current = ws;

    ws.onopen = () => {
      ws.send(JSON.stringify({
        type: 'conf:join',
        roomId,
        name: displayName,
        role: 'participant',
        muted,
        camOff,
      }));
      setJoined(true);
    };

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data));
        if (msg.type === 'conf:welcome') {
          setSelfId(msg.selfId);
          if (Array.isArray(msg.chat)) setChat(msg.chat);
        } else if (msg.type === 'conf:state') {
          setParticipants(Array.isArray(msg.participants) ? msg.participants : []);
        } else if (msg.type === 'conf:chat' && msg.message) {
          setChat((prev) => [...prev, msg.message].slice(-100));
        } else if (msg.type === 'conf:error') {
          setError(msg.message || 'Impossible de rejoindre.');
        } else if (msg.type === 'conf:kicked') {
          setError('Vous avez été retiré de la conférence.');
          setJoined(false);
        }
      } catch {
        // ignore
      }
    };
  };

  useEffect(() => {
    return () => {
      wsRef.current?.close();
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const syncState = (patch: Partial<{ muted: boolean; camOff: boolean; screenSharing: boolean; handRaised: boolean }>) => {
    wsRef.current?.send(JSON.stringify({ type: 'conf:update', ...patch }));
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    localStreamRef.current?.getAudioTracks().forEach((t) => (t.enabled = !next));
    syncState({ muted: next });
  };

  const toggleCam = () => {
    const next = !camOff;
    setCamOff(next);
    localStreamRef.current?.getVideoTracks().forEach((t) => (t.enabled = !next));
    syncState({ camOff: next });
  };

  const toggleScreen = async () => {
    if (screenSharing) {
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
      if (screenVideoRef.current) screenVideoRef.current.srcObject = null;
      setScreenSharing(false);
      syncState({ screenSharing: false });
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      screenStreamRef.current = stream;
      if (screenVideoRef.current) {
        screenVideoRef.current.srcObject = stream;
        void screenVideoRef.current.play().catch(() => {});
      }
      setScreenSharing(true);
      syncState({ screenSharing: true });
      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        setScreenSharing(false);
        syncState({ screenSharing: false });
      });
    } catch {
      // cancelled
    }
  };

  if (!joined) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B0F17] p-4 text-white">
        <form onSubmit={(e) => void joinRoom(e)} className="w-full max-w-md space-y-4 rounded-2xl border border-[#2C333F] bg-[#131822] p-6 shadow-2xl">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/20 text-cyan-400">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold">JT STUDIO 2026 — Visioconférence</h1>
              <p className="text-xs text-[#94A3B8]">Salle jusqu’à 100 participants avec partage d’écran</p>
            </div>
          </div>
          {error && <div className="rounded-lg bg-red-500/20 p-2.5 text-xs text-red-200">{error}</div>}
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Votre nom complet"
            className="w-full rounded-lg border border-[#2C333F] bg-[#0B0F14] px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-400"
          />
          <button
            type="submit"
            className="w-full rounded-lg bg-cyan-600 py-2.5 text-sm font-bold text-white hover:bg-cyan-500"
          >
            Rejoindre la conférence
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col bg-[#090C12] text-white">
      <header className="flex items-center justify-between border-b border-[#232830] bg-[#11151D] px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="font-bold text-sm text-white">JT STUDIO 2026 Visio</span>
          <span className="inline-flex items-center gap-1 rounded bg-cyan-500/20 px-2 py-0.5 text-[11px] font-semibold text-cyan-300">
            <Users className="h-3 w-3" /> {participants.length}/100
          </span>
        </div>
        <button
          type="button"
          onClick={onExit}
          className="flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/15 px-3 py-1.5 text-xs font-semibold text-red-200"
        >
          <LogOut className="h-3.5 w-3.5" /> Quitter
        </button>
      </header>

      <div className="grid flex-1 grid-cols-1 gap-3 overflow-hidden p-3 lg:grid-cols-4">
        <div className="flex flex-col gap-3 overflow-y-auto lg:col-span-3">
          {screenSharing && (
            <div className="overflow-hidden rounded-xl border border-[#22C55E]/50 bg-black">
              <div className="bg-[#0D1A12] px-3 py-1 text-[11px] font-semibold text-[#86EFAC]">
                Votre projection d’écran en direct
              </div>
              <video ref={screenVideoRef} muted playsInline autoPlay className="aspect-video w-full object-contain" />
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
            <div className="relative overflow-hidden rounded-xl border border-cyan-500/60 bg-[#141923] aspect-video">
              <video ref={localVideoRef} muted playsInline autoPlay className={`h-full w-full object-cover ${camOff ? 'hidden' : ''}`} />
              {camOff && (
                <div className="flex h-full items-center justify-center text-xs text-[#94A3B8]">
                  Caméra coupée
                </div>
              )}
              <div className="absolute bottom-1.5 left-1.5 rounded bg-black/70 px-2 py-0.5 text-[10px] font-semibold">
                {name || 'Moi'} (Vous)
              </div>
            </div>

            {participants
              .filter((p) => p.id !== selfId)
              .map((p) => (
                <div
                  key={p.id}
                  className="relative flex aspect-video flex-col items-center justify-center rounded-xl border border-[#262B34] bg-[#141923] p-2 text-center"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-cyan-600/30 text-sm font-bold text-cyan-200">
                    {p.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="mt-1.5 truncate max-w-full text-[11px] font-semibold text-white">{p.name}</div>
                  <div className="mt-0.5 flex items-center gap-1 text-[10px] text-[#94A3B8]">
                    {p.handRaised && <Hand className="h-3 w-3 text-amber-400" />}
                    {p.screenSharing && <MonitorUp className="h-3 w-3 text-[#4ADE80]" />}
                    <span>{p.muted ? 'Muet' : 'Audio'}</span>
                  </div>
                </div>
              ))}
          </div>
        </div>

        <aside className="flex flex-col rounded-xl border border-[#232830] bg-[#11151D] p-3">
          <div className="mb-2 text-xs font-bold uppercase tracking-wide text-[#94A3B8]">Chat</div>
          <div className="flex-1 space-y-1.5 overflow-y-auto text-xs">
            {chat.map((c) => (
              <div key={c.id} className="rounded bg-[#19202B] px-2.5 py-1.5">
                <span className="font-semibold text-cyan-300">{c.author}: </span>
                <span className="text-[#E2E8F0]">{c.text}</span>
              </div>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const clean = chatDraft.trim();
              if (!clean) return;
              wsRef.current?.send(JSON.stringify({ type: 'conf:chat', text: clean }));
              setChatDraft('');
            }}
            className="mt-2 flex gap-1.5"
          >
            <input
              type="text"
              value={chatDraft}
              onChange={(e) => setChatDraft(e.target.value)}
              placeholder="Message..."
              className="flex-1 rounded-lg border border-[#2C333F] bg-[#0B0F14] px-2.5 py-1.5 text-xs outline-none"
            />
            <button type="submit" className="rounded-lg bg-cyan-600 px-2.5 text-white">
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </aside>
      </div>

      <footer className="flex items-center justify-center gap-2 border-t border-[#232830] bg-[#11151D] px-4 py-2.5">
        <button
          type="button"
          onClick={toggleMute}
          className={`flex h-10 items-center gap-1.5 rounded-xl px-4 text-xs font-semibold ${
            muted ? 'bg-red-600 text-white' : 'bg-[#1E2532] text-white'
          }`}
        >
          {muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          <span>{muted ? 'Activer micro' : 'Couper micro'}</span>
        </button>
        <button
          type="button"
          onClick={toggleCam}
          className={`flex h-10 items-center gap-1.5 rounded-xl px-4 text-xs font-semibold ${
            camOff ? 'bg-red-600 text-white' : 'bg-[#1E2532] text-white'
          }`}
        >
          {camOff ? <VideoOff className="h-4 w-4" /> : <Video className="h-4 w-4" />}
          <span>{camOff ? 'Caméra' : 'Couper cam'}</span>
        </button>
        <button
          type="button"
          onClick={() => void toggleScreen()}
          className={`flex h-10 items-center gap-1.5 rounded-xl px-4 text-xs font-semibold ${
            screenSharing ? 'bg-[#16A34A] text-white' : 'bg-[#1E2532] text-white'
          }`}
        >
          <MonitorUp className="h-4 w-4" />
          <span>{screenSharing ? 'Arrêter écran' : 'Projeter écran'}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            const next = !handRaised;
            setHandRaised(next);
            syncState({ handRaised: next });
          }}
          className={`flex h-10 items-center gap-1.5 rounded-xl px-4 text-xs font-semibold ${
            handRaised ? 'bg-amber-500 text-black' : 'bg-[#1E2532] text-white'
          }`}
        >
          <Hand className="h-4 w-4" />
          <span>Main levée</span>
        </button>
      </footer>
    </div>
  );
};

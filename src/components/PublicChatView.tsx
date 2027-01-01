import React, { useEffect, useRef, useState } from 'react';
import { MessageCircle, Send, Wifi, WifiOff } from 'lucide-react';
import { LiveChatMessage, LiveChatPlatform } from '../types/studio';

interface PublicChatViewProps {
  roomId: string;
  onExit: () => void;
}

const PLATFORMS: { id: LiveChatPlatform; label: string }[] = [
  { id: 'web', label: 'Direct' },
  { id: 'youtube', label: 'YouTube' },
  { id: 'facebook', label: 'Facebook' },
  { id: 'tiktok', label: 'TikTok' },
  { id: 'twitch', label: 'Twitch' },
];

export const PublicChatView: React.FC<PublicChatViewProps> = ({
  roomId,
  onExit,
}) => {
  const [author, setAuthor] = useState(
    () => localStorage.getItem('castflow-chat-nick') || ''
  );
  const [platform, setPlatform] = useState<LiveChatPlatform>('web');
  const [text, setText] = useState('');
  const [messages, setMessages] = useState<LiveChatMessage[]>([]);
  const [connected, setConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let closed = false;
    let reconnectTimer: number | null = null;
    let pingTimer: number | null = null;

    const connect = () => {
      if (closed) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws/chat`);
      wsRef.current = ws;

      ws.onopen = () => {
        setConnected(true);
        ws.send(JSON.stringify({ type: 'chat:join', roomId }));
        pingTimer = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 20000);
      };

      ws.onmessage = (ev) => {
        try {
          const data = JSON.parse(String(ev.data)) as {
            type?: string;
            messages?: LiveChatMessage[];
            message?: LiveChatMessage;
            messageId?: string;
          };
          if (data.type === 'chat:history' && Array.isArray(data.messages)) {
            setMessages(data.messages);
          } else if (data.type === 'chat:message' && data.message) {
            setMessages((prev) =>
              prev.some((m) => m.id === data.message!.id)
                ? prev
                : [...prev, data.message!]
            );
          } else if (data.type === 'chat:deleted' && data.messageId) {
            setMessages((prev) =>
              prev.filter((m) => m.id !== data.messageId)
            );
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        setConnected(false);
        if (pingTimer) window.clearInterval(pingTimer);
        if (!closed) {
          reconnectTimer = window.setTimeout(connect, 2500);
        }
      };
    };

    connect();
    return () => {
      closed = true;
      if (pingTimer) window.clearInterval(pingTimer);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [roomId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanText = text.trim();
    if (!cleanText || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      return;
    }
    const cleanAuthor = author.trim() || 'Internaute';
    try {
      localStorage.setItem('castflow-chat-nick', cleanAuthor);
    } catch {
      // ignore
    }
    wsRef.current.send(
      JSON.stringify({
        type: 'chat:send',
        roomId,
        author: cleanAuthor,
        text: cleanText,
        platform,
      })
    );
    setText('');
  };

  return (
    <div className="flex h-dvh flex-col bg-[#0D0F12] text-[#F1F5F9]">
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-[#232830] bg-[#13161B] px-4">
        <div className="flex items-center gap-2 min-w-0">
          <MessageCircle className="h-4 w-4 text-[#60A5FA] shrink-0" />
          <span className="font-[Manrope] text-sm font-bold text-white truncate">
            JT STUDIO 2026 · Chat en direct
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-semibold ${
              connected
                ? 'bg-[#16A34A]/20 text-[#4ADE80]'
                : 'bg-amber-500/20 text-amber-300'
            }`}
          >
            {connected ? (
              <Wifi className="h-3 w-3" />
            ) : (
              <WifiOff className="h-3 w-3" />
            )}
            <span>{connected ? 'En ligne' : 'Reconnexion…'}</span>
          </span>
          <button
            type="button"
            onClick={onExit}
            className="text-[11px] text-[#94A3B8] hover:text-white"
          >
            TV en direct
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center text-xs text-[#64748B]">
            <MessageCircle className="mb-2 h-8 w-8 opacity-40" />
            <p>Écrivez votre premier message pour le direct !</p>
            <p className="mt-1 text-[11px]">
              Aucun compte ni adresse e-mail requis.
            </p>
          </div>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className="rounded-xl border border-[#232830] bg-[#161A20] px-3.5 py-2.5"
            >
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-[#60A5FA]">{m.author}</span>
                <span className="font-mono text-[10px] text-[#64748B]">
                  {new Date(m.timestamp).toLocaleTimeString('fr-FR', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#E2E8F0] break-words">
                {m.text}
              </p>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>

      <form
        onSubmit={handleSend}
        className="shrink-0 space-y-2 border-t border-[#232830] bg-[#13161B] p-3"
      >
        <div className="flex gap-2">
          <input
            type="text"
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
            maxLength={32}
            placeholder="Votre prénom / pseudo"
            className="min-w-0 flex-1 rounded-lg border border-[#2C333F] bg-[#0D0F12] px-3 py-2 text-xs text-white outline-none focus:border-[#3B82F6]"
          />
          <select
            value={platform}
            onChange={(e) => setPlatform(e.target.value as LiveChatPlatform)}
            className="rounded-lg border border-[#2C333F] bg-[#0D0F12] px-2 text-xs text-[#E2E8F0] outline-none"
          >
            {PLATFORMS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={400}
            placeholder="Écrire un commentaire en direct…"
            className="min-w-0 flex-1 rounded-lg border border-[#2C333F] bg-[#0D0F12] px-3 py-2.5 text-xs text-white outline-none focus:border-[#3B82F6]"
          />
          <button
            type="submit"
            disabled={!connected || !text.trim()}
            className="flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#3B82F6] px-4 text-xs font-semibold text-white hover:bg-[#2563EB] disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" />
            <span>Envoyer</span>
          </button>
        </div>
      </form>
    </div>
  );
};

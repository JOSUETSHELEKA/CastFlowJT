import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  CheckCheck,
  Copy,
  ExternalLink,
  MessageCircle,
  Phone,
  Pin,
  Plus,
  Send,
  Trash2,
  Tv,
  UserPlus,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  LiveChatMessage,
  LiveChatPlatform,
  WhatsAppContact,
} from '../types/studio';
import { useStudioOwnerAuth } from './StudioOwnerGate';

interface LiveChatModalProps {
  roomId: string;
  radioRoomId?: string;
  connected: boolean;
  messages: LiveChatMessage[];
  initialTab?: 'live' | 'whatsapp';
  onSendManualMessage: (
    author: string,
    text: string,
    platform: LiveChatPlatform
  ) => void;
  onStageMessageToPreview: (msg: LiveChatMessage) => void;
  onToggleRead: (id: string) => void;
  onTogglePin: (id: string) => void;
  onDeleteMessage: (id: string) => void;
  onMarkAllRead: () => void;
  tickerEnabled?: boolean;
  tickerItemIds?: Set<string>;
  onToggleTicker?: () => void;
  onToggleMessageInTicker?: (msg: LiveChatMessage) => void;
  onClose: () => void;
}

const PLATFORM_LABELS: Record<LiveChatPlatform, string> = {
  web: 'Web',
  youtube: 'YouTube',
  facebook: 'Facebook',
  tiktok: 'TikTok',
  instagram: 'Instagram',
  whatsapp: 'WhatsApp',
  twitch: 'Twitch',
  kick: 'Kick',
  x: 'X',
  radio: 'Radio',
  manual: 'Manuel',
};

const PLATFORM_COLORS: Record<LiveChatPlatform, string> = {
  web: '#3B82F6',
  youtube: '#DC2626',
  facebook: '#2563EB',
  tiktok: '#E11D48',
  instagram: '#C026D3',
  whatsapp: '#16A34A',
  twitch: '#7C3AED',
  kick: '#16A34A',
  x: '#475569',
  radio: '#EC4899',
  manual: '#D97706',
};

export const LiveChatModal: React.FC<LiveChatModalProps> = ({
  roomId,
  radioRoomId,
  connected,
  messages,
  initialTab = 'live',
  onSendManualMessage,
  onStageMessageToPreview,
  onToggleRead,
  onTogglePin,
  onDeleteMessage,
  onMarkAllRead,
  tickerEnabled = false,
  tickerItemIds,
  onToggleTicker,
  onToggleMessageInTicker,
  onClose,
}) => {
  const { token: ownerAuthToken } = useStudioOwnerAuth();
  const [activeTab, setActiveTab] = useState<'live' | 'whatsapp'>(initialTab);
  const [filter, setFilter] = useState<'all' | 'unread' | 'pinned'>('all');
  const [copied, setCopied] = useState(false);
  const [qrUrl, setQrUrl] = useState('');
  const [manualAuthor, setManualAuthor] = useState('');
  const [manualPlatform, setManualPlatform] =
    useState<LiveChatPlatform>('youtube');
  const [manualText, setManualText] = useState('');

  // WhatsApp tab state
  const [linkedWaPhone, setLinkedWaPhone] = useState<string>(() => {
    try {
      return localStorage.getItem('jtstudio-wa-studio-phone') || '';
    } catch {
      return '';
    }
  });
  const [waQrUrl, setWaQrUrl] = useState('');
  const [waServerStatus, setWaServerStatus] = useState<{
    configured: boolean;
    webhookConfigured: boolean;
    webhookPath: string;
  } | null>(null);
  const [waSendingApi, setWaSendingApi] = useState(false);
  const [waSendFeedback, setWaSendFeedback] = useState<string | null>(null);
  const [waPhone, setWaPhone] = useState('');
  const [waName, setWaName] = useState('');
  const [waMessage, setWaMessage] = useState('');
  const [waCopied, setWaCopied] = useState(false);
  const [waIncomingAuthor, setWaIncomingAuthor] = useState('');
  const [waIncomingText, setWaIncomingText] = useState('');
  const [waContacts, setWaContacts] = useState<WhatsAppContact[]>(() => {
    try {
      const raw = localStorage.getItem('castflow-wa-contacts-v1');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('castflow-wa-contacts-v1', JSON.stringify(waContacts));
    } catch {
      // ignore
    }
  }, [waContacts]);

  useEffect(() => {
    try {
      localStorage.setItem('jtstudio-wa-studio-phone', linkedWaPhone);
    } catch {
      // ignore
    }
  }, [linkedWaPhone]);

  const cleanLinkedWaPhone = linkedWaPhone.replace(/\D/g, '');

  const radioUrl = useMemo(() => {
    const u = new URL(window.location.href);
    u.search = '';
    u.searchParams.set('radio', radioRoomId || roomId);
    return u.toString();
  }, [radioRoomId, roomId]);

  const tvUrl = useMemo(() => {
    const u = new URL(window.location.href);
    u.search = '';
    u.searchParams.set('tv', roomId);
    return u.toString();
  }, [roomId]);

  useEffect(() => {
    if (activeTab !== 'whatsapp') return;
    fetch('/api/whatsapp/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && typeof data.configured === 'boolean') setWaServerStatus(data);
      })
      .catch(() => {});
  }, [activeTab]);

  useEffect(() => {
    if (cleanLinkedWaPhone.length < 6) {
      setWaQrUrl('');
      return;
    }
    const direct = `https://wa.me/${cleanLinkedWaPhone}?text=${encodeURIComponent(
      'Bonjour JT STUDIO 2026 ! Voici mon message pour le direct :'
    )}`;
    void QRCode.toDataURL(direct, { width: 160, margin: 1 })
      .then(setWaQrUrl)
      .catch(() => setWaQrUrl(''));
  }, [cleanLinkedWaPhone]);

  const handleSendViaCloudApi = async () => {
    const target = cleanWaPhone || cleanLinkedWaPhone;
    if (target.length < 6 || !waMessage.trim()) return;
    setWaSendingApi(true);
    setWaSendFeedback(null);
    try {
      const res = await fetch('/api/whatsapp/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(ownerAuthToken
            ? { Authorization: `Bearer ${ownerAuthToken}` }
            : {}),
        },
        body: JSON.stringify({ to: target, text: waMessage.trim() }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      setWaSendFeedback(
        data.ok ? `Envoyé directement à +${target} !` : data.error || 'Envoi impossible.'
      );
    } catch {
      setWaSendFeedback('Erreur réseau lors de l’envoi.');
    } finally {
      setWaSendingApi(false);
    }
  };

  const chatUrl = useMemo(() => {
    const u = new URL(window.location.href);
    u.search = '';
    u.searchParams.set('chat', roomId);
    return u.toString();
  }, [roomId]);

  useEffect(() => {
    void QRCode.toDataURL(chatUrl, { width: 180, margin: 1 })
      .then(setQrUrl)
      .catch(() => setQrUrl(''));
  }, [chatUrl]);

  const unreadCount = messages.filter((m) => !m.read).length;

  const filtered = useMemo(() => {
    let list = [...messages];
    if (filter === 'unread') list = list.filter((m) => !m.read);
    if (filter === 'pinned') list = list.filter((m) => !!m.pinned);
    return list.sort((a, b) => {
      if (!!a.pinned !== !!b.pinned) return a.pinned ? -1 : 1;
      return b.timestamp - a.timestamp;
    });
  }, [messages, filter]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(chatUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleAddManual = (e: React.FormEvent) => {
    e.preventDefault();
    const txt = manualText.trim();
    if (!txt) return;
    onSendManualMessage(
      manualAuthor.trim() || 'Internaute',
      txt,
      manualPlatform
    );
    setManualText('');
  };

  const cleanWaPhone = waPhone.replace(/[^\d]/g, '');
  const waDirectUrl = useMemo(() => {
    const encoded = encodeURIComponent(waMessage.trim());
    if (cleanWaPhone.length >= 6) {
      return `https://wa.me/${cleanWaPhone}${encoded ? `?text=${encoded}` : ''}`;
    }
    return `https://wa.me/${encoded ? `?text=${encoded}` : ''}`;
  }, [cleanWaPhone, waMessage]);

  const handleSaveWaContact = () => {
    if (cleanWaPhone.length < 6) return;
    const label = waName.trim() || `+${cleanWaPhone}`;
    setWaContacts((prev) => {
      if (prev.some((c) => c.phone === cleanWaPhone)) return prev;
      return [
        { id: `wa-${Date.now()}`, name: label, phone: cleanWaPhone },
        ...prev,
      ];
    });
    setWaName('');
  };

  const handleCopyWaMessage = async () => {
    try {
      await navigator.clipboard.writeText(waMessage);
      setWaCopied(true);
      window.setTimeout(() => setWaCopied(false), 1600);
    } catch {
      // ignore
    }
  };

  const handleStageWaIncoming = (e: React.FormEvent) => {
    e.preventDefault();
    const txt = waIncomingText.trim();
    if (!txt) return;
    const author = waIncomingAuthor.trim() || 'WhatsApp';
    onSendManualMessage(author, txt, 'manual');
    onStageMessageToPreview({
      id: `wa-live-${Date.now()}`,
      author: `${author} · WhatsApp`,
      text: txt,
      platform: 'manual',
      timestamp: Date.now(),
      read: true,
    });
    setWaIncomingText('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-2xl border border-[#262B34] bg-[#13161B] text-[#F1F5F9] sm:rounded-xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#232830] px-5 py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <MessageCircle
              className={`h-4 w-4 shrink-0 ${
                activeTab === 'whatsapp' ? 'text-[#25D366]' : 'text-[#60A5FA]'
              }`}
            />
            <div className="min-w-0">
              <h2 className="font-[Manrope] text-base font-semibold text-white truncate">
                {activeTab === 'whatsapp'
                  ? 'Tchat & messagerie WhatsApp'
                  : `Commentaires & chat en direct (${messages.length})`}
              </h2>
              <p className="text-[11px] text-[#94A3B8]">
                {activeTab === 'whatsapp'
                  ? 'Ouvrez WhatsApp Web, envoyez le lien du direct ou affichez un message reçu à l’écran.'
                  : 'Lisez les messages des internautes et envoyez-les en aperçu avant Transition.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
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
              <span>{connected ? 'Actif' : 'Hors ligne'}</span>
            </span>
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

        {/* Tab Bar */}
        <div className="flex items-center gap-1 border-b border-[#232830] bg-[#101318] px-4 py-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('live')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              activeTab === 'live'
                ? 'bg-[#3B82F6] text-white'
                : 'text-[#94A3B8] hover:bg-[#1A1E24] hover:text-white'
            }`}
          >
            <MessageCircle className="h-3.5 w-3.5" />
            <span>Chat en direct ({messages.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('whatsapp')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              activeTab === 'whatsapp'
                ? 'bg-[#16A34A] text-white'
                : 'text-[#94A3B8] hover:bg-[#1A1E24] hover:text-[#4ADE80]'
            }`}
          >
            <Phone className="h-3.5 w-3.5" />
            <span>WhatsApp</span>
          </button>
        </div>

        {activeTab === 'whatsapp' ? (
          <div className="grid flex-1 min-h-0 grid-cols-1 divide-y divide-[#232830] overflow-y-auto lg:grid-cols-12 lg:divide-x lg:divide-y-0 lg:overflow-hidden">
            {/* LEFT: Direct WhatsApp link + QR + Launchers + Contacts */}
            <div className="flex flex-col gap-3 bg-[#101318] p-4 lg:col-span-5 lg:overflow-y-auto">
              <div className="rounded-xl border border-[#25D366]/45 bg-[#0F1F16] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white">
                    Relier mon compte WhatsApp
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                      cleanLinkedWaPhone.length >= 6
                        ? 'bg-[#25D366]/25 text-[#86EFAC]'
                        : 'bg-white/10 text-[#CBD5E1]'
                    }`}
                  >
                    {cleanLinkedWaPhone.length >= 6 ? 'Lié' : 'À configurer'}
                  </span>
                </div>
                <input
                  type="tel"
                  value={linkedWaPhone}
                  onChange={(e) => setLinkedWaPhone(e.target.value)}
                  placeholder="Mon numéro WhatsApp (ex: 243810000000)"
                  className="w-full rounded-lg border border-[#25D366]/40 bg-[#0A130E] px-3 py-2 font-mono text-xs text-white outline-none focus:border-[#25D366]"
                />
                {cleanLinkedWaPhone.length >= 6 && (
                  <div className="flex items-center gap-3 rounded-lg border border-[#25D366]/25 bg-[#0A130E] p-2.5">
                    {waQrUrl && (
                      <img
                        src={waQrUrl}
                        alt="QR WhatsApp direct"
                        className="h-16 w-16 shrink-0 rounded bg-white p-0.5"
                      />
                    )}
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="truncate font-mono text-[11px] font-semibold text-[#86EFAC]">
                        +{cleanLinkedWaPhone}
                      </div>
                      <p className="text-[10px] text-[#CBD5E1]">
                        Les spectateurs scannent ce QR pour écrire directement sur votre WhatsApp.
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          onStageMessageToPreview({
                            id: `wa-contact-${Date.now()}`,
                            author: 'WhatsApp Direct',
                            text: `Écrivez-nous sur WhatsApp : +${cleanLinkedWaPhone}`,
                            platform: 'whatsapp',
                            timestamp: Date.now(),
                          })
                        }
                        className="rounded bg-[#25D366]/25 px-2 py-1 text-[10px] font-bold text-[#86EFAC] hover:bg-[#25D366]/40"
                      >
                        Afficher mon numéro à l’antenne
                      </button>
                    </div>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-1.5">
                  <a
                    href="https://web.whatsapp.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg bg-[#25D366] px-2.5 text-[11px] font-bold text-[#052E16] hover:bg-[#22C55E] transition-colors"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>WhatsApp Web</span>
                  </a>
                  <a
                    href={`whatsapp://send${cleanLinkedWaPhone.length >= 6 ? `?phone=${cleanLinkedWaPhone}` : ''}`}
                    className="flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg border border-[#25D366]/50 bg-[#0A130E] px-2.5 text-[11px] font-semibold text-[#86EFAC] hover:bg-[#14301F] transition-colors"
                  >
                    <Phone className="h-3.5 w-3.5" />
                    <span>App Bureau</span>
                  </a>
                </div>
                {waServerStatus && (
                  <div className="rounded-lg border border-white/10 bg-[#0A130E] px-2.5 py-1.5 text-[10px] text-[#CBD5E1]">
                    {waServerStatus.configured ? (
                      <span className="text-[#4ADE80] font-semibold">
                        Passerelle serveur WhatsApp Cloud API active (réception &amp; envoi directs).
                      </span>
                    ) : (
                      <span>
                        Réception directe active via lien <span className="font-mono text-[#86EFAC]">wa.me</span> + QR Code. Webhook serveur : <span className="font-mono">{waServerStatus.webhookPath}</span>.
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-[#232830] bg-[#161A20] p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white">
                    Contacts & groupes ({waContacts.length})
                  </span>
                </div>
                {waContacts.length === 0 ? (
                  <p className="text-[11px] text-[#64748B]">
                    Enregistrez vos numéros (équipe, pasteur, technique, modérateurs) à droite pour envoyer le lien du direct en 1 clic.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-56 overflow-y-auto">
                    {waContacts.map((c) => (
                      <div
                        key={c.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-[#232830] bg-[#0D0F12] px-2.5 py-2"
                      >
                        <button
                          type="button"
                          onClick={() => setWaPhone(c.phone)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="truncate text-xs font-medium text-white">
                            {c.name}
                          </div>
                          <div className="font-mono text-[10px] text-[#64748B]">
                            +{c.phone}
                          </div>
                        </button>
                        <a
                          href={`https://wa.me/${c.phone}${waMessage.trim() ? `?text=${encodeURIComponent(waMessage.trim())}` : ''}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex h-7 items-center gap-1 rounded bg-[#16A34A]/20 px-2 text-[10px] font-semibold text-[#4ADE80] hover:bg-[#16A34A]/35"
                          title="Écrire à ce contact sur WhatsApp"
                        >
                          <Send className="h-3 w-3" />
                          <span>Écrire</span>
                        </a>
                        <button
                          type="button"
                          onClick={() =>
                            setWaContacts((prev) => prev.filter((item) => item.id !== c.id))
                          }
                          className="flex h-7 w-7 items-center justify-center rounded text-[#64748B] hover:text-[#F87171]"
                          title="Supprimer ce contact"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* RIGHT: Compose message + Bring WhatsApp message live */}
            <div className="flex flex-col gap-3 p-4 lg:col-span-7 lg:overflow-y-auto">
              <div className="rounded-xl border border-[#232830] bg-[#161A20] p-3.5 space-y-2.5">
                <div className="text-xs font-semibold text-white">
                  Envoyer un message rapide ou partager le direct
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="tel"
                    value={waPhone}
                    onChange={(e) => setWaPhone(e.target.value)}
                    placeholder="Numéro avec indicatif (ex: 243810000000)"
                    className="rounded-lg border border-[#2C333F] bg-[#0D0F12] px-3 py-2 text-xs text-white outline-none focus:border-[#25D366]"
                  />
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={waName}
                      onChange={(e) => setWaName(e.target.value)}
                      placeholder="Nom (pour enregistrer)"
                      className="min-w-0 flex-1 rounded-lg border border-[#2C333F] bg-[#0D0F12] px-2.5 py-2 text-xs text-white outline-none focus:border-[#25D366]"
                    />
                    <button
                      type="button"
                      disabled={cleanWaPhone.length < 6}
                      onClick={handleSaveWaContact}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#2C333F] bg-[#1A1E24] text-[#4ADE80] hover:border-[#25D366] disabled:opacity-40"
                      title="Enregistrer ce contact"
                    >
                      <UserPlus className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setWaMessage(
                        `Nous sommes EN DIRECT maintenant ! Écrivez-nous vos commentaires et prières ici : ${chatUrl}`
                      )
                    }
                    className="rounded border border-[#2C333F] bg-[#0D0F12] px-2 py-1 text-[10px] text-[#CBD5E1] hover:text-white"
                  >
                    Annonce « En direct » + lien
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setWaMessage((prev) =>
                        prev ? `${prev} ${chatUrl}` : chatUrl
                      )
                    }
                    className="rounded border border-[#2C333F] bg-[#0D0F12] px-2 py-1 text-[10px] text-[#CBD5E1] hover:text-white"
                  >
                    Insérer lien du chat
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setWaMessage(
                        `Écoutez notre Web Radio 24h/24 en direct ici : ${radioUrl}`
                      )
                    }
                    className="rounded border border-pink-500/40 bg-pink-500/10 px-2 py-1 text-[10px] text-pink-200 hover:bg-pink-500/20"
                  >
                    Lien Radio 24h/24
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setWaMessage(
                        `Regardez notre Chaîne TV 24h/24 en direct ici : ${tvUrl}`
                      )
                    }
                    className="rounded border border-blue-500/40 bg-blue-500/10 px-2 py-1 text-[10px] text-blue-200 hover:bg-blue-500/20"
                  >
                    Lien TV 24h/24
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setWaMessage(
                        'Bonjour équipe technique, êtes-vous prêts pour la transition ?'
                      )
                    }
                    className="rounded border border-[#2C333F] bg-[#0D0F12] px-2 py-1 text-[10px] text-[#CBD5E1] hover:text-white"
                  >
                    Message équipe
                  </button>
                </div>
                <textarea
                  rows={3}
                  value={waMessage}
                  onChange={(e) => setWaMessage(e.target.value)}
                  placeholder="Écrivez votre message WhatsApp…"
                  className="w-full rounded-lg border border-[#2C333F] bg-[#0D0F12] px-3 py-2 text-xs text-white outline-none focus:border-[#25D366]"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={waDirectUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex min-h-[36px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#25D366] px-4 text-xs font-bold text-[#052E16] hover:bg-[#22C55E]"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>
                      {cleanWaPhone.length >= 6
                        ? `Envoyer à +${cleanWaPhone}`
                        : 'Ouvrir & choisir un contact/groupe'}
                    </span>
                  </a>
                  {waServerStatus?.configured && (
                    <button
                      type="button"
                      disabled={waSendingApi || !waMessage.trim() || (cleanWaPhone.length < 6 && cleanLinkedWaPhone.length < 6)}
                      onClick={() => void handleSendViaCloudApi()}
                      className="flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#25D366] bg-[#0F1F16] px-3 text-xs font-semibold text-[#86EFAC] hover:bg-[#163623] disabled:opacity-40"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>{waSendingApi ? 'Envoi...' : 'Envoi direct API'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!waMessage.trim()}
                    onClick={() => void handleCopyWaMessage()}
                    className="flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#2C333F] bg-[#1A1E24] px-3 text-xs text-[#CBD5E1] hover:text-white disabled:opacity-40"
                  >
                    {waCopied ? (
                      <Check className="h-3.5 w-3.5 text-[#4ADE80]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{waCopied ? 'Copié' : 'Copier'}</span>
                  </button>
                </div>
                {waSendFeedback && (
                  <p className="text-[11px] font-medium text-[#86EFAC]">{waSendFeedback}</p>
                )}
              </div>

              <form
                onSubmit={handleStageWaIncoming}
                className="rounded-xl border border-[#232830] bg-[#161A20] p-3.5 space-y-2.5"
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                  <Tv className="h-3.5 w-3.5 text-[#60A5FA]" />
                  <span>Afficher un message WhatsApp reçu à l’écran</span>
                </div>
                <p className="text-[11px] text-[#94A3B8]">
                  Collez ici un témoignage, une question ou un sujet de prière reçu sur WhatsApp pour le placer en bandeau dans l’Aperçu avant Transition.
                </p>
                <input
                  type="text"
                  value={waIncomingAuthor}
                  onChange={(e) => setWaIncomingAuthor(e.target.value)}
                  placeholder="Nom de l’expéditeur (ex: Marie)"
                  className="w-full rounded-lg border border-[#2C333F] bg-[#0D0F12] px-3 py-1.5 text-xs text-white outline-none focus:border-[#3B82F6]"
                />
                <textarea
                  rows={2}
                  value={waIncomingText}
                  onChange={(e) => setWaIncomingText(e.target.value)}
                  placeholder="Texte du message WhatsApp à projeter…"
                  className="w-full rounded-lg border border-[#2C333F] bg-[#0D0F12] px-3 py-1.5 text-xs text-white outline-none focus:border-[#3B82F6]"
                />
                <button
                  type="submit"
                  disabled={!waIncomingText.trim()}
                  className="flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-lg bg-[#3B82F6] text-xs font-semibold text-white hover:bg-[#2563EB] disabled:opacity-40"
                >
                  <Tv className="h-3.5 w-3.5" />
                  <span>Ajouter & envoyer en Aperçu</span>
                </button>
              </form>
            </div>
          </div>
        ) : (
        <div className="grid flex-1 min-h-0 grid-cols-1 divide-y divide-[#232830] overflow-y-auto lg:grid-cols-12 lg:divide-x lg:divide-y-0 lg:overflow-hidden">
          {/* LEFT: Share Link + Manual Comment Input */}
          <div className="flex flex-col gap-3 bg-[#101318] p-4 lg:col-span-4 lg:overflow-y-auto">
            <div className="rounded-lg border border-[#232830] bg-[#161A20] p-3 space-y-2.5">
              <div className="text-xs font-semibold text-white">
                Lien public pour vos internautes
              </div>
              <p className="text-[11px] leading-relaxed text-[#94A3B8]">
                Partagez ce lien ou ce QR code (description YouTube, Facebook, groupe WhatsApp) : les spectateurs vous écrivent en direct <strong>sans compte ni e-mail</strong>.
              </p>
              {qrUrl && (
                <div className="mx-auto w-fit rounded-lg bg-white p-1.5">
                  <img
                    src={qrUrl}
                    alt="QR code du chat en direct"
                    className="h-28 w-28"
                  />
                </div>
              )}
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  readOnly
                  value={chatUrl}
                  aria-label="Lien du chat en direct"
                  className="min-w-0 flex-1 rounded border border-[#2C333F] bg-[#0D0F12] px-2 py-1.5 font-mono text-[10px] text-[#CBD5E1] outline-none"
                />
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded border border-[#2C333F] bg-[#1A1E24] text-[#CBD5E1] hover:border-[#3B82F6] hover:text-white"
                  title="Copier le lien du chat"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-[#4ADE80]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>

            <form
              onSubmit={handleAddManual}
              className="rounded-lg border border-[#232830] bg-[#161A20] p-3 space-y-2"
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                <Plus className="h-3.5 w-3.5 text-[#60A5FA]" />
                <span>Ajouter un commentaire externe</span>
              </div>
              <p className="text-[10px] text-[#94A3B8] leading-relaxed">
                Copiez ici un commentaire reçu sur YouTube, Facebook ou TikTok pour l’afficher à l’écran (les chats privés des plateformes exigent une clé API OAuth officielle pour une lecture automatique).
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  value={manualAuthor}
                  onChange={(e) => setManualAuthor(e.target.value)}
                  placeholder="Pseudo"
                  className="rounded border border-[#2C333F] bg-[#0D0F12] px-2 py-1.5 text-[11px] text-white outline-none focus:border-[#3B82F6]"
                />
                <select
                  value={manualPlatform}
                  onChange={(e) =>
                    setManualPlatform(e.target.value as LiveChatPlatform)
                  }
                  className="rounded border border-[#2C333F] bg-[#0D0F12] px-1.5 py-1.5 text-[11px] text-[#E2E8F0] outline-none"
                >
                  <option value="youtube">YouTube</option>
                  <option value="facebook">Facebook</option>
                  <option value="tiktok">TikTok</option>
                  <option value="twitch">Twitch</option>
                  <option value="x">X</option>
                  <option value="manual">Autre</option>
                </select>
              </div>
              <textarea
                rows={2}
                value={manualText}
                onChange={(e) => setManualText(e.target.value)}
                placeholder="Message ou question de l’internaute…"
                className="w-full rounded border border-[#2C333F] bg-[#0D0F12] px-2 py-1.5 text-[11px] text-white outline-none focus:border-[#3B82F6]"
              />
              <button
                type="submit"
                disabled={!manualText.trim()}
                className="flex min-h-[34px] w-full items-center justify-center gap-1.5 rounded bg-[#3B82F6] text-xs font-semibold text-white hover:bg-[#2563EB] disabled:opacity-40"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Ajouter au fil</span>
              </button>
            </form>
          </div>

          {/* RIGHT: Live Message Feed */}
          <div className="flex flex-col min-h-0 lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#232830] px-4 py-2.5 shrink-0">
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: `Tous (${messages.length})` },
                    { id: 'unread', label: `À lire (${unreadCount})` },
                    {
                      id: 'pinned',
                      label: `Épinglés (${messages.filter((m) => m.pinned).length})`,
                    },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setFilter(item.id)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      filter === item.id
                        ? 'bg-[#3B82F6] text-white'
                        : 'bg-[#1A1E24] text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  className="flex items-center gap-1 text-[11px] text-[#60A5FA] hover:underline"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  <span>Tout marquer lu</span>
                </button>
              )}
              {onToggleTicker && (
                <button
                  type="button"
                  onClick={onToggleTicker}
                  className={`flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    tickerEnabled
                      ? 'border-[#22C55E] bg-[#22C55E]/20 text-[#86EFAC]'
                      : 'border-[#2C333F] bg-[#1A1E24] text-[#CBD5E1] hover:text-white'
                  }`}
                >
                  <Tv className="h-3.5 w-3.5" />
                  <span>{tickerEnabled ? 'Bandeau ACTIF' : 'Activer bandeau'}</span>
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2 max-h-[380px] lg:max-h-none">
              {filtered.length === 0 ? (
                <div className="flex h-40 flex-col items-center justify-center text-center text-xs text-[#64748B]">
                  <MessageCircle className="mb-2 h-7 w-7 opacity-40" />
                  <p>Aucun message dans ce filtre pour le moment.</p>
                </div>
              ) : (
                filtered.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-lg border p-3 transition-colors ${
                      m.pinned
                        ? 'border-amber-500/60 bg-amber-500/10'
                        : !m.read
                          ? 'border-[#3B82F6]/45 bg-[#161E2B]'
                          : 'border-[#232830] bg-[#181C22]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="rounded px-1.5 py-0.5 text-[9px] font-bold uppercase text-white shrink-0"
                          style={{
                            backgroundColor: PLATFORM_COLORS[m.platform],
                          }}
                        >
                          {PLATFORM_LABELS[m.platform]}
                        </span>
                        <span className="text-xs font-semibold text-white truncate">
                          {m.author}
                        </span>
                        <span className="font-mono text-[10px] text-[#64748B]">
                          {new Date(m.timestamp).toLocaleTimeString('fr-FR', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onStageMessageToPreview(m)}
                          className="flex items-center gap-1 rounded bg-[#3B82F6] px-2 py-1 text-[10px] font-semibold text-white hover:bg-[#2563EB] whitespace-nowrap"
                          title="Placer ce commentaire en bandeau d’aperçu (Transition pour passer en direct)"
                        >
                          <Tv className="h-3 w-3" />
                          <span>Aperçu</span>
                        </button>
                        {onToggleMessageInTicker && (
                          <button
                            type="button"
                            onClick={() => onToggleMessageInTicker(m)}
                            className={`rounded border px-2 py-1 text-[10px] font-semibold whitespace-nowrap ${
                              tickerItemIds?.has(m.id)
                                ? 'border-[#22C55E] bg-[#22C55E]/20 text-[#86EFAC]'
                                : 'border-[#2C333F] bg-[#13161B] text-[#CBD5E1] hover:text-white'
                            }`}
                            title="Ajouter / retirer de la bande défilante à l’antenne"
                          >
                            {tickerItemIds?.has(m.id) ? 'Défile ✓' : 'Défiler'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onToggleRead(m.id)}
                          className={`flex h-7 w-7 items-center justify-center rounded border ${
                            m.read
                              ? 'border-[#22C55E]/50 bg-[#16A34A]/15 text-[#4ADE80]'
                              : 'border-[#2C333F] bg-[#13161B] text-[#94A3B8] hover:text-white'
                          }`}
                          title={m.read ? 'Marquer non lu' : 'Marquer lu'}
                        >
                          <Check className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onTogglePin(m.id)}
                          className={`flex h-7 w-7 items-center justify-center rounded border ${
                            m.pinned
                              ? 'border-amber-500/60 bg-amber-500/20 text-amber-300'
                              : 'border-[#2C333F] bg-[#13161B] text-[#94A3B8] hover:text-white'
                          }`}
                          title={m.pinned ? 'Désépingler' : 'Épingler'}
                        >
                          <Pin className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteMessage(m.id)}
                          className="flex h-7 w-7 items-center justify-center rounded border border-[#2C333F] bg-[#13161B] text-[#94A3B8] hover:text-[#F87171]"
                          title="Supprimer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#E2E8F0] break-words">
                      {m.text}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
        )}
      </div>
    </div>
  );
};

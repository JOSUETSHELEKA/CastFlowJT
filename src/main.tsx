import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ConferenceRoomView } from './components/ConferenceRoomView.tsx';
import { DuplexGuestView } from './components/DuplexGuestView.tsx';
import { MultiviewWall } from './components/MultiviewWall.tsx';
import { PhoneCameraView } from './components/PhoneCameraView.tsx';
import { ProjectorView } from './components/ProjectorView.tsx';
import { PublicChatView } from './components/PublicChatView.tsx';
import { PublicRadioView } from './components/PublicRadioView.tsx';
import { PublicTvView } from './components/PublicTvView.tsx';
import { FollowedChannel } from './types/studio.ts';
import './index.css';

const ROOM_ID_RE = /^[A-Za-z0-9_-]{6,32}$/;
const CHANNELS_STORAGE_KEY = 'castflow-followed-channels';

function loadFollowedChannels(): FollowedChannel[] {
  try {
    const raw = localStorage.getItem(CHANNELS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function StandaloneMultiview() {
  const [channels, setChannels] = useState<FollowedChannel[]>(() =>
    loadFollowedChannels()
  );

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === CHANNELS_STORAGE_KEY) {
        setChannels(loadFollowedChannels());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const persist = (next: FollowedChannel[]) => {
    setChannels(next);
    try {
      localStorage.setItem(CHANNELS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleAdd = (name: string, url: string) => {
    const next: FollowedChannel[] = [
      ...channels,
      {
        id: `ch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name,
        url,
        muted: true,
        addedAt: Date.now(),
      },
    ];
    persist(next);
    return true;
  };

  const handleRemove = (id: string) => {
    persist(channels.filter((c) => c.id !== id));
  };

  const handleToggleMute = (id: string) => {
    persist(
      channels.map((c) => (c.id === id ? { ...c, muted: !c.muted } : c))
    );
  };

  return (
    <MultiviewWall
      standalone
      channels={channels}
      onAddChannel={handleAdd}
      onRemoveChannel={handleRemove}
      onToggleMute={handleToggleMute}
    />
  );
}

function readRoomParam(key: string): string | null {
  const fromSearch = new URLSearchParams(window.location.search).get(key);
  if (fromSearch && ROOM_ID_RE.test(fromSearch)) return fromSearch;
  if (window.location.hash.includes(`${key}=`)) {
    const rawHash = window.location.hash.replace(/^#\/?\??/, '');
    const fromHash = new URLSearchParams(rawHash).get(key);
    if (fromHash && ROOM_ID_RE.test(fromHash)) return fromHash;
  }
  return null;
}

function readRawParam(key: string): string | null {
  const fromSearch = new URLSearchParams(window.location.search).get(key);
  if (fromSearch) return fromSearch;
  if (window.location.hash.includes(`${key}=`)) {
    const rawHash = window.location.hash.replace(/^#\/?\??/, '');
    return new URLSearchParams(rawHash).get(key);
  }
  return null;
}

function Root() {
  const [guestRoomId] = useState<string | null>(() => readRoomParam('duplex'));
  const [camRoomId] = useState<string | null>(() => readRoomParam('cam'));
  const [projectorRoomId] = useState<string | null>(() =>
    readRoomParam('projector')
  );
  const [projectorView] = useState<string>(
    () => readRawParam('view') || 'program'
  );
  const [chatRoomId, setChatRoomId] = useState<string | null>(() =>
    readRoomParam('chat')
  );
  const [radioRoomId, setRadioRoomId] = useState<string | null>(() =>
    readRoomParam('radio')
  );
  const [tvRoomId, setTvRoomId] = useState<string | null>(() =>
    readRoomParam('tv')
  );
  const [confRoomId, setConfRoomId] = useState<string | null>(() =>
    readRoomParam('conf')
  );
  const [isMultiview] = useState<boolean>(() => {
    return new URLSearchParams(window.location.search).get('multiview') === '1';
  });

  useEffect(() => {
    if (camRoomId) {
      document.title = 'JT STUDIO 2026 Cam — Caméra mobile / PC';
    } else if (guestRoomId) {
      document.title = 'JT STUDIO 2026 Duplex — Invité';
    } else if (projectorRoomId) {
      document.title = 'JT STUDIO 2026 Projecteur — Écran externe';
    } else if (chatRoomId) {
      document.title = 'JT STUDIO 2026 — Chat en direct';
    } else if (radioRoomId) {
      document.title = 'JT STUDIO 2026 — Radio 24h/24';
    } else if (tvRoomId) {
      document.title = 'JT STUDIO 2026 — TV en direct 24h/24';
    } else if (confRoomId) {
      document.title = 'JT STUDIO 2026 — Visioconférence (100 places)';
    }
  }, [camRoomId, guestRoomId, projectorRoomId, chatRoomId, radioRoomId, tvRoomId, confRoomId]);

  if (tvRoomId) {
    return (
      <PublicTvView
        roomId={tvRoomId}
        onExit={() => {
          const url = new URL(window.location.href);
          url.searchParams.delete('tv');
          window.history.replaceState({}, '', url.toString());
          setTvRoomId(null);
        }}
      />
    );
  }

  if (radioRoomId) {
    return (
      <PublicRadioView
        roomId={radioRoomId}
        onExit={() => {
          const url = new URL(window.location.href);
          url.searchParams.delete('radio');
          window.history.replaceState({}, '', url.toString());
          setRadioRoomId(null);
        }}
      />
    );
  }

  if (confRoomId) {
    return (
      <ConferenceRoomView
        roomId={confRoomId}
        onExit={() => {
          const url = new URL(window.location.href);
          url.searchParams.delete('conf');
          window.history.replaceState({}, '', url.toString());
          setConfRoomId(null);
        }}
      />
    );
  }

  if (chatRoomId) {
    return (
      <PublicChatView
        roomId={chatRoomId}
        onExit={() => {
          const url = new URL(window.location.href);
          url.searchParams.delete('chat');
          window.history.replaceState({}, '', url.toString());
          setChatRoomId(null);
        }}
      />
    );
  }

  if (camRoomId) {
    return <PhoneCameraView roomId={camRoomId} />;
  }

  if (guestRoomId) {
    return <DuplexGuestView roomId={guestRoomId} />;
  }

  if (projectorRoomId) {
    return <ProjectorView roomId={projectorRoomId} viewTarget={projectorView} />;
  }

  if (isMultiview) {
    return <StandaloneMultiview />;
  }

  return <App />;
}

createRoot(document.getElementById('root')!).render(<Root />);

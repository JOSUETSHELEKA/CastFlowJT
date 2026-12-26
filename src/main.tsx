import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { DuplexGuestView } from './components/DuplexGuestView.tsx';
import { MultiviewWall } from './components/MultiviewWall.tsx';
import { PhoneCameraView } from './components/PhoneCameraView.tsx';
import { ProjectorView } from './components/ProjectorView.tsx';
import { PublicChatView } from './components/PublicChatView.tsx';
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
  const [isMultiview] = useState<boolean>(() => {
    return new URLSearchParams(window.location.search).get('multiview') === '1';
  });

  useEffect(() => {
    if (camRoomId) {
      document.title = 'CastFlowJT Cam — Caméra mobile';
    } else if (guestRoomId) {
      document.title = 'CastFlowJT Duplex — Invité';
    } else if (projectorRoomId) {
      document.title = 'CastFlowJT Projecteur — Écran externe';
    } else if (chatRoomId) {
      document.title = 'CastFlowJT Chat en direct';
    }
  }, [camRoomId, guestRoomId, projectorRoomId, chatRoomId]);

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
    // Strictly isolated phone camera view: NEVER fall back to the full studio <App />
    return <PhoneCameraView roomId={camRoomId} />;
  }

  if (guestRoomId) {
    // Strictly isolated duplex guest view: NEVER fall back to the full studio <App />
    return <DuplexGuestView roomId={guestRoomId} />;
  }

  if (projectorRoomId) {
    // Strictly isolated projector view: NEVER fall back to the full studio <App />
    return <ProjectorView roomId={projectorRoomId} viewTarget={projectorView} />;
  }

  if (isMultiview) {
    return <StandaloneMultiview />;
  }

  return <App />;
}

createRoot(document.getElementById('root')!).render(<Root />);

import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { DuplexGuestView } from './components/DuplexGuestView.tsx';
import { MultiviewWall } from './components/MultiviewWall.tsx';
import { PhoneCameraView } from './components/PhoneCameraView.tsx';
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

function Root() {
  const [guestRoomId, setGuestRoomId] = useState<string | null>(() => {
    const param = new URLSearchParams(window.location.search).get('duplex');
    return param && ROOM_ID_RE.test(param) ? param : null;
  });
  const [camRoomId, setCamRoomId] = useState<string | null>(() => {
    const param = new URLSearchParams(window.location.search).get('cam');
    return param && ROOM_ID_RE.test(param) ? param : null;
  });
  const [chatRoomId, setChatRoomId] = useState<string | null>(() => {
    const param = new URLSearchParams(window.location.search).get('chat');
    return param && ROOM_ID_RE.test(param) ? param : null;
  });
  const [isMultiview] = useState<boolean>(() => {
    return new URLSearchParams(window.location.search).get('multiview') === '1';
  });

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
    return (
      <PhoneCameraView
        roomId={camRoomId}
        onExit={() => {
          const url = new URL(window.location.href);
          url.searchParams.delete('cam');
          window.history.replaceState({}, '', url.toString());
          setCamRoomId(null);
        }}
      />
    );
  }

  if (guestRoomId) {
    return (
      <DuplexGuestView
        roomId={guestRoomId}
        onExit={() => {
          const url = new URL(window.location.href);
          url.searchParams.delete('duplex');
          window.history.replaceState({}, '', url.toString());
          setGuestRoomId(null);
        }}
      />
    );
  }

  if (isMultiview) {
    return <StandaloneMultiview />;
  }

  return <App />;
}

createRoot(document.getElementById('root')!).render(<Root />);

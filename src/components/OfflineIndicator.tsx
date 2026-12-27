import React, { useEffect, useState } from 'react';
import { Check, DownloadCloud, WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const [swReady, setSwReady] = useState(false);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }
    let mounted = true;
    navigator.serviceWorker.ready
      .then(() => {
        if (mounted) setSwReady(true);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 left-3 right-3 sm:right-auto sm:left-4 z-50 flex items-center gap-2.5 rounded-lg border border-amber-500/40 bg-[#1A1E24]/95 px-3.5 py-2 text-xs font-medium text-amber-200 shadow-xl backdrop-blur lg:bottom-9">
      <WifiOff className="h-4 w-4 shrink-0 text-amber-400" />
      <div className="min-w-0 leading-snug">
        <div className="font-semibold text-amber-300">
          Mode hors ligne actif
        </div>
        <div className="text-[11px] text-[#CBD5E1]">
          {swReady
            ? 'Studio prêt sans internet : scènes, médias locaux, bibles et cantiques disponibles.'
            : 'Scènes, médias locaux et enregistrement restent disponibles localement.'}
        </div>
      </div>
      {swReady && (
        <span className="hidden sm:inline-flex items-center gap-1 rounded border border-[#22C55E]/40 bg-[#16A34A]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#4ADE80] shrink-0">
          <Check className="h-3 w-3" />
          Cache OK
        </span>
      )}
    </div>
  );
};

export async function precacheAppForOffline(): Promise<{
  ok: boolean;
  cachedCount: number;
  message: string;
}> {
  if (typeof window === 'undefined' || !('caches' in window)) {
    return {
      ok: false,
      cachedCount: 0,
      message: 'Le cache hors ligne n’est pas disponible sur ce navigateur.',
    };
  }
  try {
    const cache = await caches.open('castflowjt-offline-v1');
    const urls = new Set<string>(['/', '/index.html', '/icon.svg', '/manifest.webmanifest']);
    // Cache current loaded scripts, stylesheets & images
    document
      .querySelectorAll<HTMLElement>('script[src], link[href], img[src]')
      .forEach((el) => {
        const raw =
          el.getAttribute('src') || el.getAttribute('href') || '';
        if (!raw) return;
        try {
          const parsed = new URL(raw, window.location.origin);
          if (parsed.origin === window.location.origin) {
            urls.add(parsed.pathname + parsed.search);
          }
        } catch {
          // ignore
        }
      });

    let count = 0;
    await Promise.all(
      Array.from(urls).map(async (u) => {
        try {
          const res = await fetch(u, { credentials: 'same-origin' });
          if (res.ok) {
            await cache.put(u, res);
            count++;
          }
        } catch {
          // ignore individual missing optional asset
        }
      })
    );

    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready.catch(() => {});
    }

    return {
      ok: count > 0,
      cachedCount: count,
      message: `${count} ressource${count > 1 ? 's' : ''} enregistrée${count > 1 ? 's' : ''} pour une utilisation sans connexion internet.`,
    };
  } catch {
    return {
      ok: false,
      cachedCount: 0,
      message: 'Impossible de préparer le cache hors ligne.',
    };
  }
}

export const OfflineCacheIcon = DownloadCloud;

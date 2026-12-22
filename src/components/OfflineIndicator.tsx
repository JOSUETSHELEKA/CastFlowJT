import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 left-4 z-50 flex items-center gap-2 rounded-lg border border-amber-500/40 bg-[#1A1E24] px-3 py-2 text-xs font-medium text-amber-300 shadow-lg lg:bottom-4">
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>Hors ligne — Enregistrement local disponible</span>
    </div>
  );
};

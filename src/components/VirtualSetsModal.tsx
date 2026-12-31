import React, { useMemo, useState } from 'react';
import { MonitorPlay, Search, Sparkles, X } from 'lucide-react';
import {
  VIRTUAL_SETS,
  VirtualSetCategory,
  VirtualSetPreset,
  buildVirtualSetScene,
} from '../data/virtualSets';
import { Scene } from '../types/studio';

interface VirtualSetsModalProps {
  onCreateVirtualScene: (scene: Scene) => void;
  onApplyBackgroundToPreview: (preset: VirtualSetPreset) => void;
  onClose: () => void;
}

const CATEGORIES: ('Tous' | VirtualSetCategory)[] = [
  'Tous',
  'Journal TV',
  'Église',
  'Talk-show',
  'Conférence',
  'Studio',
  'Nature & Ciel',
  'Lumière & Or',
  'Minimaliste',
];

export const VirtualSetsModal: React.FC<VirtualSetsModalProps> = ({
  onCreateVirtualScene,
  onApplyBackgroundToPreview,
  onClose,
}) => {
  const [category, setCategory] = useState<'Tous' | VirtualSetCategory>('Tous');
  const [search, setSearch] = useState('');
  const [withChromaKey, setWithChromaKey] = useState(true);
  const [failedImages, setFailedImages] = useState<Set<string>>(new Set());

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return VIRTUAL_SETS.filter((v) => {
      if (category !== 'Tous' && v.category !== category) return false;
      if (!q) return true;
      return (
        v.name.toLowerCase().includes(q) ||
        v.category.toLowerCase().includes(q) ||
        v.description.toLowerCase().includes(q)
      );
    });
  }, [category, search]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-t-2xl border border-[#262B34] bg-[#13161B] text-[#F1F5F9] sm:rounded-xl">
        <div className="flex items-center justify-between gap-4 border-b border-[#232830] px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <MonitorPlay className="h-4 w-4 text-[#60A5FA] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-[Manrope] text-base font-semibold text-white truncate">
                Plateaux virtuels &amp; Fonds ({filtered.length} / {VIRTUAL_SETS.length})
              </h2>
              <p className="text-xs text-[#94A3B8]">
                Plus de 60 fonds prêts hors-ligne pour cultes, journal TV, podcast, nature, or et conférences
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

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#232830] px-5 py-2.5">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`min-h-[32px] rounded-md px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  category === cat
                    ? 'bg-[#3B82F6] text-white'
                    : 'bg-[#1A1E24] text-[#94A3B8] hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-48">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher un fond..."
                className="h-8 w-full rounded-md border border-[#2C333F] bg-[#0D0F12] pl-8 pr-2.5 text-xs text-white placeholder:text-[#64748B] outline-none focus:border-[#3B82F6]"
              />
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-xs text-[#CBD5E1] shrink-0">
              <input
                type="checkbox"
                checked={withChromaKey}
                onChange={(e) => setWithChromaKey(e.target.checked)}
                className="h-4 w-4 accent-[#22C55E]"
              />
              <span>Fond vert caméra</span>
            </label>
          </div>
        </div>

        <div className="grid flex-1 grid-cols-1 gap-3.5 overflow-y-auto p-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((preset) => {
            const imgFailed = failedImages.has(preset.id);
            return (
              <div
                key={preset.id}
                className="flex flex-col overflow-hidden rounded-lg border border-[#262B34] bg-[#181C22] hover:border-[#3B82F6]/60 transition-colors"
              >
                <div
                  className="relative aspect-video w-full overflow-hidden bg-[#0A0C10]"
                  style={{
                    background: preset.gradientCss || preset.fallbackColor,
                  }}
                >
                  {preset.imageUrl && !imgFailed ? (
                    <img
                      src={preset.imageUrl}
                      alt={preset.name}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedImages((prev) => new Set(prev).add(preset.id))
                      }
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center">
                      <Sparkles className="h-8 w-8 text-white/25" />
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent px-3 py-2">
                    <div className="text-[11px] font-medium text-[#CBD5E1]">
                      {preset.category}
                      {preset.defaultChroma ? ' · Compatible fond vert' : ''}
                    </div>
                    <div className="text-sm font-semibold text-white">
                      {preset.name}
                    </div>
                  </div>
                </div>

                <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
                  <p className="text-xs leading-relaxed text-[#94A3B8]">
                    {preset.description}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onCreateVirtualScene(
                          buildVirtualSetScene(
                            preset,
                            withChromaKey && preset.defaultChroma
                          )
                        )
                      }
                      className="min-h-[36px] rounded-md bg-[#3B82F6] px-2.5 text-xs font-medium text-white transition-colors hover:bg-[#2563EB] whitespace-nowrap"
                    >
                      Créer en aperçu
                    </button>
                    <button
                      type="button"
                      onClick={() => onApplyBackgroundToPreview(preset)}
                      className="min-h-[36px] rounded-md border border-[#2C333F] bg-[#13161B] px-2.5 text-xs font-medium text-[#E2E8F0] transition-colors hover:bg-[#232830] whitespace-nowrap"
                    >
                      Fond seul
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

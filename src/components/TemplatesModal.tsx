import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Maximize2,
  Play,
  Search,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import {
  ANIMATION_OPTIONS,
  TEMPLATE_CATEGORIES,
  TEXT_TEMPLATES,
  TextTemplate,
  buildSourceFromTemplate,
} from '../data/textTemplates';
import { SceneSource } from '../types/studio';

interface TemplatesModalProps {
  onInsert: (source: SceneSource, openEditor?: boolean) => void;
  onClose: () => void;
}

const CATEGORIES = TEMPLATE_CATEGORIES;

function getFontFamilyCss(family: string): string {
  if (family === 'JetBrains Mono') return '"JetBrains Mono", monospace';
  if (family === 'Georgia') return 'Georgia, serif';
  if (family === 'Plus Jakarta Sans') return '"Plus Jakarta Sans", sans-serif';
  return '"Manrope", sans-serif';
}

const FAVORITES_KEY = 'jtstudio-template-favorites-v1';

function loadFavoriteIds(): string[] {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function getAnimClass(animation: string, isTicker: boolean, animate: boolean): string {
  if (!animate) return '';
  if (isTicker) return 'tpl-anim-ticker';
  if (animation === 'slideLeft' || animation === 'slideRight') return 'tpl-anim-slide-left';
  if (animation === 'slideUp' || animation === 'slideDown') return 'tpl-anim-slide-up';
  if (animation === 'fade') return 'tpl-anim-fade';
  if (animation === 'pop' || animation === 'zoom') return 'tpl-anim-pop';
  if (animation === 'pulse') return 'animate-pulse';
  if (animation === 'none') return '';
  return 'tpl-anim-slide-up';
}

function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length < 6) return false;
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  return (0.299 * r + 0.587 * g + 0.114 * b) > 165;
}

function renderTemplateStage(
  tpl: TextTemplate,
  size: 'card' | 'large',
  animate: boolean
) {
  const d = tpl.defaults;
  const isLarge = size === 'large';
  const isTicker = d.styleVariant === 'ticker';
  const isLowerThird = tpl.sourceType === 'lowerThird';
  const animClass = getAnimClass(d.animation, isTicker, animate);

  const bgAlphaHex = Math.round(Math.max(0, Math.min(1, d.bgOpacity)) * 255)
    .toString(16)
    .padStart(2, '0');
  const computedBg = d.bgOpacity > 0 ? `${d.bgColor}${bgAlphaHex}` : 'transparent';

  const textIsDark = isLightHex(d.textColor);
  const cardIsLight = d.bgOpacity >= 0.35 ? isLightHex(d.bgColor) : !textIsDark;
  const stageBg =
    d.bgOpacity < 0.35 && textIsDark
      ? 'linear-gradient(135deg, #CBD5E1 0%, #E2E8F0 50%, #94A3B8 100%)'
      : 'radial-gradient(circle at 30% 20%, #243248 0%, #0F172A 58%, #070B12 100%)';

  const subtitleColor = cardIsLight ? '#1E293B' : '#E2E8F0';
  const frameGuideBorder =
    d.bgOpacity < 0.35 && textIsDark ? 'border-slate-900/15' : 'border-white/15';

  return (
    <div
      className={`relative flex w-full overflow-hidden ${
        isLarge ? 'aspect-video min-h-[300px]' : 'aspect-video min-h-[190px]'
      }`}
      style={{ background: stageBg }}
    >
      {/* Subtle simulated broadcast background silhouette so templates read like real TV screens */}
      <div
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'radial-gradient(circle at 72% 38%, rgba(96,165,250,0.45), transparent 45%), linear-gradient(to right, rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.06) 1px, transparent 1px)',
          backgroundSize: '100% 100%, 40px 40px, 40px 40px',
        }}
      />
      {/* Broadcast safe frame guide */}
      <div className={`pointer-events-none absolute inset-[5%] rounded border ${frameGuideBorder}`} />
      <div
        className={`pointer-events-none absolute left-3 top-2.5 flex items-center gap-1.5 rounded px-1.5 py-0.5 text-[10px] font-mono ${
          d.bgOpacity < 0.35 && textIsDark
            ? 'bg-slate-900/15 text-slate-900'
            : 'bg-black/40 text-white/75'
        }`}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
        <span>ÉCRAN 16:9</span>
      </div>

      {/* Placement matching actual broadcast composition */}
      <div
        className={`relative z-10 flex w-full ${
          isTicker
            ? 'items-end justify-stretch px-0 pb-5'
            : isLowerThird
              ? 'items-end justify-start p-4 sm:p-5'
              : 'items-center justify-center p-5 sm:p-6'
        }`}
      >
        <div
          className={`max-w-full overflow-hidden ${animClass} ${
            d.styleVariant === 'pill'
              ? 'rounded-full px-6 py-2.5'
              : isTicker
                ? 'w-full rounded-none px-5 py-3'
                : d.styleVariant === 'cinema'
                  ? 'rounded-md px-6 py-3.5'
                  : 'rounded-lg px-5 py-3.5'
          } ${d.styleVariant === 'glass' ? 'backdrop-blur-md' : ''}`}
          style={{
            backgroundColor: computedBg,
            borderTop:
              d.styleVariant === 'broadcast' ||
              d.styleVariant === 'ticker' ||
              d.styleVariant === 'glass'
                ? `${isLarge ? 4 : 3}px solid ${d.accentColor}`
                : undefined,
            borderLeft:
              d.styleVariant === 'boxed'
                ? `${isLarge ? 5 : 4}px solid ${d.accentColor}`
                : undefined,
            border:
              d.borderWidth > 0
                ? `${Math.max(1, Math.min(3, d.borderWidth * 0.5))}px solid ${d.borderColor}`
                : undefined,
            boxShadow: d.bgOpacity > 0 ? '0 14px 36px rgba(0,0,0,0.48)' : undefined,
            textAlign: d.textAlign,
            width: isTicker ? '100%' : undefined,
          }}
        >
          <div
            className={`font-bold leading-snug ${
              isLarge
                ? isTicker
                  ? 'text-xl sm:text-2xl'
                  : 'text-2xl sm:text-4xl'
                : isTicker
                  ? 'text-sm sm:text-base whitespace-nowrap overflow-hidden text-ellipsis'
                  : 'text-lg sm:text-xl leading-tight'
            }`}
            style={{
              color: d.textColor,
              fontFamily: getFontFamilyCss(d.fontFamily),
              letterSpacing: `${d.letterSpacing * (isLarge ? 0.8 : 0.45)}px`,
              textShadow:
                d.bgOpacity < 0.25 && !textIsDark
                  ? '0 2px 10px rgba(0,0,0,0.85)'
                  : undefined,
            }}
          >
            {d.text}
          </div>
          {d.subText && (
            <div
              className={`mt-1.5 font-medium ${
                isLarge ? 'text-sm sm:text-lg' : 'text-xs sm:text-sm'
              }`}
              style={{
                color: subtitleColor,
                fontFamily: getFontFamilyCss(d.fontFamily),
              }}
            >
              {d.subText}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export const TemplatesModal: React.FC<TemplatesModalProps> = ({
  onInsert,
  onClose,
}) => {
  const [category, setCategory] = useState<string>('Tous');
  const [search, setSearch] = useState('');
  const [animatePreviews, setAnimatePreviews] = useState(true);
  const [largeGrid, setLargeGrid] = useState<boolean>(false);
  const [zoomTemplate, setZoomTemplate] = useState<TextTemplate | null>(null);
  const [visibleCount, setVisibleCount] = useState(24);
  const [favorites, setFavorites] = useState<string[]>(() => loadFavoriteIds());

  const toggleFavorite = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setFavorites((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return TEXT_TEMPLATES.filter((t) => {
      if (category === 'Favoris' && !favorites.includes(t.id)) return false;
      if (category !== 'Tous' && category !== 'Favoris' && t.category !== category) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.defaults.text.toLowerCase().includes(q)
      );
    });
  }, [category, search, favorites]);

  const displayed = useMemo(
    () => filtered.slice(0, visibleCount),
    [filtered, visibleCount]
  );

  const handleUse = (tpl: TextTemplate, editAfter: boolean) => {
    onInsert(buildSourceFromTemplate(tpl), editAfter);
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-sm p-2 sm:p-4">
      <div className="flex h-[94vh] w-full max-w-[1280px] flex-col overflow-hidden rounded-xl border border-[#262B34] bg-[#13161B] text-[#F1F5F9] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-[#232830] px-5 py-3.5 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {zoomTemplate ? (
              <button
                type="button"
                onClick={() => setZoomTemplate(null)}
                className="flex h-8 items-center gap-1.5 rounded-md border border-[#2C333F] bg-[#1A1E24] px-2.5 text-xs font-medium text-[#E2E8F0] hover:bg-[#232830]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Retour aux modèles</span>
              </button>
            ) : (
              <Sparkles className="h-5 w-5 text-[#60A5FA] shrink-0" />
            )}
            <div className="min-w-0">
              <h2 className="font-[Manrope] text-base sm:text-lg font-semibold text-white truncate">
                {zoomTemplate
                  ? `Aperçu en grand — ${zoomTemplate.name}`
                  : `Modèles de titres & intros (${filtered.length} / ${TEXT_TEMPLATES.length})`}
              </h2>
              <p className="text-xs text-[#94A3B8] truncate">
                {zoomTemplate
                  ? zoomTemplate.description
                  : 'Plus de 250 modèles modifiables en format 16:9 — cliquez pour prévisualiser ou ajouter'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-md text-[#94A3B8] hover:bg-[#232830] hover:text-white shrink-0"
            aria-label="Fermer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {zoomTemplate ? (
          /* Full-frame zoom preview of the chosen model */
          <div className="flex flex-1 flex-col gap-5 overflow-y-auto p-5 sm:p-7">
            <div className="mx-auto w-full max-w-4xl overflow-hidden rounded-xl border border-[#2C333F] shadow-2xl">
              {renderTemplateStage(zoomTemplate, 'large', animatePreviews)}
            </div>

            <div className="mx-auto flex w-full max-w-4xl flex-wrap items-center justify-between gap-4 rounded-xl border border-[#232830] bg-[#181C22] p-4">
              <div className="space-y-1 text-xs text-[#CBD5E1]">
                <div className="flex flex-wrap items-center gap-3">
                  <span>
                    Catégorie : <strong className="text-white">{zoomTemplate.category}</strong>
                  </span>
                  <span>
                    Police : <strong className="text-white">{zoomTemplate.defaults.fontFamily}</strong>
                  </span>
                  <span>
                    Animation :{' '}
                    <strong className="text-[#60A5FA]">
                      {ANIMATION_OPTIONS.find(
                        (a) => a.id === zoomTemplate.defaults.animation
                      )?.label || 'Statique'}
                    </strong>
                  </span>
                </div>
                <p className="text-[11px] text-[#94A3B8]">
                  Une fois inséré, vous pouvez librement modifier le texte, les couleurs, la police et redimensionner l’élément à la souris.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleFavorite(zoomTemplate.id)}
                  className={`flex min-h-[42px] items-center gap-1.5 rounded-lg border px-3.5 text-xs font-medium transition-colors ${
                    favorites.includes(zoomTemplate.id)
                      ? 'border-amber-400/70 bg-amber-500/20 text-amber-300'
                      : 'border-[#2C333F] bg-[#13161B] text-[#E2E8F0] hover:bg-[#232830]'
                  }`}
                >
                  <Star
                    className={`h-4 w-4 ${favorites.includes(zoomTemplate.id) ? 'fill-amber-400 text-amber-400' : ''}`}
                  />
                  <span>
                    {favorites.includes(zoomTemplate.id) ? 'Favori' : 'Ajouter aux favoris'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => handleUse(zoomTemplate, false)}
                  className="min-h-[42px] rounded-lg border border-[#2C333F] bg-[#13161B] px-4 text-xs font-medium text-[#E2E8F0] hover:bg-[#232830]"
                >
                  Ajouter tel quel
                </button>
                <button
                  type="button"
                  onClick={() => handleUse(zoomTemplate, true)}
                  className="min-h-[42px] rounded-lg bg-[#3B82F6] px-5 text-xs font-semibold text-white hover:bg-[#2563EB]"
                >
                  Adapter avant d’ajouter
                </button>
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Filter + search bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#232830] bg-[#161A20] px-5 py-3 shrink-0">
              <div className="flex items-center gap-1.5 overflow-x-auto">
                <button
                  type="button"
                  onClick={() => {
                    setCategory('Favoris');
                    setVisibleCount(24);
                  }}
                  className={`flex min-h-[34px] items-center gap-1 rounded-md px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    category === 'Favoris'
                      ? 'bg-amber-500 text-black'
                      : 'bg-[#1A1E24] text-amber-300 border border-amber-500/30 hover:bg-amber-500/15'
                  }`}
                >
                  <Star className={`h-3.5 w-3.5 ${category === 'Favoris' ? 'fill-black' : 'fill-amber-400'}`} />
                  <span>Favoris ({favorites.length})</span>
                </button>
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setCategory(cat);
                      setVisibleCount(24);
                    }}
                    className={`min-h-[34px] rounded-md px-3.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      category === cat
                        ? 'bg-[#3B82F6] text-white'
                        : 'bg-[#1A1E24] text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-56">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setVisibleCount(36);
                    }}
                    placeholder="Rechercher un modèle..."
                    className="h-9 w-full rounded-md border border-[#2C333F] bg-[#0D0F12] pl-8 pr-3 text-xs text-white placeholder:text-[#64748B] outline-none focus:border-[#3B82F6]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setLargeGrid((v) => !v)}
                  className={`flex h-9 items-center gap-1.5 rounded-md border px-3 text-xs font-medium whitespace-nowrap ${
                    largeGrid
                      ? 'border-[#3B82F6]/60 bg-[#3B82F6]/15 text-[#93C5FD]'
                      : 'border-[#2C333F] bg-[#1A1E24] text-[#94A3B8] hover:text-white'
                  }`}
                  title="Afficher les modèles en très grand format"
                >
                  <Maximize2 className="h-3 w-3" />
                  <span className="hidden sm:inline">{largeGrid ? 'Grille 2×' : 'Grand écran'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAnimatePreviews((v) => !v)}
                  className={`flex h-9 items-center gap-1.5 rounded-md border px-3 text-xs font-medium whitespace-nowrap ${
                    animatePreviews
                      ? 'border-[#3B82F6]/60 bg-[#3B82F6]/15 text-[#93C5FD]'
                      : 'border-[#2C333F] bg-[#1A1E24] text-[#94A3B8]'
                  }`}
                >
                  <Play className="h-3 w-3" />
                  <span className="hidden sm:inline">Animer</span>
                </button>
              </div>
            </div>

            {/* Large 16:9 animated visual gallery */}
            <div className={`grid flex-1 grid-cols-1 gap-5 overflow-y-auto p-5 ${largeGrid ? 'max-w-5xl mx-auto w-full' : 'lg:grid-cols-2'}`}>
              {displayed.map((tpl) => {
                const animLabel =
                  ANIMATION_OPTIONS.find((a) => a.id === tpl.defaults.animation)
                    ?.label || 'Statique';
                const isFav = favorites.includes(tpl.id);
                return (
                  <div
                    key={tpl.id}
                    className="group flex flex-col overflow-hidden rounded-xl border border-[#262B34] bg-[#181C22] transition-colors hover:border-[#3B82F6]/60"
                  >
                    {/* Large clickable 16:9 visual animated preview */}
                    <div
                      onClick={() => setZoomTemplate(tpl)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          setZoomTemplate(tpl);
                        }
                      }}
                      className="relative cursor-pointer overflow-hidden border-b border-[#232830]"
                      title="Cliquer pour voir ce modèle en plein écran"
                    >
                      {renderTemplateStage(tpl, largeGrid ? 'large' : 'card', animatePreviews)}
                      <button
                        type="button"
                        onClick={(e) => toggleFavorite(tpl.id, e)}
                        className={`absolute left-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-md border backdrop-blur transition-colors ${
                          isFav
                            ? 'border-amber-400 bg-amber-500/30 text-amber-300'
                            : 'border-white/15 bg-black/65 text-white/75 hover:text-amber-300'
                        }`}
                        title={isFav ? 'Retirer des favoris' : 'Mettre en favori'}
                        aria-label={isFav ? 'Retirer des favoris' : 'Mettre en favori'}
                      >
                        <Star className={`h-4 w-4 ${isFav ? 'fill-amber-400 text-amber-400' : ''}`} />
                      </button>
                      <div className="absolute right-2.5 top-2.5 flex items-center gap-1 rounded-md bg-black/70 px-2 py-1 text-[10px] font-medium text-white opacity-90 backdrop-blur transition-opacity group-hover:bg-[#3B82F6]">
                        <Maximize2 className="h-3 w-3" />
                        <span>Voir en grand</span>
                      </div>
                    </div>

                    {/* Details + actions */}
                    <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-semibold text-white">
                            {tpl.name}
                          </h3>
                          <span className="shrink-0 font-mono text-[10px] text-[#94A3B8]">
                            {tpl.category} · {animLabel}
                          </span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">
                          {tpl.description}
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => handleUse(tpl, true)}
                          className="min-h-[38px] rounded-md bg-[#3B82F6] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#2563EB] whitespace-nowrap"
                        >
                          Adapter &amp; Ajouter
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUse(tpl, false)}
                          className="min-h-[38px] rounded-md border border-[#2C333F] bg-[#13161B] px-3 text-xs font-medium text-[#E2E8F0] transition-colors hover:bg-[#232830] whitespace-nowrap"
                        >
                          Ajouter direct
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}

              {displayed.length < filtered.length && (
                <div className="col-span-full flex justify-center pt-2 pb-4">
                  <button
                    type="button"
                    onClick={() => setVisibleCount((n) => n + 36)}
                    className="rounded-lg border border-[#3B82F6]/50 bg-[#181C22] px-6 py-2.5 text-xs font-semibold text-[#93C5FD] hover:bg-[#3B82F6] hover:text-white transition-colors"
                  >
                    Charger plus ({filtered.length - displayed.length} modèles restants)
                  </button>
                </div>
              )}

              {filtered.length === 0 && (
                <div className="col-span-full flex flex-col items-center justify-center py-16 text-sm text-[#94A3B8]">
                  Aucun modèle ne correspond à « {search} ».
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

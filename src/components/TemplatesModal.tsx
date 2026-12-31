import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Maximize2,
  Play,
  Search,
  Sparkles,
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

function renderTemplateStage(
  tpl: TextTemplate,
  size: 'card' | 'large',
  animate: boolean
) {
  const d = tpl.defaults;
  const isLarge = size === 'large';
  const isTicker = d.styleVariant === 'ticker';
  const isLowerThird = tpl.sourceType === 'lowerThird';
  const animClass =
    animate && d.animation === 'pulse'
      ? 'animate-pulse'
      : animate && d.animation === 'pop'
        ? 'animate-bounce'
        : '';

  const bgAlphaHex = Math.round(Math.max(0, Math.min(1, d.bgOpacity)) * 255)
    .toString(16)
    .padStart(2, '0');
  const computedBg = d.bgOpacity > 0 ? `${d.bgColor}${bgAlphaHex}` : 'transparent';

  return (
    <div
      className={`relative flex w-full overflow-hidden ${
        isLarge ? 'aspect-video min-h-[260px]' : 'aspect-video'
      }`}
      style={{
        background:
          'radial-gradient(circle at 30% 25%, #1E293B 0%, #0B0F17 58%, #07090E 100%)',
      }}
    >
      {/* Subtle broadcast frame guide */}
      <div className="pointer-events-none absolute inset-[6%] rounded border border-white/10" />
      <div className="pointer-events-none absolute left-3 top-2.5 flex items-center gap-1.5 text-[10px] font-mono text-white/45">
        <span className="h-1.5 w-1.5 rounded-full bg-red-500/80" />
        <span>APERÇU 16:9</span>
      </div>

      {/* Placement matching actual broadcast composition */}
      <div
        className={`relative z-10 flex w-full p-4 ${
          isTicker
            ? 'items-end justify-stretch px-0 pb-4'
            : isLowerThird
              ? 'items-end justify-start pb-5 pl-5'
              : 'items-center justify-center'
        }`}
      >
        <div
          className={`max-w-full overflow-hidden ${animClass} ${
            d.styleVariant === 'pill'
              ? 'rounded-full px-6 py-2.5'
              : isTicker
                ? 'w-full rounded-none px-5 py-2.5'
                : d.styleVariant === 'cinema'
                  ? 'rounded-sm px-6 py-3'
                  : 'rounded-lg px-5 py-3'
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
            boxShadow: d.bgOpacity > 0 ? '0 12px 32px rgba(0,0,0,0.45)' : undefined,
            textAlign: d.textAlign,
          }}
        >
          <div
            className={`font-bold leading-tight ${
              isLarge
                ? isTicker
                  ? 'text-xl sm:text-2xl'
                  : 'text-2xl sm:text-3xl'
                : isTicker
                  ? 'text-xs sm:text-sm truncate'
                  : 'text-base sm:text-lg line-clamp-2'
            }`}
            style={{
              color: d.textColor,
              fontFamily: getFontFamilyCss(d.fontFamily),
              letterSpacing: `${d.letterSpacing * (isLarge ? 0.8 : 0.45)}px`,
            }}
          >
            {d.text}
          </div>
          {d.subText && (
            <div
              className={`mt-1 text-[#E2E8F0]/90 ${
                isLarge ? 'text-sm sm:text-base' : 'text-xs truncate'
              }`}
              style={{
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
  const [category, setCategory] =
    useState<(typeof CATEGORIES)[number]>('Tous');
  const [search, setSearch] = useState('');
  const [animatePreviews, setAnimatePreviews] = useState(true);
  const [zoomTemplate, setZoomTemplate] = useState<TextTemplate | null>(null);
  const [visibleCount, setVisibleCount] = useState(36);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return TEXT_TEMPLATES.filter((t) => {
      if (category !== 'Tous' && t.category !== category) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.defaults.text.toLowerCase().includes(q)
      );
    });
  }, [category, search]);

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
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => handleUse(zoomTemplate, true)}
                  className="min-h-[42px] rounded-lg border border-[#2C333F] bg-[#13161B] px-4 text-xs font-medium text-[#E2E8F0] hover:bg-[#232830]"
                >
                  Ajouter et personnaliser
                </button>
                <button
                  type="button"
                  onClick={() => handleUse(zoomTemplate, false)}
                  className="min-h-[42px] rounded-lg bg-[#3B82F6] px-5 text-xs font-semibold text-white hover:bg-[#2563EB]"
                >
                  Ajouter à l’aperçu
                </button>
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Filter + search bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#232830] bg-[#161A20] px-5 py-3 shrink-0">
              <div className="flex items-center gap-1.5 overflow-x-auto">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setCategory(cat);
                      setVisibleCount(36);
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

            {/* Spacious 16:9 visual gallery */}
            <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-5 md:grid-cols-2 xl:grid-cols-3">
              {displayed.map((tpl) => {
                const animLabel =
                  ANIMATION_OPTIONS.find((a) => a.id === tpl.defaults.animation)
                    ?.label || 'Statique';
                return (
                  <div
                    key={tpl.id}
                    className="group flex flex-col overflow-hidden rounded-xl border border-[#262B34] bg-[#181C22] transition-colors hover:border-[#3B82F6]/60"
                  >
                    {/* Large clickable 16:9 visual preview */}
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
                      {renderTemplateStage(tpl, 'card', animatePreviews)}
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
                          onClick={() => handleUse(tpl, false)}
                          className="min-h-[38px] rounded-md bg-[#3B82F6] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#2563EB] whitespace-nowrap"
                        >
                          Ajouter
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUse(tpl, true)}
                          className="min-h-[38px] rounded-md border border-[#2C333F] bg-[#13161B] px-3 text-xs font-medium text-[#E2E8F0] transition-colors hover:bg-[#232830] whitespace-nowrap"
                        >
                          Personnaliser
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

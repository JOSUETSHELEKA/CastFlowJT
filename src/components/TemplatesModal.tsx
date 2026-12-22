import React, { useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import {
  ANIMATION_OPTIONS,
  TEXT_TEMPLATES,
  TextTemplate,
  buildSourceFromTemplate,
} from '../data/textTemplates';
import { SceneSource } from '../types/studio';

interface TemplatesModalProps {
  onInsert: (source: SceneSource, openEditor?: boolean) => void;
  onClose: () => void;
}

const CATEGORIES = ['Tous', 'Bandeau', 'Titre', 'Alerte', 'Défilant'] as const;

export const TemplatesModal: React.FC<TemplatesModalProps> = ({
  onInsert,
  onClose,
}) => {
  const [category, setCategory] =
    useState<(typeof CATEGORIES)[number]>('Tous');

  const filtered =
    category === 'Tous'
      ? TEXT_TEMPLATES
      : TEXT_TEMPLATES.filter((t) => t.category === category);

  const handleUse = (tpl: TextTemplate, editAfter: boolean) => {
    onInsert(buildSourceFromTemplate(tpl), editAfter);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl border border-[#262B34] bg-[#13161B] text-[#F1F5F9] sm:rounded-xl">
        <div className="flex items-center justify-between gap-4 border-b border-[#232830] px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <Sparkles className="h-4 w-4 text-[#60A5FA] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-[Manrope] text-base font-semibold text-white truncate">
                Modèles de textes et animations
              </h2>
              <p className="text-xs text-[#94A3B8]">
                Insérez un modèle prêt à diffuser puis modifiez texte, couleurs, police et animation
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

        {/* Filter bar */}
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-[#232830] px-5 py-2.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`min-h-[32px] rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                category === cat
                  ? 'bg-[#3B82F6] text-white'
                  : 'bg-[#1A1E24] text-[#94A3B8] hover:text-white'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Templates Grid */}
        <div className="grid flex-1 grid-cols-1 gap-3 overflow-y-auto p-5 sm:grid-cols-2">
          {filtered.map((tpl) => {
            const animLabel =
              ANIMATION_OPTIONS.find((a) => a.id === tpl.defaults.animation)
                ?.label || 'Statique';
            return (
              <div
                key={tpl.id}
                className="flex flex-col justify-between overflow-hidden rounded-lg border border-[#262B34] bg-[#181C22]"
              >
                {/* Live visual preview card */}
                <div className="relative flex h-24 items-center justify-center overflow-hidden bg-[#0A0C10] px-4">
                  <div
                    className={`max-w-full overflow-hidden px-3 py-2 ${
                      tpl.defaults.styleVariant === 'pill'
                        ? 'rounded-full'
                        : tpl.defaults.styleVariant === 'ticker'
                          ? 'w-full rounded-none'
                          : 'rounded-md'
                    }`}
                    style={{
                      backgroundColor:
                        tpl.defaults.bgOpacity > 0
                          ? tpl.defaults.bgColor
                          : 'transparent',
                      borderTop:
                        tpl.defaults.styleVariant === 'broadcast' ||
                        tpl.defaults.styleVariant === 'ticker' ||
                        tpl.defaults.styleVariant === 'glass'
                          ? `3px solid ${tpl.defaults.accentColor}`
                          : undefined,
                      border:
                        tpl.defaults.borderWidth > 0
                          ? `1px solid ${tpl.defaults.borderColor}`
                          : undefined,
                      textAlign: tpl.defaults.textAlign,
                    }}
                  >
                    <div
                      className="truncate text-sm font-bold leading-tight"
                      style={{
                        color: tpl.defaults.textColor,
                        fontFamily:
                          tpl.defaults.fontFamily === 'JetBrains Mono'
                            ? '"JetBrains Mono", monospace'
                            : tpl.defaults.fontFamily === 'Georgia'
                              ? 'Georgia, serif'
                              : '"Manrope", sans-serif',
                        letterSpacing: `${tpl.defaults.letterSpacing * 0.5}px`,
                      }}
                    >
                      {tpl.defaults.text}
                    </div>
                    {tpl.defaults.subText && (
                      <div className="truncate text-[11px] text-[#CBD5E1]/90 mt-0.5">
                        {tpl.defaults.subText}
                      </div>
                    )}
                  </div>
                </div>

                {/* Details + actions */}
                <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-white">
                        {tpl.name}
                      </h3>
                      <span className="text-[11px] text-[#94A3B8]">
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
                      className="min-h-[36px] rounded-md bg-[#3B82F6] px-3 text-xs font-medium text-white transition-colors hover:bg-[#2563EB] whitespace-nowrap"
                    >
                      Ajouter
                    </button>
                    <button
                      type="button"
                      onClick={() => handleUse(tpl, true)}
                      className="min-h-[36px] rounded-md border border-[#2C333F] bg-[#13161B] px-3 text-xs font-medium text-[#E2E8F0] transition-colors hover:bg-[#232830] whitespace-nowrap"
                    >
                      Personnaliser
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

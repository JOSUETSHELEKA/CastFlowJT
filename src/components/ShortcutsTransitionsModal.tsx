import React, { useEffect, useState } from 'react';
import {
  Keyboard,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  DEFAULT_SHORTCUTS,
  DEFAULT_TRANSITION_PRESETS,
} from '../data/presets';
import {
  Scene,
  ShortcutBinding,
  StudioSettings,
  TransitionEasing,
  TransitionPreset,
  TransitionType,
} from '../types/studio';

export const TRANSITION_LABELS: Array<{ id: TransitionType; label: string }> = [
  { id: 'cut', label: 'Coupure directe' },
  { id: 'fade', label: 'Fondu' },
  { id: 'fadeBlack', label: 'Fondu au noir' },
  { id: 'fadeWhite', label: 'Flash blanc' },
  { id: 'slide', label: 'Glisser gauche' },
  { id: 'slideRight', label: 'Glisser droite' },
  { id: 'slideUp', label: 'Glisser haut' },
  { id: 'slideDown', label: 'Glisser bas' },
  { id: 'wipe', label: 'Balayage gauche' },
  { id: 'wipeRight', label: 'Balayage droite' },
  { id: 'wipeUp', label: 'Balayage haut' },
  { id: 'circleWipe', label: 'Iris circulaire' },
  { id: 'diamondWipe', label: 'Losange' },
  { id: 'barnDoor', label: 'Portes de scène' },
  { id: 'zoom', label: 'Zoom avant' },
  { id: 'zoomOut', label: 'Zoom arrière' },
  { id: 'blurFade', label: 'Flou enchaîné' },
  { id: 'flip', label: 'Retournement 3D' },
];

const EASING_LABELS: Array<{ id: TransitionEasing; label: string }> = [
  { id: 'easeOut', label: 'Fluide' },
  { id: 'easeInOut', label: 'Douce' },
  { id: 'linear', label: 'Linéaire' },
  { id: 'bounce', label: 'Rebond' },
];

export function formatKeyCode(code?: string): string {
  if (!code) return 'Non assigné';
  if (code === 'Space') return 'Espace';
  if (code === 'Enter') return 'Entrée';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return `Pavé ${code.slice(6)}`;
  if (code === 'ArrowLeft') return '←';
  if (code === 'ArrowRight') return '→';
  if (code === 'ArrowUp') return '↑';
  if (code === 'ArrowDown') return '↓';
  return code;
}

interface ShortcutsTransitionsModalProps {
  settings: StudioSettings;
  scenes: Scene[];
  activeScene: Scene;
  initialTab?: 'shortcuts' | 'transitions';
  onUpdateSettings: (patch: Partial<StudioSettings>) => void;
  onTestTransition: (
    type: TransitionType,
    durationMs: number,
    easing: TransitionEasing
  ) => void;
  onClose: () => void;
}

export const ShortcutsTransitionsModal: React.FC<
  ShortcutsTransitionsModalProps
> = ({
  settings,
  scenes,
  activeScene,
  initialTab = 'shortcuts',
  onUpdateSettings,
  onTestTransition,
  onClose,
}) => {
  const [tab, setTab] = useState<'shortcuts' | 'transitions'>(initialTab);
  const [listeningTarget, setListeningTarget] = useState<{
    kind: 'global' | 'scene' | 'source' | 'preset';
    key: string;
  } | null>(null);

  const shortcuts: ShortcutBinding = {
    ...DEFAULT_SHORTCUTS,
    ...(settings.shortcuts || {}),
    sceneKeys: { ...(settings.shortcuts?.sceneKeys || {}) },
    sourceKeys: { ...(settings.shortcuts?.sourceKeys || {}) },
  };

  const presets: TransitionPreset[] =
    settings.transitionPresets && settings.transitionPresets.length > 0
      ? settings.transitionPresets
      : DEFAULT_TRANSITION_PRESETS;

  // New preset builder state
  const [newPresetName, setNewPresetName] = useState('');
  const [newPresetType, setNewPresetType] = useState<TransitionType>(
    settings.transitionType
  );
  const [newPresetDuration, setNewPresetDuration] = useState(
    settings.transitionDurationMs
  );
  const [newPresetEasing, setNewPresetEasing] = useState<TransitionEasing>(
    settings.transitionEasing || 'easeOut'
  );

  // Capture pressed key globally when recording a hotkey
  useEffect(() => {
    if (!listeningTarget) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        setListeningTarget(null);
        return;
      }
      const code = e.code;
      if (listeningTarget.kind === 'global') {
        onUpdateSettings({
          shortcuts: {
            ...shortcuts,
            [listeningTarget.key]: code,
          },
        });
      } else if (listeningTarget.kind === 'scene') {
        onUpdateSettings({
          shortcuts: {
            ...shortcuts,
            sceneKeys: { ...shortcuts.sceneKeys, [listeningTarget.key]: code },
          },
        });
      } else if (listeningTarget.kind === 'source') {
        onUpdateSettings({
          shortcuts: {
            ...shortcuts,
            sourceKeys: { ...shortcuts.sourceKeys, [listeningTarget.key]: code },
          },
        });
      } else if (listeningTarget.kind === 'preset') {
        onUpdateSettings({
          transitionPresets: presets.map((p) =>
            p.id === listeningTarget.key ? { ...p, hotkey: code } : p
          ),
        });
      }
      setListeningTarget(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [listeningTarget, onUpdateSettings, presets, shortcuts]);

  const handleClearKey = (
    kind: 'global' | 'scene' | 'source' | 'preset',
    key: string
  ) => {
    if (kind === 'global') {
      onUpdateSettings({ shortcuts: { ...shortcuts, [key]: '' } });
    } else if (kind === 'scene') {
      const next = { ...shortcuts.sceneKeys };
      delete next[key];
      onUpdateSettings({ shortcuts: { ...shortcuts, sceneKeys: next } });
    } else if (kind === 'source') {
      const next = { ...shortcuts.sourceKeys };
      delete next[key];
      onUpdateSettings({ shortcuts: { ...shortcuts, sourceKeys: next } });
    } else if (kind === 'preset') {
      onUpdateSettings({
        transitionPresets: presets.map((p) =>
          p.id === key ? { ...p, hotkey: undefined } : p
        ),
      });
    }
  };

  const handleAddPreset = () => {
    const label =
      newPresetName.trim() ||
      TRANSITION_LABELS.find((t) => t.id === newPresetType)?.label ||
      'Effet perso';
    const created: TransitionPreset = {
      id: `preset-${Date.now()}`,
      name: label,
      type: newPresetType,
      durationMs: newPresetDuration,
      easing: newPresetEasing,
    };
    onUpdateSettings({ transitionPresets: [...presets, created] });
    setNewPresetName('');
  };

  const handleApplyPreset = (preset: TransitionPreset) => {
    onUpdateSettings({
      transitionType: preset.type,
      transitionDurationMs: preset.durationMs,
      transitionEasing: preset.easing,
    });
  };

  const handleDeletePreset = (id: string) => {
    onUpdateSettings({
      transitionPresets: presets.filter((p) => p.id !== id),
    });
  };

  const renderBindButton = (
    kind: 'global' | 'scene' | 'source' | 'preset',
    key: string,
    currentCode?: string
  ) => {
    const isListening =
      listeningTarget?.kind === kind && listeningTarget.key === key;
    return (
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={() =>
            setListeningTarget(isListening ? null : { kind, key })
          }
          className={`min-w-[96px] rounded-md border px-2.5 py-1.5 font-mono text-[11px] font-semibold transition-colors ${
            isListening
              ? 'border-[#F59E0B] bg-amber-500/20 text-amber-200 animate-pulse'
              : currentCode
                ? 'border-[#3B82F6]/60 bg-[#1E3A8A]/25 text-[#93C5FD] hover:border-[#60A5FA]'
                : 'border-[#2C333F] bg-[#0D0F12] text-[#64748B] hover:border-[#475569] hover:text-[#CBD5E1]'
          }`}
        >
          {isListening ? 'Appuyez…' : formatKeyCode(currentCode)}
        </button>
        {currentCode && (
          <button
            type="button"
            onClick={() => handleClearKey(kind, key)}
            className="flex h-7 w-7 items-center justify-center rounded text-[#64748B] hover:bg-[#232830] hover:text-[#F87171]"
            title="Effacer la touche"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    );
  };

  const globalActions: Array<{
    field: keyof Omit<ShortcutBinding, 'sceneKeys' | 'sourceKeys'>;
    label: string;
    desc: string;
  }> = [
    {
      field: 'transitionKey',
      label: 'Lancer la transition',
      desc: 'Fait passer l’aperçu vers le direct avec l’effet actif',
    },
    {
      field: 'cutKey',
      label: 'Coupure directe (Cut)',
      desc: 'Bascule immédiatement sans animation',
    },
    {
      field: 'recordKey',
      label: 'Enregistrement',
      desc: 'Démarrer ou arrêter la capture locale',
    },
    {
      field: 'micKey',
      label: 'Couper / activer le micro',
      desc: 'Bascule rapide du microphone studio',
    },
    {
      field: 'camKey',
      label: 'Caméra principale',
      desc: 'Activer ou arrêter la caméra locale',
    },
    {
      field: 'fitKey',
      label: 'Adapter la scène',
      desc: 'Ajuste les sources au format choisi',
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-2xl border border-[#262B34] bg-[#13161B] text-[#F1F5F9] sm:rounded-xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-[#232830] px-5 py-4">
          <div className="flex items-center gap-2.5">
            {tab === 'shortcuts' ? (
              <Keyboard className="h-4 w-4 text-[#60A5FA]" />
            ) : (
              <Sparkles className="h-4 w-4 text-[#A78BFA]" />
            )}
            <div>
              <h2 className="font-[Manrope] text-base font-semibold text-white">
                Raccourcis clavier & Transitions programmables
              </h2>
              <p className="text-[11px] text-[#94A3B8]">
                Assignez des touches pour vos scènes, sources et effets de passage au direct.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-md text-[#94A3B8] hover:bg-[#232830] hover:text-white"
            aria-label="Fermer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center justify-between gap-2 border-b border-[#232830] bg-[#0F1216] px-5 py-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTab('shortcuts')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                tab === 'shortcuts'
                  ? 'bg-[#2563EB] text-white'
                  : 'text-[#94A3B8] hover:bg-[#1E242E] hover:text-white'
              }`}
            >
              <Keyboard className="h-3.5 w-3.5" />
              <span>Raccourcis clavier</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('transitions')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                tab === 'transitions'
                  ? 'bg-[#7C3AED] text-white'
                  : 'text-[#94A3B8] hover:bg-[#1E242E] hover:text-white'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Transitions programmables ({presets.length})</span>
            </button>
          </div>
          {tab === 'shortcuts' && (
            <button
              type="button"
              onClick={() => onUpdateSettings({ shortcuts: DEFAULT_SHORTCUTS })}
              className="flex items-center gap-1 rounded-md border border-[#2C333F] px-2.5 py-1 text-[11px] text-[#94A3B8] hover:text-white"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Réinitialiser</span>
            </button>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {tab === 'shortcuts' ? (
            <>
              {listeningTarget && (
                <div className="rounded-lg border border-amber-500/50 bg-amber-500/15 px-3.5 py-2 text-xs text-amber-200">
                  Appuyez sur la touche clavier souhaitée (Échap pour annuler).
                </div>
              )}

              {/* Global actions */}
              <section className="space-y-2">
                <h3 className="text-xs font-semibold text-[#CBD5E1]">
                  Actions principales
                </h3>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {globalActions.map((act) => (
                    <div
                      key={act.field}
                      className="flex items-center justify-between gap-3 rounded-lg border border-[#232830] bg-[#181C22] px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white">
                          {act.label}
                        </div>
                        <div className="truncate text-[10px] text-[#94A3B8]">
                          {act.desc}
                        </div>
                      </div>
                      {renderBindButton(
                        'global',
                        act.field,
                        shortcuts[act.field]
                      )}
                    </div>
                  ))}
                </div>
              </section>

              {/* Scenes hotkeys */}
              <section className="space-y-2">
                <h3 className="text-xs font-semibold text-[#CBD5E1]">
                  Sélection directe des scènes
                </h3>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {scenes.map((sc, idx) => (
                    <div
                      key={sc.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-[#232830] bg-[#181C22] px-3 py-2"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-white">
                          {sc.name}
                        </div>
                        <div className="text-[10px] text-[#64748B]">
                          Défaut : touche {idx < 9 ? idx + 1 : '—'}
                        </div>
                      </div>
                      {renderBindButton(
                        'scene',
                        sc.id,
                        shortcuts.sceneKeys[sc.id]
                      )}
                    </div>
                  ))}
                </div>
              </section>

              {/* Active scene sources hotkeys */}
              <section className="space-y-2">
                <h3 className="text-xs font-semibold text-[#CBD5E1]">
                  Afficher / masquer les sources · {activeScene.name}
                </h3>
                {activeScene.sources.length === 0 ? (
                  <p className="text-xs text-[#64748B]">
                    Ajoutez des sources dans la scène active pour leur associer une touche.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {activeScene.sources.map((src) => (
                      <div
                        key={src.id}
                        className="flex items-center justify-between gap-3 rounded-lg border border-[#232830] bg-[#181C22] px-3 py-2"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-white">
                            {src.name}
                          </div>
                          <div className="text-[10px] text-[#64748B]">
                            Type : {src.type}
                          </div>
                        </div>
                        {renderBindButton(
                          'source',
                          src.id,
                          shortcuts.sourceKeys[src.id]
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          ) : (
            <>
              {/* Active transition configuration */}
              <section className="rounded-xl border border-[#232830] bg-[#181C22] p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-xs font-semibold text-white">
                      Effet de transition actif
                    </h3>
                    <p className="text-[10px] text-[#94A3B8]">
                      Choisissez le style, la durée et la courbe d’accélération utilisés par défaut.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onTestTransition(
                        settings.transitionType,
                        settings.transitionDurationMs,
                        settings.transitionEasing || 'easeOut'
                      )
                    }
                    className="flex items-center gap-1.5 rounded-lg bg-[#7C3AED] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#6D28D9]"
                  >
                    <Play className="h-3.5 w-3.5" />
                    <span>Tester maintenant</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 md:grid-cols-6">
                  {TRANSITION_LABELS.map((tr) => {
                    const active = settings.transitionType === tr.id;
                    return (
                      <button
                        key={tr.id}
                        type="button"
                        onClick={() =>
                          onUpdateSettings({ transitionType: tr.id })
                        }
                        className={`rounded-lg border px-2 py-2 text-[11px] font-medium transition-colors ${
                          active
                            ? 'border-[#A78BFA] bg-[#7C3AED]/25 text-white'
                            : 'border-[#2C333F] bg-[#0D0F12] text-[#CBD5E1] hover:border-[#475569]'
                        }`}
                      >
                        {tr.label}
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#CBD5E1]">Durée</span>
                      <span className="font-mono font-semibold text-[#A78BFA]">
                        {settings.transitionDurationMs} ms
                      </span>
                    </div>
                    <input
                      type="range"
                      min={100}
                      max={3000}
                      step={50}
                      value={settings.transitionDurationMs}
                      onChange={(e) =>
                        onUpdateSettings({
                          transitionDurationMs: Number(e.target.value),
                        })
                      }
                      className="studio-slider studio-slider-accent w-full"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <span className="block text-xs text-[#CBD5E1]">
                      Courbe d’animation
                    </span>
                    <div className="grid grid-cols-4 gap-1.5">
                      {EASING_LABELS.map((ea) => {
                        const selected =
                          (settings.transitionEasing || 'easeOut') === ea.id;
                        return (
                          <button
                            key={ea.id}
                            type="button"
                            onClick={() =>
                              onUpdateSettings({ transitionEasing: ea.id })
                            }
                            className={`rounded-md border px-2 py-1.5 text-[11px] font-medium ${
                              selected
                                ? 'border-[#A78BFA] bg-[#7C3AED]/25 text-white'
                                : 'border-[#2C333F] bg-[#0D0F12] text-[#94A3B8]'
                            }`}
                          >
                            {ea.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </section>

              {/* Programmable Presets with Hotkeys */}
              <section className="space-y-3">
                <h3 className="text-xs font-semibold text-[#CBD5E1]">
                  Transitions programmables (avec touche dédiée)
                </h3>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {presets.map((preset) => {
                    const effectName =
                      TRANSITION_LABELS.find((t) => t.id === preset.type)
                        ?.label || preset.type;
                    const eaName =
                      EASING_LABELS.find((e) => e.id === preset.easing)
                        ?.label || preset.easing;
                    return (
                      <div
                        key={preset.id}
                        className="flex flex-col gap-2 rounded-lg border border-[#232830] bg-[#181C22] p-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold text-white">
                              {preset.name}
                            </div>
                            <div className="text-[10px] text-[#94A3B8]">
                              {effectName} · {preset.durationMs} ms · {eaName}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeletePreset(preset.id)}
                            className="flex h-7 w-7 items-center justify-center rounded text-[#64748B] hover:bg-[#232830] hover:text-[#F87171]"
                            title="Supprimer ce préréglage"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleApplyPreset(preset)}
                              className="rounded-md border border-[#2C333F] bg-[#0D0F12] px-2.5 py-1 text-[11px] font-medium text-[#CBD5E1] hover:border-[#A78BFA] hover:text-white"
                            >
                              Activer
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onTestTransition(
                                  preset.type,
                                  preset.durationMs,
                                  preset.easing
                                )
                              }
                              className="flex items-center gap-1 rounded-md bg-[#7C3AED]/25 px-2.5 py-1 text-[11px] font-semibold text-[#C4B5FD] hover:bg-[#7C3AED] hover:text-white"
                            >
                              <Play className="h-3 w-3" />
                              <span>Lancer</span>
                            </button>
                          </div>
                          {renderBindButton('preset', preset.id, preset.hotkey)}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Add custom preset form */}
                <div className="rounded-xl border border-dashed border-[#3A4352] bg-[#161A20] p-3.5 space-y-3">
                  <div className="text-xs font-semibold text-white">
                    Créer une nouvelle transition programmable
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                    <input
                      type="text"
                      value={newPresetName}
                      onChange={(e) => setNewPresetName(e.target.value)}
                      placeholder="Nom (ex. Flash prédication)"
                      className="rounded-lg border border-[#2C333F] bg-[#0D0F12] px-3 py-2 text-xs text-white outline-none focus:border-[#A78BFA] sm:col-span-2"
                    />
                    <select
                      value={newPresetType}
                      onChange={(e) =>
                        setNewPresetType(e.target.value as TransitionType)
                      }
                      className="rounded-lg border border-[#2C333F] bg-[#0D0F12] px-2.5 py-2 text-xs text-white outline-none"
                    >
                      {TRANSITION_LABELS.map((tr) => (
                        <option key={tr.id} value={tr.id}>
                          {tr.label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={newPresetEasing}
                      onChange={(e) =>
                        setNewPresetEasing(e.target.value as TransitionEasing)
                      }
                      className="rounded-lg border border-[#2C333F] bg-[#0D0F12] px-2.5 py-2 text-xs text-white outline-none"
                    >
                      {EASING_LABELS.map((ea) => (
                        <option key={ea.id} value={ea.id}>
                          {ea.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-[#94A3B8]">Durée :</span>
                      <input
                        type="range"
                        min={100}
                        max={3000}
                        step={50}
                        value={newPresetDuration}
                        onChange={(e) =>
                          setNewPresetDuration(Number(e.target.value))
                        }
                        className="studio-slider studio-slider-accent w-32"
                      />
                      <span className="font-mono text-[#A78BFA]">
                        {newPresetDuration} ms
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddPreset}
                      className="flex items-center gap-1.5 rounded-lg bg-[#7C3AED] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#6D28D9]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Ajouter la transition</span>
                    </button>
                  </div>
                </div>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

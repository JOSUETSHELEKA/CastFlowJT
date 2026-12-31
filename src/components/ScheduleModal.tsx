import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  Clock,
  Eye,
  Plus,
  Radio,
  Trash2,
  X,
  Check,
  Power,
  Download,
} from 'lucide-react';
import { SCRIPTURE_LAYOUTS } from '../data/scriptureLayouts';
import {
  Scene,
  ScheduledBroadcastItem,
  ScheduledDailyVerse,
  ScriptureLayoutMode,
} from '../types/studio';

interface ScheduleModalProps {
  scenes: Scene[];
  scheduleItems: ScheduledBroadcastItem[];
  onSaveSchedule: (items: ScheduledBroadcastItem[]) => void;
  dailyVerses: ScheduledDailyVerse[];
  onSaveDailyVerses: (items: ScheduledDailyVerse[]) => void;
  automationEnabled: boolean;
  onToggleAutomation: () => void;
  onStageDailyVerse: (verse: ScheduledDailyVerse, goLive?: boolean) => void;
  onTriggerScene: (sceneId: string) => void;
  initialTab?: 'program' | 'verses';
  onClose: () => void;
}

const DAYS = [
  { id: 1, label: 'Lundi', short: 'Lun' },
  { id: 2, label: 'Mardi', short: 'Mar' },
  { id: 3, label: 'Mercredi', short: 'Mer' },
  { id: 4, label: 'Jeudi', short: 'Jeu' },
  { id: 5, label: 'Vendredi', short: 'Ven' },
  { id: 6, label: 'Samedi', short: 'Sam' },
  { id: 0, label: 'Dimanche', short: 'Dim' },
];

const CATEGORY_META: Record<
  ScheduledBroadcastItem['category'],
  { label: string; color: string }
> = {
  live: { label: 'Culte / Direct', color: '#E53935' },
  replay: { label: 'Rediffusion', color: '#3B82F6' },
  radio: { label: 'Radio 24h/24', color: '#EC4899' },
  worship: { label: 'Louange', color: '#8B5CF6' },
  teaching: { label: 'Enseignement', color: '#10B981' },
  verse: { label: 'Verset du jour', color: '#F59E0B' },
  interlude: { label: 'Interlude / Jingle', color: '#64748B' },
};

export const ScheduleModal: React.FC<ScheduleModalProps> = ({
  scenes,
  scheduleItems,
  onSaveSchedule,
  dailyVerses,
  onSaveDailyVerses,
  automationEnabled,
  onToggleAutomation,
  onStageDailyVerse,
  onTriggerScene,
  initialTab = 'program',
  onClose,
}) => {
  const [tab, setTab] = useState<'program' | 'verses'>(initialTab);
  const todayDow = new Date().getDay();
  const [selectedDay, setSelectedDay] = useState<number>(todayDow);

  // New program form
  const [title, setTitle] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('11:00');
  const [category, setCategory] =
    useState<ScheduledBroadcastItem['category']>('live');
  const [sceneId, setSceneId] = useState<string>(scenes[0]?.id || '');
  const [repeatWeekly, setRepeatWeekly] = useState(true);
  const [specificDate, setSpecificDate] = useState('');

  // New daily verse form
  const [vDate, setVDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [vTime, setVTime] = useState('08:00');
  const [vRef, setVRef] = useState('Jean 3:16');
  const [vVersion, setVVersion] = useState('Louis Segond (1910)');
  const [vText, setVText] = useState(
    'Car Dieu a tant aimé le monde qu’il a donné son Fils unique, afin que quiconque croit en lui ne périsse point, mais qu’il ait la vie éternelle.'
  );
  const [vLayout, setVLayout] = useState<ScriptureLayoutMode>('goldClassic');
  const [vAuto, setVAuto] = useState(true);

  const dayItems = useMemo(
    () =>
      scheduleItems
        .filter((item) => item.dayOfWeek === selectedDay)
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [scheduleItems, selectedDay]
  );

  const sortedVerses = useMemo(
    () =>
      [...dailyVerses].sort((a, b) =>
        `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)
      ),
    [dailyVerses]
  );

  const handleAddProgram = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = title.trim();
    if (!clean) return;
    const item: ScheduledBroadcastItem = {
      id: `sch-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      dayOfWeek: selectedDay,
      startTime,
      endTime,
      title: clean,
      category,
      sceneId: sceneId || undefined,
      enabled: true,
      repeatWeekly,
      specificDate: specificDate || undefined,
    };
    onSaveSchedule([...scheduleItems, item]);
    setTitle('');
  };

  const handleAddVerse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vRef.trim() || !vText.trim()) return;
    const entry: ScheduledDailyVerse = {
      id: `dv-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      date: vDate,
      time: vTime,
      reference: vRef.trim(),
      version: vVersion.trim() || 'Louis Segond (1910)',
      text: vText.trim(),
      layout: vLayout,
      autoDisplay: vAuto,
    };
    onSaveDailyVerses([...dailyVerses, entry]);
    setVRef('');
    setVText('');
  };

  const handleExport = () => {
    const blob = new Blob(
      [JSON.stringify({ scheduleItems, dailyVerses }, null, 2)],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'JT-STUDIO-2026-Programmation-7Jours.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-[#2C333F] bg-[#11151B] shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#232830] bg-[#141921] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#3B82F6]/20 text-[#60A5FA]">
              <Calendar className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-white">
                Programmation Antenne 24h/24 (7+ jours) &amp; Versets du Jour
              </h2>
              <p className="text-xs text-[#94A3B8]">
                Planifiez vos émissions, rediffusions, radio non-stop et versets quotidiens
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleAutomation}
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                automationEnabled
                  ? 'border-[#22C55E] bg-[#22C55E]/20 text-[#86EFAC]'
                  : 'border-[#2C333F] bg-[#1A1E24] text-[#94A3B8] hover:text-white'
              }`}
            >
              <Power className="h-3.5 w-3.5" />
              <span>{automationEnabled ? 'Auto 24/7 ACTIF' : 'Auto 24/7 Pause'}</span>
            </button>
            <button
              type="button"
              onClick={handleExport}
              className="hidden sm:flex items-center gap-1.5 rounded-lg border border-[#2C333F] bg-[#1A1E24] px-2.5 py-1.5 text-xs text-[#CBD5E1] hover:text-white"
              title="Exporter la grille JSON"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#2C333F] bg-[#1A1E24] text-[#94A3B8] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 border-b border-[#232830] bg-[#0F1318] px-5 pt-2">
          <button
            type="button"
            onClick={() => setTab('program')}
            className={`flex items-center gap-1.5 rounded-t-lg border-b-2 px-4 py-2 text-xs font-semibold ${
              tab === 'program'
                ? 'border-[#3B82F6] bg-[#161B23] text-white'
                : 'border-transparent text-[#94A3B8] hover:text-white'
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            <span>Grille Antenne 24h/24 ({scheduleItems.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('verses')}
            className={`flex items-center gap-1.5 rounded-t-lg border-b-2 px-4 py-2 text-xs font-semibold ${
              tab === 'verses'
                ? 'border-amber-400 bg-[#161B23] text-amber-200'
                : 'border-transparent text-[#94A3B8] hover:text-white'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>Versets du Jour ({dailyVerses.length})</span>
          </button>
        </div>

        {tab === 'program' ? (
          <div className="flex flex-1 flex-col overflow-hidden">
            {/* 7-day selector */}
            <div className="flex gap-1.5 overflow-x-auto border-b border-[#232830] bg-[#12161D] px-4 py-2.5">
              {DAYS.map((d) => {
                const count = scheduleItems.filter((i) => i.dayOfWeek === d.id).length;
                const isToday = d.id === todayDow;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setSelectedDay(d.id)}
                    className={`flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      selectedDay === d.id
                        ? 'border-[#3B82F6] bg-[#3B82F6]/20 text-white'
                        : 'border-[#262B34] bg-[#171C24] text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    <span>{d.label}</span>
                    {isToday && (
                      <span className="h-1.5 w-1.5 rounded-full bg-[#22C55E]" />
                    )}
                    <span className="rounded bg-black/35 px-1.5 py-0.5 font-mono text-[10px]">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 lg:grid-cols-3">
              {/* Program list */}
              <div className="space-y-2 lg:col-span-2">
                {dayItems.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#2C333F] bg-[#14181F] p-10 text-center text-xs text-[#94A3B8]">
                    <Clock className="mb-2 h-8 w-8 text-[#475569]" />
                    <p>Aucun programme planifié ce jour.</p>
                    <p className="mt-1 text-[11px] text-[#64748B]">
                      Ajoutez des créneaux de 00:00 à 23:59 pour couvrir votre antenne 24h/24.
                    </p>
                  </div>
                ) : (
                  dayItems.map((item) => {
                    const meta = CATEGORY_META[item.category];
                    const sc = scenes.find((s) => s.id === item.sceneId);
                    return (
                      <div
                        key={item.id}
                        className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 ${
                          item.enabled
                            ? 'border-[#262B34] bg-[#161B23]'
                            : 'border-[#1E232B] bg-[#101318] opacity-60'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="rounded-md bg-[#0D1015] px-2.5 py-1.5 font-mono text-xs font-bold text-[#60A5FA]">
                            {item.startTime} – {item.endTime}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span
                                className="inline-block h-2 w-2 rounded-full"
                                style={{ backgroundColor: meta.color }}
                              />
                              <span className="truncate text-sm font-semibold text-white">
                                {item.title}
                              </span>
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[#94A3B8]">
                              <span>{meta.label}</span>
                              {sc && <span>· Scène : {sc.name}</span>}
                              {item.specificDate && <span>· {item.specificDate}</span>}
                              {item.repeatWeekly && <span>· Chaque semaine</span>}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {item.sceneId && (
                            <button
                              type="button"
                              onClick={() => onTriggerScene(item.sceneId!)}
                              className="flex items-center gap-1 rounded border border-[#2C333F] bg-[#1D232E] px-2 py-1 text-[10px] font-medium text-[#E2E8F0] hover:border-[#3B82F6]"
                            >
                              <Eye className="h-3 w-3" /> Aperçu
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              onSaveSchedule(
                                scheduleItems.map((x) =>
                                  x.id === item.id ? { ...x, enabled: !x.enabled } : x
                                )
                              )
                            }
                            className={`rounded border px-2 py-1 text-[10px] font-semibold ${
                              item.enabled
                                ? 'border-[#22C55E]/50 bg-[#22C55E]/15 text-[#86EFAC]'
                                : 'border-[#2C333F] bg-[#1A1E24] text-[#94A3B8]'
                            }`}
                          >
                            {item.enabled ? 'Actif' : 'Pause'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onSaveSchedule(
                                scheduleItems.filter((x) => x.id !== item.id)
                              )
                            }
                            className="flex h-7 w-7 items-center justify-center rounded border border-[#2C333F] bg-[#1A1E24] text-[#94A3B8] hover:text-[#FCA5A5]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Add Program Form */}
              <form
                onSubmit={handleAddProgram}
                className="h-fit space-y-3 rounded-xl border border-[#262B34] bg-[#161B23] p-4"
              >
                <div className="text-xs font-bold uppercase tracking-wide text-[#94A3B8]">
                  Nouveau créneau ({DAYS.find((d) => d.id === selectedDay)?.label})
                </div>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex: Louange du matin, Culte en direct..."
                  className="w-full rounded-lg border border-[#2C333F] bg-[#0D1015] px-3 py-2 text-xs text-white outline-none focus:border-[#3B82F6]"
                />
                <div className="grid grid-cols-2 gap-2">
                  <label className="text-[11px] text-[#94A3B8]">
                    Début
                    <input
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#2C333F] bg-[#0D1015] px-2 py-1.5 text-xs text-white"
                    />
                  </label>
                  <label className="text-[11px] text-[#94A3B8]">
                    Fin
                    <input
                      type="time"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#2C333F] bg-[#0D1015] px-2 py-1.5 text-xs text-white"
                    />
                  </label>
                </div>
                <label className="block text-[11px] text-[#94A3B8]">
                  Type de programme
                  <select
                    value={category}
                    onChange={(e) =>
                      setCategory(e.target.value as ScheduledBroadcastItem['category'])
                    }
                    className="mt-1 w-full rounded-lg border border-[#2C333F] bg-[#0D1015] px-2.5 py-2 text-xs text-white"
                  >
                    {Object.entries(CATEGORY_META).map(([k, m]) => (
                      <option key={k} value={k}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-[11px] text-[#94A3B8]">
                  Scène à activer automatiquement
                  <select
                    value={sceneId}
                    onChange={(e) => setSceneId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#2C333F] bg-[#0D1015] px-2.5 py-2 text-xs text-white"
                  >
                    <option value="">— Aucune scène auto —</option>
                    {scenes.map((sc) => (
                      <option key={sc.id} value={sc.id}>
                        {sc.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-[11px] text-[#94A3B8]">
                  Date précise (optionnel)
                  <input
                    type="date"
                    value={specificDate}
                    onChange={(e) => setSpecificDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#2C333F] bg-[#0D1015] px-2 py-1.5 text-xs text-white"
                  />
                </label>
                <label className="flex items-center gap-2 text-xs text-[#CBD5E1]">
                  <input
                    type="checkbox"
                    checked={repeatWeekly}
                    onChange={(e) => setRepeatWeekly(e.target.checked)}
                    className="rounded"
                  />
                  Répéter chaque semaine (24h/24)
                </label>
                <button
                  type="submit"
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#3B82F6] py-2 text-xs font-semibold text-white hover:bg-[#2563EB]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Ajouter à la programmation</span>
                </button>
              </form>
            </div>
          </div>
        ) : (
          <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 lg:grid-cols-3">
            {/* Daily Verses List */}
            <div className="space-y-2 lg:col-span-2">
              {sortedVerses.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#2C333F] bg-[#14181F] p-10 text-center text-xs text-[#94A3B8]">
                  <BookOpen className="mb-2 h-8 w-8 text-amber-400/60" />
                  <p>Aucun verset du jour programmé.</p>
                </div>
              ) : (
                sortedVerses.map((v) => (
                  <div
                    key={v.id}
                    className="rounded-lg border border-[#262B34] bg-[#161B23] p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-amber-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                          {v.date} · {v.time}
                        </span>
                        <span className="text-sm font-bold text-white">
                          {v.reference}
                        </span>
                        <span className="text-[11px] text-[#94A3B8]">
                          ({v.version})
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onStageDailyVerse(v, false)}
                          className="flex items-center gap-1 rounded border border-[#2C333F] bg-[#1D232E] px-2 py-1 text-[10px] font-semibold text-[#E2E8F0] hover:border-[#3B82F6]"
                        >
                          <Eye className="h-3 w-3" /> Aperçu
                        </button>
                        <button
                          type="button"
                          onClick={() => onStageDailyVerse(v, true)}
                          className="flex items-center gap-1 rounded border border-[#22C55E]/50 bg-[#16A34A]/20 px-2 py-1 text-[10px] font-semibold text-[#86EFAC] hover:bg-[#16A34A]/35"
                        >
                          <Radio className="h-3 w-3" /> Direct
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onSaveDailyVerses(
                              dailyVerses.filter((x) => x.id !== v.id)
                            )
                          }
                          className="flex h-7 w-7 items-center justify-center rounded border border-[#2C333F] bg-[#1A1E24] text-[#94A3B8] hover:text-[#FCA5A5]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-[#CBD5E1]">
                      « {v.text} »
                    </p>
                    <div className="mt-2 flex items-center gap-3 text-[10px] text-[#94A3B8]">
                      <span>
                        Modèle : {SCRIPTURE_LAYOUTS.find((l) => l.id === v.layout)?.label || v.layout}
                      </span>
                      {v.autoDisplay && (
                        <span className="inline-flex items-center gap-1 text-[#4ADE80]">
                          <Check className="h-3 w-3" /> Diffusion auto à l’heure
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Add Daily Verse Form */}
            <form
              onSubmit={handleAddVerse}
              className="h-fit space-y-3 rounded-xl border border-[#262B34] bg-[#161B23] p-4"
            >
              <div className="text-xs font-bold uppercase tracking-wide text-amber-300">
                Programmer un verset du jour
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-[11px] text-[#94A3B8]">
                  Date
                  <input
                    type="date"
                    value={vDate}
                    onChange={(e) => setVDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#2C333F] bg-[#0D1015] px-2 py-1.5 text-xs text-white"
                  />
                </label>
                <label className="text-[11px] text-[#94A3B8]">
                  Heure
                  <input
                    type="time"
                    value={vTime}
                    onChange={(e) => setVTime(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#2C333F] bg-[#0D1015] px-2 py-1.5 text-xs text-white"
                  />
                </label>
              </div>
              <input
                type="text"
                required
                value={vRef}
                onChange={(e) => setVRef(e.target.value)}
                placeholder="Référence (ex: Psaume 23:1)"
                className="w-full rounded-lg border border-[#2C333F] bg-[#0D1015] px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
              />
              <input
                type="text"
                value={vVersion}
                onChange={(e) => setVVersion(e.target.value)}
                placeholder="Version biblique"
                className="w-full rounded-lg border border-[#2C333F] bg-[#0D1015] px-3 py-2 text-xs text-white outline-none"
              />
              <textarea
                required
                rows={4}
                value={vText}
                onChange={(e) => setVText(e.target.value)}
                placeholder="Texte complet du verset..."
                className="w-full rounded-lg border border-[#2C333F] bg-[#0D1015] px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
              />
              <label className="block text-[11px] text-[#94A3B8]">
                Modèle de projection
                <select
                  value={vLayout}
                  onChange={(e) =>
                    setVLayout(e.target.value as ScriptureLayoutMode)
                  }
                  className="mt-1 w-full rounded-lg border border-[#2C333F] bg-[#0D1015] px-2.5 py-2 text-xs text-white"
                >
                  {SCRIPTURE_LAYOUTS.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.label} — {l.shortDesc}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-2 text-xs text-[#CBD5E1]">
                <input
                  type="checkbox"
                  checked={vAuto}
                  onChange={(e) => setVAuto(e.target.checked)}
                />
                Projeter automatiquement à l’heure prévue
              </label>
              <button
                type="submit"
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-amber-500 py-2 text-xs font-bold text-black hover:bg-amber-400"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Programmer ce verset</span>
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  FileText,
  Highlighter,
  ImagePlus,
  Loader2,
  Mail,
  Mic,
  MicOff,
  Music,
  Pencil,
  Plus,
  Radio,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  BIBLE_BOOKS,
  ParsedBibleRef,
  getBibleBookByNr,
  parseBibleReference,
} from '../data/bibleBooks';
import { SCRIPTURE_LAYOUTS } from '../data/scriptureLayouts';
import {
  OfflineVersionMeta,
  deleteOfflineVersion,
  downloadBibleVersionOffline,
  getAllOfflineVersionMeta,
  getOfflineChapter,
  saveOfflineChapter,
} from '../data/bibleOfflineStore';
import {
  BibleVersionDefinition,
  DEFAULT_BIBLE_VERSIONS,
  loadCustomBibleVersions,
  parseBulkHymnsFile,
  parseLocalBibleJson,
  saveCustomBibleVersions,
} from '../data/bibleVersions';
import { DEFAULT_HYMN_COLLECTIONS, Hymn, HymnCollection, HymnSlide } from '../data/hymns';
import {
  loadCustomCollections,
  saveCustomCollections,
} from '../data/hymnsOfflineStore';
import {
  SCRIPTURE_BACKGROUNDS,
  SCRIPTURE_BACKGROUND_CATEGORIES,
  ScriptureBackgroundCategory,
  getScriptureBackgroundById,
} from '../data/scriptureBackgrounds';
import { MessageDocument } from '../data/messageLibrary';
import { MessageLibraryPanel } from './MessageLibraryPanel';
import {
  ScriptureLayoutMode,
  ScriptureOverlayState,
  TextFontFamily,
} from '../types/studio';

interface BibleVerse {
  verse: number;
  text: string;
}

interface BibleChapterData {
  translation: string;
  bookNr: number;
  bookName: string;
  chapter: number;
  verses: BibleVerse[];
}

interface BibleHymnsModalProps {
  hymns: Hymn[];
  onSaveHymns: (next: Hymn[]) => void;
  liveScripture: ScriptureOverlayState | null;
  previewScripture: ScriptureOverlayState | null;
  onSetPreview: (overlay: ScriptureOverlayState | null) => void;
  onGoLive: (overlay: ScriptureOverlayState) => void;
  onClearLive: () => void;
  voiceEnabled: boolean;
  voiceSupported: boolean;
  voiceListening: boolean;
  lastTranscript: string;
  onToggleVoice: () => void;
  pendingVoiceRef: ParsedBibleRef | null;
  onDismissPendingVoice: () => void;
  initialTab?: 'bible' | 'hymns' | 'brochures' | 'letters';
  onPlayAudioLive?: (title: string, audioUrl: string, artist: string) => void;
  onSendAudioToRadio?: (
    title: string,
    audioUrl: string,
    artist: string,
    audioBlob?: Blob | null
  ) => void;
  onClose: () => void;
}

const ACCENT_SWATCHES = ['#22C55E', '#3B82F6', '#F59E0B', '#E11D48', '#E2E8F0'];
const HIGHLIGHT_SWATCHES = ['#FACC15', '#38BDF8', '#4ADE80', '#FB7185', '#C084FC'];

function renderHighlightedPreview(
  text: string,
  highlightText: string,
  highlightColor: string
): React.ReactNode {
  const needle = highlightText.trim().replace(/\s+/g, ' ');
  if (!needle) return text;
  const lower = text.toLowerCase();
  const q = needle.toLowerCase();
  const parts: React.ReactNode[] = [];
  let from = 0;
  let key = 0;
  while (from < text.length) {
    const idx = lower.indexOf(q, from);
    if (idx === -1) {
      parts.push(text.slice(from));
      break;
    }
    if (idx > from) parts.push(text.slice(from, idx));
    parts.push(
      <mark
        key={key++}
        className="rounded px-1 py-0.5 text-[#090B0E] font-semibold"
        style={{ backgroundColor: highlightColor }}
      >
        {text.slice(idx, idx + needle.length)}
      </mark>
    );
    from = idx + needle.length;
  }
  return parts;
}

const chapterClientCache = new Map<string, BibleChapterData>();

function formatHymnSlidesText(slides: HymnSlide[]): string {
  return slides.map((s) => `[${s.label}]\n${s.lines}`).join('\n\n');
}

function parseHymnSlidesText(raw: string): HymnSlide[] {
  const blocks = raw
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);
  return blocks.map((block, idx) => {
    const lines = block.split('\n');
    const headerMatch = lines[0]?.match(/^\[(.+)\]$/);
    if (headerMatch) {
      return {
        label: headerMatch[1].trim() || `Slide ${idx + 1}`,
        lines: lines.slice(1).join('\n').trim(),
      };
    }
    return {
      label: `Couplet ${idx + 1}`,
      lines: block,
    };
  });
}

export const BibleHymnsModal: React.FC<BibleHymnsModalProps> = ({
  hymns,
  onSaveHymns,
  liveScripture,
  previewScripture,
  onSetPreview,
  onGoLive,
  onClearLive,
  voiceEnabled,
  voiceSupported,
  voiceListening,
  lastTranscript,
  onToggleVoice,
  pendingVoiceRef,
  onDismissPendingVoice,
  initialTab,
  onPlayAudioLive,
  onSendAudioToRadio,
  onClose,
}) => {
  const [tab, setTab] = useState<'bible' | 'hymns' | 'brochures' | 'letters'>(
    initialTab || 'bible'
  );
  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);

  // Projection style controls
  const [layout, setLayout] = useState<ScriptureLayoutMode>(
    liveScripture?.layout || previewScripture?.layout || 'lowerThird'
  );
  const [fontFamily, setFontFamily] = useState<TextFontFamily>(
    liveScripture?.fontFamily || previewScripture?.fontFamily || 'Manrope'
  );
  const [fontSize, setFontSize] = useState<number>(
    liveScripture?.fontSize || previewScripture?.fontSize || 42
  );
  const [bgOpacity, setBgOpacity] = useState<number>(
    liveScripture?.bgOpacity ?? previewScripture?.bgOpacity ?? 0.88
  );
  const [accentColor, setAccentColor] = useState<string>(
    liveScripture?.accentColor || previewScripture?.accentColor || '#22C55E'
  );
  const [highlightText, setHighlightText] = useState<string>(
    liveScripture?.highlightText || previewScripture?.highlightText || ''
  );
  const [highlightColor, setHighlightColor] = useState<string>(
    liveScripture?.highlightColor || previewScripture?.highlightColor || '#FACC15'
  );
  const [backgroundId, setBackgroundId] = useState<string>(() => {
    if (liveScripture?.backgroundId) return liveScripture.backgroundId;
    if (previewScripture?.backgroundId) return previewScripture.backgroundId;
    try {
      return localStorage.getItem('jtstudio-scripture-bg') || 'transparent';
    } catch {
      return 'transparent';
    }
  });
  const [backgroundCategory, setBackgroundCategory] =
    useState<ScriptureBackgroundCategory>('tous');
  const [backgroundImageUrl, setBackgroundImageUrl] = useState<string>(
    liveScripture?.backgroundImageUrl ||
      previewScripture?.backgroundImageUrl ||
      ''
  );
  const bgImageInputRef = useRef<HTMLInputElement | null>(null);
  const [stagedMessageOverlay, setStagedMessageOverlay] =
    useState<ScriptureOverlayState | null>(null);
  const [selectedMessageDoc, setSelectedMessageDoc] =
    useState<{ doc: MessageDocument; idx: number } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem('jtstudio-scripture-bg', backgroundId);
    } catch {
      // ignore storage quota errors
    }
  }, [backgroundId]);

  const activeBgPreset = useMemo(
    () => getScriptureBackgroundById(backgroundId),
    [backgroundId]
  );

  const filteredBackgrounds = useMemo(() => {
    if (backgroundCategory === 'tous') return SCRIPTURE_BACKGROUNDS;
    return SCRIPTURE_BACKGROUNDS.filter(
      (b) => b.category === backgroundCategory
    );
  }, [backgroundCategory]);

  const previewTextRef = useRef<HTMLParagraphElement | null>(null);

  // Bible versions state (8 built-in online versions + user-added API or local JSON versions)
  const [customVersions, setCustomVersions] = useState<BibleVersionDefinition[]>(
    () => loadCustomBibleVersions()
  );
  const allVersions = useMemo(
    () => [...DEFAULT_BIBLE_VERSIONS, ...customVersions],
    [customVersions]
  );
  const [selectedVersionId, setSelectedVersionId] = useState<string>('ls1910');
  const activeVersion =
    allVersions.find((v) => v.id === selectedVersionId) || allVersions[0];
  const [showAddVersion, setShowAddVersion] = useState(false);
  const [newVersionMode, setNewVersionMode] = useState<'api' | 'local'>('api');
  const [newVersionName, setNewVersionName] = useState('');
  const [newVersionShort, setNewVersionShort] = useState('');
  const [newVersionLang, setNewVersionLang] = useState('Français');
  const [newVersionSlug, setNewVersionSlug] = useState('');
  const [newVersionError, setNewVersionError] = useState<string | null>(null);
  const bibleFileInputRef = useRef<HTMLInputElement | null>(null);

  // Bible state
  const [bookNr, setBookNr] = useState<number>(43); // Jean
  const [chapter, setChapter] = useState<number>(3);
  const [verseStart, setVerseStart] = useState<number>(16);
  const [verseEnd, setVerseEnd] = useState<number>(16);
  const [quickRef, setQuickRef] = useState<string>('');
  const [quickRefError, setQuickRefError] = useState<string | null>(null);
  const [chapterData, setChapterData] = useState<BibleChapterData | null>(null);
  const [loadingBible, setLoadingBible] = useState(false);
  const [bibleError, setBibleError] = useState<string | null>(null);
  const [offlineMeta, setOfflineMeta] = useState<Record<string, OfflineVersionMeta>>({});
  const [downloadingSlug, setDownloadingSlug] = useState<string | null>(null);
  const [downloadingVersion, setDownloadingVersion] = useState(false);
  const [downloadPct, setDownloadPct] = useState(0);
  const [downloadLabel, setDownloadLabel] = useState('');
  const [usingOfflineData, setUsingOfflineData] = useState(false);
  const [showVersionsManager, setShowVersionsManager] = useState(false);
  const [versionNotice, setVersionNotice] = useState<string | null>(null);
  const verseListRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    void getAllOfflineVersionMeta().then(setOfflineMeta);
  }, []);

  // Hymns state & dynamic custom collections
  const [customCollections, setCustomCollections] = useState<string[]>([]);
  const [hymnSearch, setHymnSearch] = useState('');
  const [hymnCollection, setHymnCollection] = useState<HymnCollection>('Tous');
  const [hymnNotice, setHymnNotice] = useState<string | null>(null);
  const [showBulkImport, setShowBulkImport] = useState(false);
  const [importTargetCollection, setImportTargetCollection] = useState<string>('Chants de Victoire');
  const [newCollectionName, setNewCollectionName] = useState('');
  const [importReplaceMode, setImportReplaceMode] = useState(false);
  const [bulkPasteText, setBulkPasteText] = useState('');
  const [importingHymns, setImportingHymns] = useState(false);
  const hymnFileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedHymnId, setSelectedHymnId] = useState<string>(hymns[0]?.id || '');
  const [selectedSlideIdx, setSelectedSlideIdx] = useState<number>(0);

  useEffect(() => {
    void loadCustomCollections().then(setCustomCollections);
  }, []);

  const allCollections = useMemo(() => {
    const discovered = new Set<string>(DEFAULT_HYMN_COLLECTIONS);
    customCollections.forEach((c) => c.trim() && discovered.add(c.trim()));
    hymns.forEach((h) => h.collection?.trim() && discovered.add(h.collection.trim()));
    return Array.from(discovered);
  }, [customCollections, hymns]);

  const collectionCounts = useMemo(() => {
    const counts: Record<string, number> = { Tous: hymns.length };
    for (const h of hymns) {
      const col = h.collection || (h.custom ? 'Personnel' : 'Classiques');
      counts[col] = (counts[col] || 0) + 1;
    }
    return counts;
  }, [hymns]);

  // Manual box position, resize & 4-side crop for Bible/Hymn projection
  const initialRect = liveScripture?.customRect || previewScripture?.customRect;
  const initialCrop = liveScripture?.crop || previewScripture?.crop;
  const [useCustomRect, setUseCustomRect] = useState<boolean>(Boolean(initialRect));
  const [rectX, setRectX] = useState<number>(initialRect?.x ?? 0.06);
  const [rectY, setRectY] = useState<number>(initialRect?.y ?? 0.62);
  const [rectW, setRectW] = useState<number>(initialRect?.width ?? 0.88);
  const [rectH, setRectH] = useState<number>(initialRect?.height ?? 0.30);
  const [cropTop, setCropTop] = useState<number>(initialCrop?.top ?? 0);
  const [cropRight, setCropRight] = useState<number>(initialCrop?.right ?? 0);
  const [cropBottom, setCropBottom] = useState<number>(initialCrop?.bottom ?? 0);
  const [cropLeft, setCropLeft] = useState<number>(initialCrop?.left ?? 0);
  const [editingHymn, setEditingHymn] = useState<{
    id?: string;
    number: string;
    title: string;
    author: string;
    rawSlides: string;
  } | null>(null);

  const currentBook = getBibleBookByNr(bookNr);

  // Load chapter from local custom Bible OR IndexedDB offline cache OR backend proxy
  const fetchChapter = useCallback(
    async (
      targetBook: number,
      targetChapter: number,
      version: BibleVersionDefinition
    ) => {
      const slug = version.apiSlug || 'ls1910';
      const key = `${version.id}:${targetBook}:${targetChapter}`;

      if (version.source === 'local') {
        const localVerses = version.localChapters?.[`${targetBook}:${targetChapter}`];
        if (localVerses && localVerses.length > 0) {
          setChapterData({
            translation: version.name,
            bookNr: targetBook,
            bookName: getBibleBookByNr(targetBook).name,
            chapter: targetChapter,
            verses: localVerses,
          });
          setUsingOfflineData(true);
          setBibleError(null);
        } else {
          setChapterData(null);
          setUsingOfflineData(false);
          setBibleError(
            `Ce chapitre (${getBibleBookByNr(targetBook).name} ${targetChapter}) n’est pas présent dans la version importée « ${version.shortLabel} ».`
          );
        }
        setLoadingBible(false);
        return;
      }

      const cached = chapterClientCache.get(key);
      if (cached) {
        setChapterData(cached);
        setBibleError(null);
        setLoadingBible(false);
        return;
      }

      setLoadingBible(true);
      setBibleError(null);

      // Check IndexedDB offline store first so offline mode is instant & zero-error
      const offlineHit = await getOfflineChapter(slug, targetBook, targetChapter);
      if (offlineHit && offlineHit.verses.length > 0) {
        chapterClientCache.set(key, offlineHit);
        setChapterData(offlineHit);
        setUsingOfflineData(true);
        setLoadingBible(false);
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          return;
        }
      }

      // Offline-only starter pack (no remote getbible slug)
      if (version.offlineOnly) {
        if (!offlineHit) {
          setChapterData(null);
          setUsingOfflineData(false);
          setBibleError(
            `« ${version.shortLabel} » est un extrait local inclus (ex. Jean 3:16). Utilisez LSG 1910, Martin 1744 ou Darby FR pour télécharger la Bible complète hors ligne, ou importez votre fichier JSON.`
          );
        }
        setLoadingBible(false);
        return;
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        if (!offlineHit) {
          setChapterData(null);
          setUsingOfflineData(false);
          setBibleError(
            `Mode hors ligne : ce chapitre (${getBibleBookByNr(targetBook).name} ${targetChapter}) n’est pas encore téléchargé pour « ${version.shortLabel} ». Téléchargez la version complète dès le retour de la connexion.`
          );
        }
        setLoadingBible(false);
        return;
      }

      try {
        const res = await fetch(
          `/api/bible/${targetBook}/${targetChapter}?translation=${encodeURIComponent(slug)}`
        );
        if (!res.ok) {
          const err = (await res.json().catch(() => null)) as {
            error?: string;
          } | null;
          throw new Error(err?.error || 'Chapitre introuvable.');
        }
        const data = (await res.json()) as BibleChapterData;
        chapterClientCache.set(key, data);
        void saveOfflineChapter(slug, data);
        setChapterData(data);
        setUsingOfflineData(Boolean(offlineHit));
      } catch (e) {
        if (offlineHit && offlineHit.verses.length > 0) {
          setChapterData(offlineHit);
          setUsingOfflineData(true);
          setBibleError(null);
        } else {
          setBibleError(
            e instanceof Error
              ? e.message
              : 'Impossible de charger la Bible pour le moment (vérifiez votre connexion ou téléchargez la version hors ligne).'
          );
          setChapterData(null);
          setUsingOfflineData(false);
        }
      } finally {
        setLoadingBible(false);
      }
    },
    []
  );

  const handleDownloadVersionOffline = async (targetVersion?: BibleVersionDefinition) => {
    const ver = targetVersion || activeVersion;
    if (ver.source === 'local' || ver.offlineOnly || downloadingVersion) return;
    const slug = ver.apiSlug || 'ls1910';
    setDownloadingSlug(slug);
    setDownloadingVersion(true);
    setDownloadPct(5);
    setDownloadLabel(`Préparation de ${ver.shortLabel}…`);
    setBibleError(null);
    setVersionNotice(null);
    try {
      const meta = await downloadBibleVersionOffline(
        slug,
        ver.name,
        (pct, label) => {
          setDownloadPct(pct);
          setDownloadLabel(label);
        }
      );
      setOfflineMeta((prev) => ({ ...prev, [slug]: meta }));
      setVersionNotice(`${ver.name} téléchargée et gardée hors ligne (${meta.chaptersCount} chapitres).`);
      if (ver.id === activeVersion.id) {
        setUsingOfflineData(true);
        void fetchChapter(bookNr, chapter, ver);
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Échec du téléchargement hors ligne.';
      setBibleError(msg);
      setVersionNotice(msg);
    } finally {
      window.setTimeout(() => {
        setDownloadingVersion(false);
        setDownloadingSlug(null);
      }, 600);
    }
  };

  const handleDeleteOfflineCache = async (ver: BibleVersionDefinition) => {
    const slug = ver.apiSlug;
    if (!slug) return;
    await deleteOfflineVersion(slug);
    setOfflineMeta((prev) => {
      const next = { ...prev };
      delete next[slug];
      return next;
    });
    // Clear client chapter cache entries for this version
    for (const key of Array.from(chapterClientCache.keys())) {
      if (key.startsWith(`${ver.id}:`)) chapterClientCache.delete(key);
    }
    setVersionNotice(`Cache hors ligne supprimé pour ${ver.shortLabel}.`);
  };

  useEffect(() => {
    void fetchChapter(bookNr, chapter, activeVersion);
  }, [bookNr, chapter, activeVersion, fetchChapter]);

  const handleAddApiBibleVersion = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newVersionName.trim();
    const shortLabel = newVersionShort.trim() || name.slice(0, 12);
    const apiSlug = newVersionSlug.trim().toLowerCase();
    if (!name || !/^[a-z0-9_-]{2,24}$/.test(apiSlug)) {
      setNewVersionError(
        'Indiquez un nom et un identifiant API valide (ex. martin, darby, kjv, schlachter).'
      );
      return;
    }
    const created: BibleVersionDefinition = {
      id: `custom-${apiSlug}-${Date.now()}`,
      shortLabel,
      name,
      language: newVersionLang.trim() || 'Autre',
      source: 'api',
      apiSlug,
      custom: true,
    };
    const next = [...customVersions, created];
    setCustomVersions(next);
    saveCustomBibleVersions(next);
    setSelectedVersionId(created.id);
    setShowAddVersion(false);
    setNewVersionName('');
    setNewVersionShort('');
    setNewVersionSlug('');
    setNewVersionError(null);
  };

  const handleImportBibleJson = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const raw = await file.text();
      const localChapters = parseLocalBibleJson(raw);
      const count = Object.keys(localChapters).length;
      if (count === 0) {
        setNewVersionError(
          'Format JSON non reconnu. Utilisez {"43:3":[{"verse":16,"text":"..."}]} ou {"books":[...]}.'
        );
        return;
      }
      const baseName =
        newVersionName.trim() || file.name.replace(/\.[^.]+$/, '');
      const created: BibleVersionDefinition = {
        id: `local-${Date.now()}`,
        shortLabel: newVersionShort.trim() || baseName.slice(0, 12),
        name: baseName,
        language: newVersionLang.trim() || 'Français',
        source: 'local',
        custom: true,
        localChapters,
      };
      const next = [...customVersions, created];
      setCustomVersions(next);
      saveCustomBibleVersions(next);
      setSelectedVersionId(created.id);
      setShowAddVersion(false);
      setNewVersionName('');
      setNewVersionShort('');
      setNewVersionError(null);
    } catch {
      setNewVersionError('Impossible de lire ce fichier JSON de Bible.');
    }
  };

  const handleDeleteCustomVersion = (id: string) => {
    const next = customVersions.filter((v) => v.id !== id);
    setCustomVersions(next);
    saveCustomBibleVersions(next);
    if (selectedVersionId === id) {
      setSelectedVersionId('ls1910');
    }
  };

  const resolveImportCollectionName = (): string => {
    const typed = newCollectionName.trim();
    if (typed) return typed;
    if (importTargetCollection && importTargetCollection !== 'Tous') {
      return importTargetCollection;
    }
    return 'Personnel';
  };

  const commitImportedHymns = async (
    drafts: ReturnType<typeof parseBulkHymnsFile>,
    targetCol: string,
    replaceTarget: boolean
  ) => {
    if (drafts.length === 0) {
      setHymnNotice('Aucun cantique valide trouvé. Vérifiez le format (.json, .txt, .csv, .xml, .cho).');
      return;
    }

    // Persist newly created collection if not in defaults
    if (!DEFAULT_HYMN_COLLECTIONS.includes(targetCol) && !customCollections.includes(targetCol)) {
      const nextCols = [...customCollections, targetCol];
      setCustomCollections(nextCols);
      await saveCustomCollections(nextCols);
    }

    const baseList = replaceTarget
      ? hymns.filter((h) => (h.collection || (h.custom ? 'Personnel' : 'Classiques')) !== targetCol)
      : hymns;

    const stamp = Date.now();
    const newEntries: Hymn[] = drafts.map((item, i) => ({
      id: `hymn-imp-${stamp}-${i}`,
      number: item.number,
      title: item.title,
      author: item.author,
      collection: item.collection || targetCol,
      slides: item.slides,
      custom: true,
    }));

    const merged = [...baseList, ...newEntries].sort((a, b) => {
      const ca = a.collection || '';
      const cb = b.collection || '';
      if (ca !== cb) return ca.localeCompare(cb);
      return a.number - b.number;
    });
    onSaveHymns(merged);
    setHymnCollection(targetCol);
    setImportTargetCollection(targetCol);
    setNewCollectionName('');
    setSelectedHymnId(newEntries[0].id);
    setSelectedSlideIdx(0);
    setHymnNotice(
      `${newEntries.length} cantique${newEntries.length > 1 ? 's' : ''} enregistré${newEntries.length > 1 ? 's' : ''} hors ligne dans « ${targetCol} ».`
    );
  };

  const handleImportHymnsFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    setImportingHymns(true);
    try {
      const targetCol = resolveImportCollectionName();
      let nextNum = Math.max(0, ...hymns.filter((h) => h.collection === targetCol).map((h) => h.number)) + 1;
      const collected: ReturnType<typeof parseBulkHymnsFile> = [];
      let failed = 0;

      const readFileSmartText = async (file: File): Promise<string> => {
        const buffer = await file.arrayBuffer();
        const utf8 = new TextDecoder('utf-8').decode(buffer);
        // Many French desktop hymnbook .txt exports use Windows-1252 encoding
        if (utf8.includes('\uFFFD')) {
          try {
            return new TextDecoder('windows-1252').decode(buffer);
          } catch {
            return utf8;
          }
        }
        return utf8;
      };

      for (const file of files) {
        try {
          const raw = await readFileSmartText(file);
          const parsed = parseBulkHymnsFile(raw, file.name, nextNum);
          if (parsed.length > 0) {
            collected.push(...parsed);
            nextNum = Math.max(nextNum + parsed.length, ...parsed.map((p) => p.number + 1));
          }
        } catch {
          failed++;
        }
      }

      if (collected.length === 0) {
        setHymnNotice(
          `Aucun cantique exploitable trouvé dans ${files.length} fichier${files.length > 1 ? 's' : ''}.`
        );
        return;
      }
      await commitImportedHymns(collected, targetCol, importReplaceMode);
      if (failed > 0) {
        setHymnNotice(
          `${collected.length} cantiques importés dans « ${targetCol} » (${failed} fichier(s) ignoré(s)).`
        );
      }
      setShowBulkImport(false);
    } catch (err) {
      setHymnNotice(
        err instanceof Error ? err.message : 'Erreur lors de l’import.'
      );
    } finally {
      setImportingHymns(false);
    }
  };

  const handleImportPastedHymns = async () => {
    if (!bulkPasteText.trim()) return;
    setImportingHymns(true);
    try {
      const targetCol = resolveImportCollectionName();
      const startNum = Math.max(0, ...hymns.filter((h) => h.collection === targetCol).map((h) => h.number)) + 1;
      const parsed = parseBulkHymnsFile(bulkPasteText, 'recueil.txt', startNum);
      await commitImportedHymns(parsed, targetCol, importReplaceMode);
      if (parsed.length > 0) {
        setBulkPasteText('');
        setShowBulkImport(false);
      }
    } catch (err) {
      setHymnNotice(err instanceof Error ? err.message : 'Impossible de lire le texte collé.');
    } finally {
      setImportingHymns(false);
    }
  };

  const handleDeleteCollection = async (colName: string) => {
    if (colName === 'Tous') return;
    const remaining = hymns.filter(
      (h) => (h.collection || (h.custom ? 'Personnel' : 'Classiques')) !== colName
    );
    if (remaining.length === 0) {
      setHymnNotice('Impossible de supprimer le dernier recueil contenant tous les cantiques.');
      return;
    }
    onSaveHymns(remaining);
    if (customCollections.includes(colName)) {
      const nextCols = customCollections.filter((c) => c !== colName);
      setCustomCollections(nextCols);
      await saveCustomCollections(nextCols);
    }
    setHymnCollection('Tous');
    setSelectedHymnId(remaining[0].id);
    setHymnNotice(`Recueil « ${colName} » supprimé.`);
  };

  const handleExportHymnsJson = () => {
    const scope =
      hymnCollection === 'Tous'
        ? hymns
        : hymns.filter((h) => (h.collection || (h.custom ? 'Personnel' : 'Classiques')) === hymnCollection);
    const blob = new Blob([JSON.stringify(scope, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const label = hymnCollection === 'Tous' ? 'Tous' : hymnCollection.replace(/\s+/g, '-');
    a.download = `JT-STUDIO-2026-Cantiques-${label}-${scope.length}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  // Whenever the voice listener detects a spoken Bible reference,
  // OPEN the exact book, chapter, and verse immediately (for operator verification — NOT live yet!)
  useEffect(() => {
    if (!pendingVoiceRef) return;
    setTab('bible');
    setBookNr(pendingVoiceRef.bookNr);
    setChapter(pendingVoiceRef.chapter);
    setVerseStart(pendingVoiceRef.verseStart);
    setVerseEnd(pendingVoiceRef.verseEnd || pendingVoiceRef.verseStart);
  }, [pendingVoiceRef]);

  // Scroll highlighted verse into view once chapter loads
  useEffect(() => {
    if (!chapterData || !verseListRef.current) return;
    const el = verseListRef.current.querySelector(`[data-verse="${verseStart}"]`);
    if (el instanceof HTMLElement) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [chapterData, verseStart]);

  const stagedBibleOverlay = useMemo<ScriptureOverlayState | null>(() => {
    if (!chapterData || chapterData.verses.length === 0) return null;
    const start = Math.max(1, Math.min(verseStart, chapterData.verses.length));
    const end = Math.max(start, Math.min(verseEnd, chapterData.verses.length));
    const picked = chapterData.verses.filter((v) => v.verse >= start && v.verse <= end);
    if (picked.length === 0) return null;
    const refLabel =
      start === end
        ? `${currentBook.name} ${chapter}:${start}`
        : `${currentBook.name} ${chapter}:${start}-${end}`;
    const body =
      picked.length === 1
        ? picked[0].text
        : picked.map((v) => `${v.verse}. ${v.text}`).join(' ');
    const items = chapterData.verses.map((v) => ({
      label: `${currentBook.name} ${chapter}:${v.verse}`,
      subtitle: activeVersion.name,
      body: v.text,
    }));
    const activeIdx = Math.max(
      0,
      chapterData.verses.findIndex((v) => v.verse === start)
    );
    return {
      mode: 'bible',
      title: refLabel,
      subtitle: activeVersion.name,
      body,
      layout,
      fontFamily,
      fontSize,
      bgOpacity,
      accentColor,
      backgroundId,
      backgroundImageUrl: backgroundImageUrl || undefined,
      highlightText: highlightText.trim() || undefined,
      highlightColor,
      items,
      activeIndex: activeIdx,
      customRect: useCustomRect
        ? { x: rectX, y: rectY, width: rectW, height: rectH }
        : undefined,
      crop:
        cropTop > 0 || cropRight > 0 || cropBottom > 0 || cropLeft > 0
          ? { top: cropTop, right: cropRight, bottom: cropBottom, left: cropLeft }
          : undefined,
      bibleMeta: {
        translationSlug: activeVersion.apiSlug || 'ls1910',
        translationName: activeVersion.name,
        bookNr: currentBook.nr,
        bookName: currentBook.name,
        chapter,
        totalChapters: currentBook.chapters,
      },
    };
  }, [
    chapterData,
    verseStart,
    verseEnd,
    currentBook.nr,
    currentBook.name,
    currentBook.chapters,
    chapter,
    activeVersion.apiSlug,
    activeVersion.name,
    layout,
    fontFamily,
    fontSize,
    bgOpacity,
    accentColor,
    backgroundId,
    backgroundImageUrl,
    highlightText,
    highlightColor,
    useCustomRect,
    rectX,
    rectY,
    rectW,
    rectH,
    cropTop,
    cropRight,
    cropBottom,
    cropLeft,
  ]);

  const filteredHymns = useMemo(() => {
    const q = hymnSearch.trim().toLowerCase();
    return hymns.filter((h) => {
      if (hymnCollection !== 'Tous') {
        const col = h.collection || (h.custom ? 'Personnel' : 'Classiques');
        if (col !== hymnCollection) return false;
      }
      if (!q) return true;
      return (
        String(h.number).includes(q) ||
        h.title.toLowerCase().includes(q) ||
        (h.collection || '').toLowerCase().includes(q) ||
        h.slides.some((s) => s.lines.toLowerCase().includes(q))
      );
    });
  }, [hymns, hymnSearch, hymnCollection]);

  const activeHymn =
    hymns.find((h) => h.id === selectedHymnId) || filteredHymns[0] || null;
  const activeSlide =
    activeHymn?.slides[
      Math.min(selectedSlideIdx, Math.max(0, (activeHymn?.slides.length || 1) - 1))
    ] || null;

  const stagedHymnOverlay = useMemo<ScriptureOverlayState | null>(() => {
    if (!activeHymn || !activeSlide) return null;
    const clampedSlideIdx = Math.min(
      selectedSlideIdx,
      Math.max(0, activeHymn.slides.length - 1)
    );
    const items = activeHymn.slides.map((s) => ({
      label: `Cantique #${activeHymn.number} — ${activeHymn.title}`,
      subtitle: s.label,
      body: s.lines,
    }));
    return {
      mode: 'hymn',
      title: `Cantique #${activeHymn.number} — ${activeHymn.title}`,
      subtitle: activeSlide.label,
      body: activeSlide.lines,
      layout,
      fontFamily,
      fontSize,
      bgOpacity,
      accentColor,
      backgroundId,
      backgroundImageUrl: backgroundImageUrl || undefined,
      highlightText: highlightText.trim() || undefined,
      highlightColor,
      items,
      activeIndex: clampedSlideIdx,
      customRect: useCustomRect
        ? { x: rectX, y: rectY, width: rectW, height: rectH }
        : undefined,
      crop:
        cropTop > 0 || cropRight > 0 || cropBottom > 0 || cropLeft > 0
          ? { top: cropTop, right: cropRight, bottom: cropBottom, left: cropLeft }
          : undefined,
      hymnId: activeHymn.id,
    };
  }, [
    activeHymn,
    activeSlide,
    selectedSlideIdx,
    layout,
    fontFamily,
    fontSize,
    bgOpacity,
    accentColor,
    backgroundId,
    backgroundImageUrl,
    highlightText,
    highlightColor,
    useCustomRect,
    rectX,
    rectY,
    rectW,
    rectH,
    cropTop,
    cropRight,
    cropBottom,
    cropLeft,
  ]);

  const computedMessageOverlay = useMemo<ScriptureOverlayState | null>(() => {
    if (!selectedMessageDoc) return stagedMessageOverlay;
    const { doc, idx } = selectedMessageDoc;
    const paragraphs = doc.paragraphs.length > 0 ? doc.paragraphs : [doc.title];
    const safeIdx = Math.max(0, Math.min(idx, paragraphs.length - 1));
    const isFrank = doc.author === 'frank';
    const subtitleParts = [
      isFrank ? 'Fr. Ewald Frank — Lettre circulaire' : 'Fr. William Branham',
      doc.code || undefined,
      doc.year || undefined,
      `§${safeIdx + 1}/${paragraphs.length}`,
    ].filter(Boolean);
    return {
      mode: isFrank ? 'letter' : 'brochure',
      title: doc.title,
      subtitle: subtitleParts.join(' · '),
      body: paragraphs[safeIdx],
      layout,
      fontFamily,
      fontSize,
      bgOpacity,
      accentColor,
      backgroundId,
      backgroundImageUrl: backgroundImageUrl || undefined,
      highlightText: highlightText.trim() || undefined,
      highlightColor,
      items: paragraphs.map((p, pIdx) => ({
        label: doc.title,
        subtitle: `§${pIdx + 1}/${paragraphs.length}${doc.code ? ` · ${doc.code}` : ''}`,
        body: p,
      })),
      activeIndex: safeIdx,
      customRect: useCustomRect
        ? { x: rectX, y: rectY, width: rectW, height: rectH }
        : undefined,
      crop:
        cropTop > 0 || cropRight > 0 || cropBottom > 0 || cropLeft > 0
          ? { top: cropTop, right: cropRight, bottom: cropBottom, left: cropLeft }
          : undefined,
    };
  }, [
    selectedMessageDoc,
    stagedMessageOverlay,
    layout,
    fontFamily,
    fontSize,
    bgOpacity,
    accentColor,
    backgroundId,
    backgroundImageUrl,
    highlightText,
    highlightColor,
    useCustomRect,
    rectX,
    rectY,
    rectW,
    rectH,
    cropTop,
    cropRight,
    cropBottom,
    cropLeft,
  ]);

  const stagedOverlay =
    tab === 'bible'
      ? stagedBibleOverlay
      : tab === 'hymns'
        ? stagedHymnOverlay
        : computedMessageOverlay;

  const handleSelectMessageParagraph = useCallback(
    (doc: MessageDocument, paragraphIdx: number) => {
      setSelectedMessageDoc({ doc, idx: paragraphIdx });
      const paragraphs = doc.paragraphs.length > 0 ? doc.paragraphs : [doc.title];
      const safeIdx = Math.max(0, Math.min(paragraphIdx, paragraphs.length - 1));
      const isFrank = doc.author === 'frank';
      const subtitleParts = [
        isFrank ? 'Fr. Ewald Frank — Lettre circulaire' : 'Fr. William Branham',
        doc.code || undefined,
        doc.year || undefined,
        `§${safeIdx + 1}/${paragraphs.length}`,
      ].filter(Boolean);
      const nextOverlay: ScriptureOverlayState = {
        mode: isFrank ? 'letter' : 'brochure',
        title: doc.title,
        subtitle: subtitleParts.join(' · '),
        body: paragraphs[safeIdx],
        layout,
        fontFamily,
        fontSize,
        bgOpacity,
        accentColor,
        backgroundId,
        backgroundImageUrl: backgroundImageUrl || undefined,
        highlightText: highlightText.trim() || undefined,
        highlightColor,
        items: paragraphs.map((p, pIdx) => ({
          label: doc.title,
          subtitle: `§${pIdx + 1}/${paragraphs.length}${doc.code ? ` · ${doc.code}` : ''}`,
          body: p,
        })),
        activeIndex: safeIdx,
        customRect: useCustomRect
          ? { x: rectX, y: rectY, width: rectW, height: rectH }
          : undefined,
        crop:
          cropTop > 0 || cropRight > 0 || cropBottom > 0 || cropLeft > 0
            ? { top: cropTop, right: cropRight, bottom: cropBottom, left: cropLeft }
            : undefined,
      };
      setStagedMessageOverlay(nextOverlay);
      onSetPreview(nextOverlay);
    },
    [
      layout,
      fontFamily,
      fontSize,
      bgOpacity,
      accentColor,
      backgroundId,
      backgroundImageUrl,
      highlightText,
      highlightColor,
      useCustomRect,
      rectX,
      rectY,
      rectW,
      rectH,
      cropTop,
      cropRight,
      cropBottom,
      cropLeft,
      onSetPreview,
    ]
  );

  const handleUploadBgImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setBackgroundImageUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Keep Preview monitor gently synchronized whenever operator stages content inside this modal
  useEffect(() => {
    if (stagedOverlay) {
      onSetPreview(stagedOverlay);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    stagedOverlay?.title,
    stagedOverlay?.subtitle,
    stagedOverlay?.body,
    layout,
    fontFamily,
    fontSize,
    bgOpacity,
    accentColor,
    backgroundId,
    backgroundImageUrl,
    highlightText,
    highlightColor,
    useCustomRect,
    rectX,
    rectY,
    rectW,
    rectH,
    cropTop,
    cropRight,
    cropBottom,
    cropLeft,
  ]);

  const handleQuickRefSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseBibleReference(quickRef);
    if (!parsed) {
      setQuickRefError('Format attendu : ex. Jean 3:16, Ps 23:1-4, Rom 8:28');
      return;
    }
    setQuickRefError(null);
    setBookNr(parsed.bookNr);
    setChapter(parsed.chapter);
    setVerseStart(parsed.verseStart);
    setVerseEnd(parsed.verseEnd || parsed.verseStart);
  };

  const handleStepVerse = (delta: number) => {
    if (!chapterData || chapterData.verses.length === 0) return;
    const nextV = Math.max(
      1,
      Math.min(chapterData.verses.length, verseStart + delta)
    );
    // Strictly update PREVIEW only — nothing changes live until operator presses Transition
    setVerseStart(nextV);
    setVerseEnd(nextV);
  };

  const handleStepSlide = (delta: number) => {
    if (!activeHymn || activeHymn.slides.length === 0) return;
    const nextIdx = Math.max(
      0,
      Math.min(activeHymn.slides.length - 1, selectedSlideIdx + delta)
    );
    // Strictly update PREVIEW only — nothing changes live until operator presses Transition
    setSelectedSlideIdx(nextIdx);
  };

  const handleSaveHymnForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingHymn) return;
    const num = Math.max(1, parseInt(editingHymn.number, 10) || hymns.length + 1);
    const title = editingHymn.title.trim();
    const slides = parseHymnSlidesText(editingHymn.rawSlides);
    if (!title || slides.length === 0) return;

    if (editingHymn.id) {
      const next = hymns.map((h) =>
        h.id === editingHymn.id
          ? {
              ...h,
              number: num,
              title,
              author: editingHymn.author.trim() || undefined,
              slides,
            }
          : h
      );
      onSaveHymns(next.sort((a, b) => a.number - b.number));
      setSelectedHymnId(editingHymn.id);
    } else {
      const newId = `hymn-custom-${Date.now()}`;
      const next = [
        ...hymns,
        {
          id: newId,
          number: num,
          title,
          author: editingHymn.author.trim() || undefined,
          slides,
          custom: true,
        },
      ].sort((a, b) => a.number - b.number);
      onSaveHymns(next);
      setSelectedHymnId(newId);
    }
    setSelectedSlideIdx(0);
    setEditingHymn(null);
  };

  const handleDeleteHymn = (id: string) => {
    if (hymns.length <= 1) return;
    const next = hymns.filter((h) => h.id !== id);
    onSaveHymns(next);
    if (selectedHymnId === id) {
      setSelectedHymnId(next[0].id);
      setSelectedSlideIdx(0);
    }
  };

  const handleGoLiveConfirmed = () => {
    if (!stagedOverlay) return;
    onGoLive(stagedOverlay);
    if (pendingVoiceRef) {
      onDismissPendingVoice();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-t-2xl border border-[#262B34] bg-[#13161B] text-[#F1F5F9] sm:rounded-xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#232830] px-4 py-3 sm:px-5">
          <div className="flex items-center gap-3">
            <div className="flex flex-wrap rounded-lg border border-[#2C333F] bg-[#0D0F12] p-0.5">
              <button
                type="button"
                onClick={() => setTab('bible')}
                className={`flex min-h-[34px] items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors ${
                  tab === 'bible'
                    ? 'bg-[#3B82F6] text-white'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>Bible</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('hymns')}
                className={`flex min-h-[34px] items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors ${
                  tab === 'hymns'
                    ? 'bg-[#3B82F6] text-white'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                <Music className="h-3.5 w-3.5" />
                <span>Cantiques ({hymns.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('brochures')}
                className={`flex min-h-[34px] items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors ${
                  tab === 'brochures'
                    ? 'bg-[#F59E0B] text-[#0A0C0F]'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                <span>Brochures</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('letters')}
                className={`flex min-h-[34px] items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors ${
                  tab === 'letters'
                    ? 'bg-[#22C55E] text-[#052E16]'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                <Mail className="h-3.5 w-3.5" />
                <span>Lettres</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Voice Auto-Detection Toggle */}
            <button
              type="button"
              onClick={onToggleVoice}
              disabled={!voiceSupported}
              className={`flex min-h-[34px] items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-50 ${
                voiceEnabled && voiceListening
                  ? 'border-[#22C55E] bg-[#16A34A]/20 text-[#86EFAC]'
                  : 'border-[#2C333F] bg-[#1A1E24] text-[#CBD5E1] hover:text-white'
              }`}
              title="Détecter automatiquement les références bibliques annoncées à la voix (validation manuelle requise avant passage en direct)"
            >
              {voiceEnabled && voiceListening ? (
                <Mic className="h-3.5 w-3.5 text-[#22C55E] animate-pulse" />
              ) : (
                <MicOff className="h-3.5 w-3.5 text-[#94A3B8]" />
              )}
              <span>
                {voiceEnabled && voiceListening
                  ? 'Écoute Bible active'
                  : 'Écoute vocale auto'}
              </span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-md text-[#94A3B8] hover:bg-[#232830] hover:text-white"
              aria-label="Fermer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Pending Voice Confirmation Banner (NEVER auto-broadcasts!) */}
        {pendingVoiceRef && (
          <div className="flex flex-col gap-2 border-b border-[#22C55E]/50 bg-[#0F2417] px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-bold text-[#86EFAC]">
                <span className="h-2 w-2 rounded-full bg-[#22C55E] animate-pulse" />
                <span>
                  Référence biblique détectée : {pendingVoiceRef.bookName}{' '}
                  {pendingVoiceRef.chapter}:{pendingVoiceRef.verseStart}
                  {pendingVoiceRef.verseEnd ? `-${pendingVoiceRef.verseEnd}` : ''}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-[#CBD5E1]">
                Ouverte uniquement en aperçu. Rien ne passe en direct tant que vous n’appuyez pas sur <strong>Transition</strong>.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleGoLiveConfirmed}
                disabled={!stagedOverlay}
                className="flex min-h-[34px] items-center gap-1.5 rounded-md bg-[#3B82F6] px-3.5 text-xs font-semibold text-white hover:bg-[#2563EB] disabled:opacity-50 whitespace-nowrap"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Valider en aperçu</span>
              </button>
              <button
                type="button"
                onClick={onDismissPendingVoice}
                className="flex min-h-[34px] items-center rounded-md border border-[#2C333F] bg-[#13161B] px-3 text-xs text-[#CBD5E1] hover:text-white"
              >
                Ignorer
              </button>
            </div>
          </div>
        )}

        {/* Subtle live speech transcript line while listening */}
        {voiceEnabled && !pendingVoiceRef && (
          <div className="flex items-center gap-2 border-b border-[#232830] bg-[#0F1319] px-4 py-1.5 text-[11px] text-[#94A3B8]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#22C55E] animate-pulse shrink-0" />
            <span className="truncate font-mono">
              {lastTranscript
                ? `Entendu : « ${lastTranscript} »`
                : 'Dites par exemple : « Nous lisons la Bible dans Jean chapitre 3 verset 16 »'}
            </span>
          </div>
        )}

        {/* Main 2-column Body */}
        <div className="grid flex-1 min-h-0 grid-cols-1 divide-y divide-[#232830] overflow-y-auto lg:grid-cols-12 lg:divide-x lg:divide-y-0 lg:overflow-hidden">
          {/* LEFT: Browser / Verses / Hymns */}
          <div className="flex flex-col min-h-0 lg:col-span-7 lg:overflow-hidden">
            {tab === 'bible' ? (
              <div className="flex flex-1 flex-col min-h-0">
                {/* Quick Reference & Book/Chapter Selector */}
                <div className="space-y-2 border-b border-[#232830] bg-[#161A20] p-3 shrink-0">
                  <form onSubmit={handleQuickRefSubmit} className="flex gap-2">
                    <div className="relative flex-1">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
                      <input
                        type="text"
                        value={quickRef}
                        onChange={(e) => {
                          setQuickRef(e.target.value);
                          if (quickRefError) setQuickRefError(null);
                        }}
                        placeholder="Accès rapide : Jean 3:16, Ps 23:1-4, Rom 8:28..."
                        className="min-h-[36px] w-full rounded-md border border-[#2C333F] bg-[#0D0F12] pl-8 pr-3 text-xs text-white placeholder:text-[#64748B] outline-none focus:border-[#3B82F6]"
                      />
                    </div>
                    <button
                      type="submit"
                      className="min-h-[36px] rounded-md bg-[#3B82F6] px-3.5 text-xs font-semibold text-white hover:bg-[#2563EB] whitespace-nowrap"
                    >
                      Ouvrir
                    </button>
                  </form>
                  {quickRefError && (
                    <p className="text-[11px] text-[#FCA5A5]">{quickRefError}</p>
                  )}

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                    <select
                      value={bookNr}
                      onChange={(e) => {
                        setBookNr(Number(e.target.value));
                        setChapter(1);
                        setVerseStart(1);
                        setVerseEnd(1);
                      }}
                      className="min-h-[36px] rounded-md border border-[#2C333F] bg-[#0D0F12] px-2.5 text-xs text-white outline-none focus:border-[#3B82F6] sm:col-span-6"
                      aria-label="Livre de la Bible"
                    >
                      <optgroup label="Ancien Testament">
                        {BIBLE_BOOKS.filter((b) => b.testament === 'AT').map((b) => (
                          <option key={b.nr} value={b.nr}>
                            {b.name}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Nouveau Testament">
                        {BIBLE_BOOKS.filter((b) => b.testament === 'NT').map((b) => (
                          <option key={b.nr} value={b.nr}>
                            {b.name}
                          </option>
                        ))}
                      </optgroup>
                    </select>

                    <div className="flex items-center gap-1 sm:col-span-4">
                      <button
                        type="button"
                        onClick={() => {
                          setChapter((c) => Math.max(1, c - 1));
                          setVerseStart(1);
                          setVerseEnd(1);
                        }}
                        className="flex h-9 w-9 items-center justify-center rounded-md border border-[#2C333F] bg-[#0D0F12] text-[#CBD5E1] hover:text-white"
                        aria-label="Chapitre précédent"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <select
                        value={chapter}
                        onChange={(e) => {
                          setChapter(Number(e.target.value));
                          setVerseStart(1);
                          setVerseEnd(1);
                        }}
                        className="min-h-[36px] flex-1 rounded-md border border-[#2C333F] bg-[#0D0F12] px-2 text-center font-mono text-xs text-white outline-none"
                        aria-label="Chapitre"
                      >
                        {Array.from(
                          { length: currentBook.chapters },
                          (_, idx) => idx + 1
                        ).map((chNum) => (
                          <option key={chNum} value={chNum}>
                            Ch. {chNum}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          setChapter((c) =>
                            Math.min(currentBook.chapters, c + 1)
                          );
                          setVerseStart(1);
                          setVerseEnd(1);
                        }}
                        className="flex h-9 w-9 items-center justify-center rounded-md border border-[#2C333F] bg-[#0D0F12] text-[#CBD5E1] hover:text-white"
                        aria-label="Chapitre suivant"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1 sm:col-span-2">
                      <select
                        value={activeVersion.id}
                        onChange={(e) => setSelectedVersionId(e.target.value)}
                        aria-label="Version de la Bible"
                        className="min-h-[36px] min-w-0 flex-1 rounded-md border border-[#2C333F] bg-[#0D0F12] px-1.5 text-[11px] text-white outline-none focus:border-[#3B82F6]"
                      >
                        {allVersions.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.shortLabel}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Offline Bible status & full-version download bar */}
                  {activeVersion.source !== 'local' && !activeVersion.offlineOnly && (
                    <div className="space-y-1.5 rounded-md border border-[#262B34] bg-[#0F1216] px-2.5 py-1.5 text-[11px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`h-2 w-2 rounded-full shrink-0 ${
                              offlineMeta[activeVersion.apiSlug || 'ls1910']?.complete
                                ? 'bg-[#22C55E]'
                                : usingOfflineData
                                  ? 'bg-amber-400'
                                  : 'bg-[#64748B]'
                            }`}
                          />
                          <span className="truncate text-[#CBD5E1]">
                            {downloadingVersion && downloadingSlug === activeVersion.apiSlug
                              ? downloadLabel
                              : offlineMeta[activeVersion.apiSlug || 'ls1910']?.complete
                                ? `${activeVersion.shortLabel} prête hors ligne (${offlineMeta[activeVersion.apiSlug || 'ls1910'].chaptersCount} chap.)`
                                : usingOfflineData
                                  ? `${activeVersion.shortLabel} · cache local actif`
                                  : `${activeVersion.shortLabel} · disponible à télécharger hors ligne`}
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={downloadingVersion}
                          onClick={() => void handleDownloadVersionOffline()}
                          className="flex shrink-0 items-center gap-1 rounded border border-[#3B82F6]/50 bg-[#3B82F6]/15 px-2 py-1 text-[10px] font-semibold text-[#93C5FD] hover:bg-[#3B82F6]/25 disabled:opacity-50"
                        >
                          {downloadingVersion && downloadingSlug === activeVersion.apiSlug ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Download className="h-3 w-3" />
                          )}
                          <span>
                            {downloadingVersion && downloadingSlug === activeVersion.apiSlug
                              ? `${downloadPct}%`
                              : offlineMeta[activeVersion.apiSlug || 'ls1910']?.complete
                                ? 'Mettre à jour'
                                : 'Télécharger'}
                          </span>
                        </button>
                      </div>
                      {downloadingVersion && downloadingSlug === activeVersion.apiSlug && (
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1C2128]">
                          <div
                            className="h-full bg-[#3B82F6] transition-all duration-300"
                            style={{ width: `${downloadPct}%` }}
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {/* Version quick bar: show active full name + open full Versions & Downloads catalog */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px]">
                    <div className="flex items-center gap-1.5 text-[#94A3B8] min-w-0">
                      <span className="truncate">
                        Version :{' '}
                        <strong className="text-[#E2E8F0]">
                          {activeVersion.name}
                        </strong>{' '}
                        ({activeVersion.language})
                      </span>
                      {activeVersion.custom && (
                        <button
                          type="button"
                          onClick={() =>
                            handleDeleteCustomVersion(activeVersion.id)
                          }
                          className="text-[#FCA5A5] hover:text-[#EF4444]"
                          title="Supprimer cette version personnalisée"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setShowVersionsManager((v) => !v);
                          setVersionNotice(null);
                        }}
                        className={`flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap transition-colors ${
                          showVersionsManager
                            ? 'border-[#22C55E]/60 bg-[#22C55E]/20 text-[#86EFAC]'
                            : 'border-[#3B82F6]/40 bg-[#3B82F6]/15 text-[#93C5FD] hover:bg-[#3B82F6]/25'
                        }`}
                      >
                        <Download className="h-3 w-3" />
                        <span>
                          Versions &amp; Téléchargements ({allVersions.length})
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowAddVersion((v) => !v);
                          setNewVersionError(null);
                        }}
                        className="flex items-center gap-1 rounded border border-[#2C333F] bg-[#181C22] px-2 py-0.5 text-[10px] font-semibold text-[#CBD5E1] hover:text-white whitespace-nowrap"
                      >
                        <Plus className="h-3 w-3" />
                        <span>Importer</span>
                      </button>
                    </div>
                  </div>

                  {/* Full catalog of ALL Bible versions with 1-click download & permanent offline storage */}
                  {showVersionsManager && (
                    <div className="rounded-lg border border-[#2C333F] bg-[#0D1015] p-2.5 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-[11px] font-bold text-white">
                            Toutes les versions de la Bible ({allVersions.length})
                          </div>
                          <div className="text-[10px] text-[#94A3B8]">
                            Téléchargez une version pour la garder définitivement hors ligne dans JT STUDIO 2026.
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowVersionsManager(false)}
                          className="rounded px-2 py-0.5 text-[10px] text-[#94A3B8] hover:bg-[#1E242D] hover:text-white"
                        >
                          Fermer
                        </button>
                      </div>

                      {versionNotice && (
                        <div className="rounded border border-[#3B82F6]/35 bg-[#131C2B] px-2.5 py-1.5 text-[11px] text-[#93C5FD]">
                          {versionNotice}
                        </div>
                      )}

                      {downloadingVersion && (
                        <div className="space-y-1 rounded border border-[#3B82F6]/40 bg-[#101827] px-2.5 py-2">
                          <div className="flex items-center justify-between text-[11px] text-[#BFDBFE]">
                            <span className="flex items-center gap-1.5 truncate">
                              <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                              {downloadLabel}
                            </span>
                            <span className="font-mono font-bold">{downloadPct}%</span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1E293B]">
                            <div
                              className="h-full bg-[#3B82F6] transition-all duration-300"
                              style={{ width: `${downloadPct}%` }}
                            />
                          </div>
                        </div>
                      )}

                      <div className="max-h-56 overflow-y-auto space-y-1 pr-1">
                        {allVersions.map((ver) => {
                          const slug = ver.apiSlug || '';
                          const meta = slug ? offlineMeta[slug] : undefined;
                          const isReady = ver.source === 'local' || Boolean(meta?.complete);
                          const isPartial = Boolean(meta && !meta.complete);
                          const isCurrent = ver.id === activeVersion.id;
                          const isBusy = downloadingVersion && downloadingSlug === slug;

                          return (
                            <div
                              key={ver.id}
                              className={`flex flex-wrap items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 transition-colors ${
                                isCurrent
                                  ? 'border-[#3B82F6]/60 bg-[#3B82F6]/10'
                                  : 'border-[#232830] bg-[#14181F] hover:border-[#374151]'
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-mono text-[10px] font-bold text-[#60A5FA]">
                                    {ver.shortLabel}
                                  </span>
                                  <span className="truncate text-[11px] font-semibold text-white">
                                    {ver.name}
                                  </span>
                                  <span className="text-[10px] text-[#64748B]">
                                    • {ver.language}
                                  </span>
                                </div>
                                <div className="mt-0.5 text-[10px]">
                                  {ver.source === 'local' ? (
                                    <span className="text-[#4ADE80]">
                                      Importée localement ({Object.keys(ver.localChapters || {}).length} chap.)
                                    </span>
                                  ) : ver.offlineOnly ? (
                                    <span className="text-amber-300">
                                      Pack extrait inclus (hors ligne)
                                    </span>
                                  ) : isReady ? (
                                    <span className="text-[#4ADE80]">
                                      Hors ligne prêt ({meta?.chaptersCount} chapitres)
                                    </span>
                                  ) : isPartial ? (
                                    <span className="text-amber-300">
                                      Partiel ({meta?.chaptersCount} chap. en cache)
                                    </span>
                                  ) : (
                                    <span className="text-[#94A3B8]">
                                      Prête à télécharger pour usage hors ligne
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setSelectedVersionId(ver.id)}
                                  className={`rounded px-2 py-1 text-[10px] font-semibold ${
                                    isCurrent
                                      ? 'bg-[#22C55E]/20 text-[#86EFAC] border border-[#22C55E]/40'
                                      : 'bg-[#1F2530] text-[#CBD5E1] hover:bg-[#2C3545] hover:text-white'
                                  }`}
                                >
                                  {isCurrent ? 'Active' : 'Utiliser'}
                                </button>

                                {ver.source !== 'local' && !ver.offlineOnly && (
                                  <button
                                    type="button"
                                    disabled={downloadingVersion}
                                    onClick={() => void handleDownloadVersionOffline(ver)}
                                    className={`flex items-center gap-1 rounded px-2 py-1 text-[10px] font-semibold disabled:opacity-50 ${
                                      isReady
                                        ? 'border border-[#22C55E]/40 bg-[#22C55E]/10 text-[#86EFAC] hover:bg-[#22C55E]/20'
                                        : 'bg-[#3B82F6] text-white hover:bg-[#2563EB]'
                                    }`}
                                    title={isReady ? 'Mettre à jour le cache hors ligne' : 'Télécharger cette version complète'}
                                  >
                                    {isBusy ? (
                                      <Loader2 className="h-3 w-3 animate-spin" />
                                    ) : isReady ? (
                                      <Check className="h-3 w-3" />
                                    ) : (
                                      <Download className="h-3 w-3" />
                                    )}
                                    <span>{isBusy ? `${downloadPct}%` : isReady ? 'Hors ligne' : 'Télécharger'}</span>
                                  </button>
                                )}

                                {ver.source !== 'local' && !ver.offlineOnly && meta && (
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteOfflineCache(ver)}
                                    className="rounded border border-[#2C333F] p-1 text-[#94A3B8] hover:border-[#EF4444]/60 hover:text-[#FCA5A5]"
                                    title="Supprimer le cache hors ligne"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                )}

                                {ver.custom && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteCustomVersion(ver.id)}
                                    className="rounded border border-[#EF4444]/40 p-1 text-[#FCA5A5] hover:bg-[#EF4444]/20"
                                    title="Supprimer cette version personnalisée"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {showAddVersion && (
                    <div className="rounded-lg border border-[#2C333F] bg-[#101318] p-2.5 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => setNewVersionMode('api')}
                            className={`rounded px-2 py-1 text-[10px] font-semibold ${
                              newVersionMode === 'api'
                                ? 'bg-[#3B82F6] text-white'
                                : 'bg-[#181C22] text-[#94A3B8]'
                            }`}
                          >
                            Version en ligne (API)
                          </button>
                          <button
                            type="button"
                            onClick={() => setNewVersionMode('local')}
                            className={`rounded px-2 py-1 text-[10px] font-semibold ${
                              newVersionMode === 'local'
                                ? 'bg-[#3B82F6] text-white'
                                : 'bg-[#181C22] text-[#94A3B8]'
                            }`}
                          >
                            Importer fichier JSON
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowAddVersion(false)}
                          className="text-[10px] text-[#94A3B8] hover:text-white"
                        >
                          Fermer
                        </button>
                      </div>

                      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                        <input
                          type="text"
                          value={newVersionName}
                          onChange={(e) => setNewVersionName(e.target.value)}
                          placeholder="Nom (ex. Semeur / Darby)"
                          className="rounded border border-[#2C333F] bg-[#0D0F12] px-2 py-1.5 text-[11px] text-white outline-none focus:border-[#3B82F6]"
                        />
                        <input
                          type="text"
                          value={newVersionShort}
                          onChange={(e) => setNewVersionShort(e.target.value)}
                          placeholder="Sigle (ex. BDS / DRB)"
                          className="rounded border border-[#2C333F] bg-[#0D0F12] px-2 py-1.5 text-[11px] text-white outline-none focus:border-[#3B82F6]"
                        />
                        <input
                          type="text"
                          value={newVersionLang}
                          onChange={(e) => setNewVersionLang(e.target.value)}
                          placeholder="Langue (Français…)"
                          className="rounded border border-[#2C333F] bg-[#0D0F12] px-2 py-1.5 text-[11px] text-white outline-none focus:border-[#3B82F6]"
                        />
                      </div>

                      {newVersionMode === 'api' ? (
                        <form
                          onSubmit={handleAddApiBibleVersion}
                          className="flex flex-wrap items-center gap-1.5"
                        >
                          <input
                            type="text"
                            value={newVersionSlug}
                            onChange={(e) => setNewVersionSlug(e.target.value)}
                            placeholder="Code getbible.net (ex. schlachter, asv, luther1545, giovanni)"
                            className="min-w-[180px] flex-1 rounded border border-[#2C333F] bg-[#0D0F12] px-2 py-1.5 font-mono text-[11px] text-white outline-none focus:border-[#3B82F6]"
                          />
                          <button
                            type="submit"
                            className="rounded bg-[#16A34A] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#15803D]"
                          >
                            Ajouter
                          </button>
                        </form>
                      ) : (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[10px] text-[#94A3B8]">
                            JSON : <code className="text-[#CBD5E1]">{`{"43:3":[{"verse":16,"text":"..."}]}`}</code>
                          </span>
                          <input
                            ref={bibleFileInputRef}
                            type="file"
                            accept=".json,application/json"
                            onChange={(e) => void handleImportBibleJson(e)}
                            className="hidden"
                          />
                          <button
                            type="button"
                            onClick={() => bibleFileInputRef.current?.click()}
                            className="flex items-center gap-1 rounded bg-[#3B82F6] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#2563EB]"
                          >
                            <Upload className="h-3 w-3" />
                            <span>Choisir JSON</span>
                          </button>
                        </div>
                      )}
                      {newVersionError && (
                        <p className="text-[10px] text-[#FCA5A5]">
                          {newVersionError}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* Verses list */}
                <div
                  ref={verseListRef}
                  className="flex-1 overflow-y-auto p-3 space-y-1.5 max-h-[340px] lg:max-h-none"
                >
                  {loadingBible ? (
                    <div className="flex h-40 items-center justify-center gap-2 text-xs text-[#94A3B8]">
                      <Loader2 className="h-4 w-4 animate-spin text-[#3B82F6]" />
                      <span>
                        Chargement de {currentBook.name} {chapter}...
                      </span>
                    </div>
                  ) : bibleError ? (
                    <div className="rounded-lg border border-[#E53935]/40 bg-[#1F1214] p-4 text-xs text-[#FCA5A5]">
                      {bibleError}
                    </div>
                  ) : (
                    chapterData?.verses.map((v) => {
                      const selected =
                        v.verse >= Math.min(verseStart, verseEnd) &&
                        v.verse <= Math.max(verseStart, verseEnd);
                      return (
                        <button
                          key={v.verse}
                          data-verse={v.verse}
                          type="button"
                          onClick={(ev) => {
                            if (ev.shiftKey) {
                              setVerseEnd(v.verse);
                            } else {
                              setVerseStart(v.verse);
                              setVerseEnd(v.verse);
                            }
                          }}
                          className={`flex w-full items-start gap-2.5 rounded-lg border px-3 py-2 text-left text-xs leading-relaxed transition-colors ${
                            selected
                              ? 'border-[#22C55E]/70 bg-[#0F2417] text-white'
                              : 'border-[#232830] bg-[#181C22] text-[#CBD5E1] hover:border-[#3A4352] hover:text-white'
                          }`}
                        >
                          <span
                            className={`mt-0.5 font-mono text-[11px] font-bold shrink-0 ${
                              selected ? 'text-[#4ADE80]' : 'text-[#60A5FA]'
                            }`}
                          >
                            {v.verse}
                          </span>
                          <span>{v.text}</span>
                        </button>
                      );
                    })
                  )}
                </div>

                {/* Verse Stepper */}
                <div className="flex items-center justify-between gap-2 border-t border-[#232830] bg-[#111419] px-3 py-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleStepVerse(-1)}
                    className="flex min-h-[34px] items-center gap-1 rounded-md border border-[#2C333F] bg-[#1A1E24] px-3 text-xs font-medium text-[#E2E8F0] hover:bg-[#232830]"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>Verset préc.</span>
                  </button>
                  <span className="text-[11px] text-[#64748B]">
                    Astuce : Maj+Clic pour sélectionner plusieurs versets
                  </span>
                  <button
                    type="button"
                    onClick={() => handleStepVerse(1)}
                    className="flex min-h-[34px] items-center gap-1 rounded-md border border-[#2C333F] bg-[#1A1E24] px-3 text-xs font-medium text-[#E2E8F0] hover:bg-[#232830]"
                  >
                    <span>Verset suiv.</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ) : tab === 'hymns' ? (
              /* HYMNS TAB */
              <div className="flex flex-1 flex-col min-h-0">
                {editingHymn ? (
                  <form
                    onSubmit={handleSaveHymnForm}
                    className="flex flex-1 flex-col gap-3 overflow-y-auto p-4"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-white">
                        {editingHymn.id
                          ? 'Modifier le cantique'
                          : 'Nouveau cantique'}
                      </h3>
                      <button
                        type="button"
                        onClick={() => setEditingHymn(null)}
                        className="text-xs text-[#94A3B8] hover:text-white"
                      >
                        Annuler
                      </button>
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      <input
                        type="number"
                        min={1}
                        required
                        value={editingHymn.number}
                        onChange={(e) =>
                          setEditingHymn({ ...editingHymn, number: e.target.value })
                        }
                        placeholder="N°"
                        className="min-h-[38px] rounded-md border border-[#2C333F] bg-[#0D0F12] px-3 text-xs text-white outline-none focus:border-[#3B82F6]"
                      />
                      <input
                        type="text"
                        required
                        value={editingHymn.title}
                        onChange={(e) =>
                          setEditingHymn({ ...editingHymn, title: e.target.value })
                        }
                        placeholder="Titre du cantique"
                        className="col-span-3 min-h-[38px] rounded-md border border-[#2C333F] bg-[#0D0F12] px-3 text-xs text-white outline-none focus:border-[#3B82F6]"
                      />
                    </div>
                    <input
                      type="text"
                      value={editingHymn.author}
                      onChange={(e) =>
                        setEditingHymn({ ...editingHymn, author: e.target.value })
                      }
                      placeholder="Auteur / compositeur (optionnel)"
                      className="min-h-[38px] rounded-md border border-[#2C333F] bg-[#0D0F12] px-3 text-xs text-white outline-none focus:border-[#3B82F6]"
                    />
                    <div className="flex-1 flex flex-col">
                      <label className="mb-1 text-[11px] text-[#94A3B8]">
                        Paroles (séparez chaque couplet ou refrain par une ligne vide)
                      </label>
                      <textarea
                        required
                        rows={8}
                        value={editingHymn.rawSlides}
                        onChange={(e) =>
                          setEditingHymn({
                            ...editingHymn,
                            rawSlides: e.target.value,
                          })
                        }
                        placeholder={'[Couplet 1]\nLigne 1...\nLigne 2...\n\n[Refrain]\nLigne 1...'}
                        className="flex-1 rounded-md border border-[#2C333F] bg-[#0D0F12] p-3 font-sans text-xs text-white outline-none focus:border-[#3B82F6]"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingHymn(null)}
                        className="min-h-[36px] rounded-md border border-[#2C333F] px-3 text-xs text-[#CBD5E1]"
                      >
                        Annuler
                      </button>
                      <button
                        type="submit"
                        className="min-h-[36px] rounded-md bg-[#3B82F6] px-4 text-xs font-semibold text-white hover:bg-[#2563EB]"
                      >
                        Enregistrer
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    <div className="space-y-2 border-b border-[#232830] bg-[#161A20] p-3 shrink-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="relative min-w-[160px] flex-1">
                          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
                          <input
                            type="text"
                            value={hymnSearch}
                            onChange={(e) => setHymnSearch(e.target.value)}
                            placeholder="Rechercher par numéro, titre ou paroles..."
                            className="min-h-[36px] w-full rounded-md border border-[#2C333F] bg-[#0D0F12] pl-8 pr-3 text-xs text-white placeholder:text-[#64748B] outline-none focus:border-[#3B82F6]"
                          />
                        </div>
                        <input
                          ref={hymnFileInputRef}
                          type="file"
                          multiple
                          accept=".json,.txt,.csv,.xml,.cho,.pro,.chopro,application/json,text/plain,text/csv,application/xml,text/xml"
                          onChange={(e) => void handleImportHymnsFile(e)}
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setShowBulkImport((v) => !v);
                            if (hymnCollection !== 'Tous') {
                              setImportTargetCollection(hymnCollection);
                            }
                          }}
                          className={`flex min-h-[36px] items-center gap-1 rounded-md border px-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
                            showBulkImport
                              ? 'border-[#3B82F6] bg-[#3B82F6]/20 text-white'
                              : 'border-[#2C333F] bg-[#1A1E24] text-[#CBD5E1] hover:border-[#3B82F6] hover:text-white'
                          }`}
                          title="Importer un recueil complet (.json, .txt, .csv, .xml OpenLP/OpenSong, ChordPro ou texte collé)"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          <span>Importer recueil</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleExportHymnsJson}
                          className="flex min-h-[36px] w-9 items-center justify-center rounded-md border border-[#2C333F] bg-[#1A1E24] text-[#CBD5E1] hover:border-[#3B82F6] hover:text-white"
                          title={`Exporter ${hymnCollection === 'Tous' ? 'tous les cantiques' : hymnCollection} (.json)`}
                          aria-label="Exporter les cantiques"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setEditingHymn({
                              number: String(
                                Math.max(0, ...hymns.map((h) => h.number)) + 1
                              ),
                              title: '',
                              author: '',
                              rawSlides: '[Couplet 1]\n\n\n[Refrain]\n',
                            })
                          }
                          className="flex min-h-[36px] items-center gap-1 rounded-md bg-[#3B82F6] px-3 text-xs font-semibold text-white hover:bg-[#2563EB] whitespace-nowrap"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Nouveau</span>
                        </button>
                      </div>

                      {/* Full Hymnbook Bulk Import Panel */}
                      {showBulkImport && (
                        <div className="rounded-lg border border-[#3B82F6]/40 bg-[#0D1117] p-3 space-y-2.5 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-[11px] font-bold text-white">
                                Importation complète de cantiques et recueils
                              </div>
                              <div className="text-[10px] text-[#94A3B8]">
                                Formats acceptés : <strong className="text-[#CBD5E1]">JSON, TXT, CSV, XML (OpenLP/OpenSong), ChordPro (.cho/.pro)</strong>. Sélection multiple possible. Stockage hors ligne illimité.
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setShowBulkImport(false)}
                              className="text-[#94A3B8] hover:text-white"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <label className="space-y-1">
                              <span className="text-[10px] font-semibold uppercase tracking-wide text-[#94A3B8]">
                                Recueil de destination
                              </span>
                              <select
                                value={importTargetCollection}
                                onChange={(e) => setImportTargetCollection(e.target.value)}
                                className="w-full rounded border border-[#2C333F] bg-[#14181F] px-2 py-1.5 text-[11px] text-white outline-none focus:border-[#3B82F6]"
                              >
                                {allCollections
                                  .filter((c) => c !== 'Tous')
                                  .map((c) => (
                                    <option key={c} value={c}>
                                      {c}
                                    </option>
                                  ))}
                              </select>
                            </label>
                            <label className="space-y-1">
                              <span className="text-[10px] font-semibold uppercase tracking-wide text-[#94A3B8]">
                                Ou créer un nouveau recueil
                              </span>
                              <input
                                type="text"
                                value={newCollectionName}
                                onChange={(e) => setNewCollectionName(e.target.value)}
                                placeholder="Ex. Chants de Louange 2026, Tenzi za Rohoni…"
                                className="w-full rounded border border-[#2C333F] bg-[#14181F] px-2 py-1.5 text-[11px] text-white placeholder:text-[#64748B] outline-none focus:border-[#3B82F6]"
                              />
                            </label>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <label className="flex items-center gap-1.5 text-[11px] text-[#CBD5E1] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={importReplaceMode}
                                onChange={(e) => setImportReplaceMode(e.target.checked)}
                                className="rounded border-[#2C333F]"
                              />
                              <span>Remplacer les cantiques existants de ce recueil</span>
                            </label>

                            <button
                              type="button"
                              disabled={importingHymns}
                              onClick={() => hymnFileInputRef.current?.click()}
                              className="flex items-center gap-1.5 rounded bg-[#3B82F6] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#2563EB] disabled:opacity-50"
                            >
                              {importingHymns ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Upload className="h-3.5 w-3.5" />
                              )}
                              <span>Choisir fichier(s)</span>
                            </button>
                          </div>

                          <div className="space-y-1.5 pt-1 border-t border-[#232830]">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#94A3B8]">
                              <span>
                                Ou collez un recueil complet (<code className="text-[#CBD5E1]">===</code>, <code className="text-[#CBD5E1]">---</code>, <code className="text-[#CBD5E1]">1. Titre</code>, <code className="text-[#CBD5E1]">Cantique 1</code> ou <code className="text-[#CBD5E1]">#1</code>) :
                              </span>
                              {bulkPasteText.trim() && (
                                <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-semibold text-emerald-300">
                                  {(() => {
                                    try {
                                      const count = parseBulkHymnsFile(bulkPasteText, 'recueil.txt', 1).length;
                                      return `${count} cantique${count > 1 ? 's' : ''} détecté${count > 1 ? 's' : ''}`;
                                    } catch {
                                      return 'Format en cours de lecture…';
                                    }
                                  })()}
                                </span>
                              )}
                            </div>
                            <textarea
                              rows={4}
                              value={bulkPasteText}
                              onChange={(e) => setBulkPasteText(e.target.value)}
                              placeholder={'1. À Toi la gloire\n[Couplet 1]\nÀ toi la gloire, ô Ressuscité !\n\n[Refrain]\nÀ toi la gloire !\n\n2. Grand Dieu nous te bénissons\nGrand Dieu, nous te bénissons...'}
                              className="w-full rounded border border-[#2C333F] bg-[#14181F] p-2 font-mono text-[11px] text-white placeholder:text-[#64748B] outline-none focus:border-[#3B82F6]"
                            />
                            <div className="flex justify-end">
                              <button
                                type="button"
                                disabled={!bulkPasteText.trim() || importingHymns}
                                onClick={() => void handleImportPastedHymns()}
                                className="flex items-center gap-1 rounded bg-[#16A34A] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#15803D] disabled:opacity-40"
                              >
                                <Check className="h-3 w-3" />
                                <span>Importer tous les cantiques</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Collection tabs with song counts: Chants de Victoire, Nyimbo za Mungu, Nyimbo za Wokovu + custom */}
                      <div className="flex items-center gap-1.5 overflow-x-auto pt-0.5">
                        {allCollections.map((col) => {
                          const isCustomCol = customCollections.includes(col);
                          return (
                            <div key={col} className="flex items-center shrink-0">
                              <button
                                type="button"
                                onClick={() => setHymnCollection(col)}
                                className={`rounded-md px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                                  hymnCollection === col
                                    ? 'bg-[#3B82F6] text-white'
                                    : 'bg-[#0D0F12] text-[#94A3B8] border border-[#232830] hover:text-white'
                                }`}
                              >
                                {col} <span className="opacity-75">({collectionCounts[col] || 0})</span>
                              </button>
                              {isCustomCol && hymnCollection === col && (
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteCollection(col)}
                                  className="ml-1 rounded border border-[#EF4444]/40 p-1 text-[#FCA5A5] hover:bg-[#EF4444]/20"
                                  title={`Supprimer le recueil « ${col} »`}
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                      {hymnNotice && (
                        <div className="flex items-center justify-between rounded border border-[#3B82F6]/30 bg-[#131C2B] px-2.5 py-1 text-[11px] text-[#93C5FD]">
                          <span>{hymnNotice}</span>
                          <button
                            type="button"
                            onClick={() => setHymnNotice(null)}
                            className="text-[#94A3B8] hover:text-white"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="grid flex-1 min-h-0 grid-cols-1 divide-y divide-[#232830] sm:grid-cols-12 sm:divide-x sm:divide-y-0">
                      {/* Hymn titles list */}
                      <div className="overflow-y-auto p-2 space-y-1 max-h-44 sm:col-span-5 sm:max-h-none">
                        {filteredHymns.map((h) => {
                          const active = h.id === activeHymn?.id;
                          return (
                            <div
                              key={h.id}
                              onClick={() => {
                                setSelectedHymnId(h.id);
                                setSelectedSlideIdx(0);
                              }}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  setSelectedHymnId(h.id);
                                  setSelectedSlideIdx(0);
                                }
                              }}
                              className={`group flex cursor-pointer items-center justify-between gap-2 rounded-md border px-2.5 py-2 text-xs transition-colors ${
                                active
                                  ? 'border-[#3B82F6]/70 bg-[#3B82F6]/15 text-white'
                                  : 'border-transparent text-[#CBD5E1] hover:bg-[#1C2128]'
                              }`}
                            >
                              <div className="min-w-0">
                                <span className="font-mono text-[11px] font-bold text-[#60A5FA] mr-1.5">
                                  #{h.number}
                                </span>
                                <span className="truncate font-medium">
                                  {h.title}
                                </span>
                              </div>
                              <div className="hidden items-center gap-0.5 group-hover:flex shrink-0">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setEditingHymn({
                                      id: h.id,
                                      number: String(h.number),
                                      title: h.title,
                                      author: h.author || '',
                                      rawSlides: formatHymnSlidesText(h.slides),
                                    });
                                  }}
                                  className="flex h-6 w-6 items-center justify-center rounded text-[#94A3B8] hover:text-white"
                                  title="Modifier"
                                >
                                  <Pencil className="h-3 w-3" />
                                </button>
                                {hymns.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleDeleteHymn(h.id);
                                    }}
                                    className="flex h-6 w-6 items-center justify-center rounded text-[#94A3B8] hover:text-[#F87171]"
                                    title="Supprimer"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Slides for selected hymn */}
                      <div className="flex-1 overflow-y-auto p-3 space-y-2 sm:col-span-7">
                        {activeHymn?.slides.map((s, idx) => {
                          const selected = idx === selectedSlideIdx;
                          return (
                            <button
                              key={`${activeHymn.id}-${idx}`}
                              type="button"
                              onClick={() => setSelectedSlideIdx(idx)}
                              className={`w-full rounded-lg border p-3 text-left transition-colors ${
                                selected
                                  ? 'border-[#22C55E]/70 bg-[#0F2417] text-white'
                                  : 'border-[#232830] bg-[#181C22] text-[#CBD5E1] hover:border-[#3A4352]'
                              }`}
                            >
                              <div
                                className={`text-[10px] font-bold uppercase tracking-wider mb-1 ${
                                  selected ? 'text-[#4ADE80]' : 'text-[#60A5FA]'
                                }`}
                              >
                                {s.label}
                              </div>
                              <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed">
                                {s.lines}
                              </pre>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Slide Stepper */}
                    <div className="flex items-center justify-between gap-2 border-t border-[#232830] bg-[#111419] px-3 py-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleStepSlide(-1)}
                        className="flex min-h-[34px] items-center gap-1 rounded-md border border-[#2C333F] bg-[#1A1E24] px-3 text-xs font-medium text-[#E2E8F0] hover:bg-[#232830]"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                        <span>Slide préc.</span>
                      </button>
                      <span className="font-mono text-[11px] text-[#94A3B8]">
                        {activeHymn
                          ? `${selectedSlideIdx + 1} / ${activeHymn.slides.length}`
                          : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleStepSlide(1)}
                        className="flex min-h-[34px] items-center gap-1 rounded-md border border-[#2C333F] bg-[#1A1E24] px-3 text-xs font-medium text-[#E2E8F0] hover:bg-[#232830]"
                      >
                        <span>Slide suiv.</span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : tab === 'brochures' ? (
              <MessageLibraryPanel
                author="branham"
                onSelectParagraph={handleSelectMessageParagraph}
                onPlayAudioLive={onPlayAudioLive}
                onSendAudioToRadio={onSendAudioToRadio}
              />
            ) : (
              <MessageLibraryPanel
                author="frank"
                onSelectParagraph={handleSelectMessageParagraph}
                onPlayAudioLive={onPlayAudioLive}
                onSendAudioToRadio={onSendAudioToRadio}
              />
            )}
          </div>

          {/* RIGHT: Aperçu, Styles & Approval Controls */}
          <div className="flex flex-col gap-4 bg-[#111419] p-4 lg:col-span-5 lg:overflow-y-auto">
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-[#CBD5E1]">
                  Aperçu avant passage en direct
                </span>
                {liveScripture && (
                  <span className="flex items-center gap-1.5 font-mono text-[10px] font-bold text-[#4ADE80]">
                    <span className="h-2 w-2 rounded-full bg-[#22C55E] animate-pulse" />
                    EN DIRECT : {liveScripture.title}
                  </span>
                )}
              </div>

              <div
                className="relative flex min-h-[140px] flex-col justify-center overflow-hidden rounded-xl border border-[#262B34] p-4"
                style={
                  backgroundImageUrl
                    ? {
                        backgroundImage: `linear-gradient(rgba(5,8,15,0.45), rgba(5,8,15,0.55)), url("${backgroundImageUrl}")`,
                        backgroundSize: 'cover',
                        backgroundPosition: 'center',
                      }
                    : activeBgPreset.id !== 'transparent'
                      ? { background: activeBgPreset.cssGradient }
                      : { background: '#090B0E' }
                }
              >
                {stagedOverlay ? (
                  <div
                    className={`rounded-lg border border-white/10 p-3 ${
                      layout === 'glass'
                        ? 'text-center bg-[#0B0F17]/90'
                        : 'bg-[#0A0E16]/90'
                    }`}
                    style={{
                      borderLeft:
                        layout === 'lowerThird'
                          ? `4px solid ${accentColor}`
                          : undefined,
                    }}
                  >
                    <div
                      className="text-[11px] font-bold"
                      style={{ color: accentColor }}
                    >
                      {stagedOverlay.title}
                      {stagedOverlay.subtitle
                        ? ` · ${stagedOverlay.subtitle}`
                        : ''}
                    </div>
                    <p
                      ref={previewTextRef}
                      onMouseUp={() => {
                        const sel = window.getSelection()?.toString().trim();
                        if (sel && sel.length >= 2) {
                          setHighlightText(sel);
                        }
                      }}
                      className="mt-1.5 whitespace-pre-wrap text-sm leading-snug text-white select-text cursor-text"
                      style={{
                        fontFamily:
                          fontFamily === 'Georgia'
                            ? 'Georgia, serif'
                            : `"${fontFamily}", sans-serif`,
                      }}
                      title="Sélectionnez un mot ou une phrase avec la souris pour le surligner"
                    >
                      {renderHighlightedPreview(
                        stagedOverlay.body,
                        highlightText,
                        highlightColor
                      )}
                    </p>
                  </div>
                ) : (
                  <div className="text-center text-xs text-[#64748B]">
                    Sélectionnez un verset ou un couplet à projeter
                  </div>
                )}
              </div>

              {/* Verse Highlighting Controls */}
              <div className="mt-2.5 rounded-lg border border-[#232830] bg-[#161A20] p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[#CBD5E1]">
                    <Highlighter className="h-3.5 w-3.5 text-[#FACC15]" />
                    <span>Surbrillance d’une partie du texte</span>
                  </span>
                  {highlightText && (
                    <button
                      type="button"
                      onClick={() => setHighlightText('')}
                      className="text-[10px] font-medium text-[#F87171] hover:underline"
                    >
                      Effacer
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={highlightText}
                    onChange={(e) => setHighlightText(e.target.value)}
                    placeholder="Sélectionnez dans l’aperçu ou tapez les mots…"
                    className="min-w-0 flex-1 rounded-md border border-[#2C333F] bg-[#0D0F12] px-2.5 py-1.5 text-[11px] text-white placeholder:text-[#64748B] outline-none focus:border-[#FACC15]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const sel = window.getSelection()?.toString().trim();
                      if (sel) setHighlightText(sel);
                    }}
                    className="shrink-0 rounded-md border border-[#2C333F] bg-[#1A1E24] px-2 py-1.5 text-[10px] font-semibold text-[#FDE047] hover:border-[#FACC15]"
                    title="Surligner la sélection actuelle"
                  >
                    Surligner
                  </button>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] text-[#94A3B8]">Couleur :</span>
                  {HIGHLIGHT_SWATCHES.map((sw) => (
                    <button
                      key={sw}
                      type="button"
                      onClick={() => setHighlightColor(sw)}
                      className={`h-5 w-5 rounded-full border-2 transition-transform ${
                        highlightColor === sw
                          ? 'scale-110 border-white'
                          : 'border-transparent hover:scale-105'
                      }`}
                      style={{ backgroundColor: sw }}
                      aria-label={`Couleur de surbrillance ${sw}`}
                    />
                  ))}
                  {highlightText && liveScripture && (
                    <button
                      type="button"
                      onClick={() => stagedOverlay && onGoLive(stagedOverlay)}
                      className="ml-auto rounded bg-[#22C55E]/20 px-2 py-0.5 text-[10px] font-semibold text-[#4ADE80] hover:bg-[#22C55E]/30"
                    >
                      Appliquer en direct
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Style Controls */}
            <div className="space-y-3 rounded-lg border border-[#232830] bg-[#161A20] p-3">
              <div>
                <label className="mb-1.5 block text-[11px] text-[#94A3B8]">
                  Modèle de projection ({SCRIPTURE_LAYOUTS.length} modèles)
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {SCRIPTURE_LAYOUTS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      title={item.shortDesc}
                      onClick={() => setLayout(item.id)}
                      className={`min-h-[32px] rounded-md border px-1.5 py-1 text-[10px] font-medium transition-colors ${
                        layout === item.id
                          ? 'border-[#3B82F6] bg-[#3B82F6]/20 text-white'
                          : 'border-[#2C333F] bg-[#13161B] text-[#94A3B8] hover:text-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 25+ Selectable Backgrounds Picker */}
              <div className="space-y-2 rounded-lg border border-[#232830] bg-[#0F131A] p-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-[11px] font-semibold text-[#E2E8F0]">
                    Fonds de projection ({SCRIPTURE_BACKGROUNDS.length})
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      ref={bgImageInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleUploadBgImage}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => bgImageInputRef.current?.click()}
                      className="flex items-center gap-1 rounded border border-[#2C333F] bg-[#161B24] px-2 py-0.5 text-[10px] font-semibold text-[#60A5FA] hover:border-[#3B82F6] hover:text-white"
                      title="Importer votre propre image de fond"
                    >
                      <ImagePlus className="h-3 w-3" />
                      <span>+ Image</span>
                    </button>
                    {backgroundImageUrl && (
                      <button
                        type="button"
                        onClick={() => setBackgroundImageUrl('')}
                        className="rounded border border-[#E53935]/40 bg-[#1F1214] px-1.5 py-0.5 text-[10px] text-[#FCA5A5] hover:bg-[#E53935] hover:text-white"
                        title="Retirer l’image personnalisée"
                      >
                        Retirer
                      </button>
                    )}
                  </div>
                </div>

                {/* Category chips */}
                <div className="flex flex-wrap gap-1">
                  {SCRIPTURE_BACKGROUND_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setBackgroundCategory(cat.id)}
                      className={`rounded-md px-2 py-0.5 text-[10px] font-medium transition-colors ${
                        backgroundCategory === cat.id
                          ? 'bg-[#3B82F6] text-white'
                          : 'bg-[#161A20] text-[#94A3B8] hover:text-white'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                {/* Swatch Grid */}
                <div className="grid max-h-[140px] grid-cols-5 gap-1.5 overflow-y-auto pr-1">
                  {filteredBackgrounds.map((bg) => {
                    const isSelected = !backgroundImageUrl && backgroundId === bg.id;
                    return (
                      <button
                        key={bg.id}
                        type="button"
                        onClick={() => {
                          setBackgroundImageUrl('');
                          setBackgroundId(bg.id);
                          if (bg.id !== 'transparent' && bg.accentSuggestion) {
                            setAccentColor(bg.accentSuggestion);
                          }
                        }}
                        title={bg.label}
                        className={`group relative h-9 w-full overflow-hidden rounded-md border-2 transition-all ${
                          isSelected
                            ? 'border-white ring-1 ring-[#3B82F6]'
                            : 'border-[#2C333F] hover:border-[#64748B]'
                        }`}
                        style={{ background: bg.cssGradient }}
                      >
                        <span className="sr-only">{bg.label}</span>
                        <span className="absolute inset-x-0 bottom-0 truncate bg-black/55 px-1 py-0.5 text-[8px] font-medium text-white/90">
                          {bg.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[11px] text-[#94A3B8]">
                    Police
                  </label>
                  <select
                    value={fontFamily}
                    onChange={(e) =>
                      setFontFamily(e.target.value as TextFontFamily)
                    }
                    className="min-h-[34px] w-full rounded-md border border-[#2C333F] bg-[#0D0F12] px-2 text-xs text-white outline-none"
                  >
                    <option value="Manrope">Manrope</option>
                    <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
                    <option value="Georgia">Georgia (Classique)</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] text-[#94A3B8]">
                    Accent
                  </label>
                  <div className="flex items-center gap-1.5 pt-1">
                    {ACCENT_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setAccentColor(hex)}
                        className={`h-6 w-6 rounded-full border-2 ${
                          accentColor === hex ? 'border-white' : 'border-transparent'
                        }`}
                        style={{ backgroundColor: hex }}
                        aria-label={`Couleur ${hex}`}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[11px] text-[#94A3B8]">
                    Taille ({fontSize}px)
                  </label>
                  <input
                    type="range"
                    min={18}
                    max={88}
                    value={fontSize}
                    onChange={(e) => setFontSize(Number(e.target.value))}
                    className="studio-slider w-full"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-[#94A3B8]">
                    Opacité fond ({Math.round(bgOpacity * 100)}%)
                  </label>
                  <input
                    type="range"
                    min={0.15}
                    max={1}
                    step={0.05}
                    value={bgOpacity}
                    onChange={(e) => setBgOpacity(Number(e.target.value))}
                    className="studio-slider w-full"
                  />
                </div>
              </div>

              {/* Manual resize, position & 4-side crop */}
              <div className="rounded-lg border border-[#232830] bg-[#0F131A] p-2.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-1.5 text-[11px] font-semibold text-[#E2E8F0] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useCustomRect}
                      onChange={(e) => setUseCustomRect(e.target.checked)}
                      className="rounded border-[#2C333F] accent-[#3B82F6]"
                    />
                    <span>Réajuster la Bible / Cantique</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setRectX(0.06);
                      setRectY(0.62);
                      setRectW(0.88);
                      setRectH(0.30);
                      setCropTop(0);
                      setCropRight(0);
                      setCropBottom(0);
                      setCropLeft(0);
                    }}
                    className="text-[10px] text-[#60A5FA] hover:underline"
                  >
                    Réinitialiser
                  </button>
                </div>

                {/* Quick position & size presets */}
                <div className="flex flex-wrap gap-1">
                  {[
                    { label: 'Bas', x: 0.04, y: 0.66, w: 0.92, h: 0.28 },
                    { label: 'Haut', x: 0.04, y: 0.05, w: 0.92, h: 0.26 },
                    { label: 'Centre', x: 0.10, y: 0.25, w: 0.80, h: 0.50 },
                    { label: 'Col. G', x: 0.03, y: 0.08, w: 0.42, h: 0.84 },
                    { label: 'Col. D', x: 0.55, y: 0.08, w: 0.42, h: 0.84 },
                    { label: 'Plein', x: 0.0, y: 0.0, w: 1.0, h: 1.0 },
                  ].map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => {
                        setUseCustomRect(true);
                        setRectX(p.x);
                        setRectY(p.y);
                        setRectW(p.w);
                        setRectH(p.h);
                      }}
                      className="rounded border border-[#2C333F] bg-[#161B24] px-2 py-0.5 text-[10px] font-medium text-[#CBD5E1] hover:border-[#3B82F6] hover:text-white"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                {useCustomRect && (
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[10px] text-[#94A3B8]">
                    <div>
                      <div className="flex justify-between">
                        <span>Position X</span>
                        <span className="font-mono text-white">{Math.round(rectX * 100)}%</span>
                      </div>
                      <input type="range" min={0} max={0.85} step={0.01} value={rectX} onChange={(e) => setRectX(Number(e.target.value))} className="studio-slider w-full" />
                    </div>
                    <div>
                      <div className="flex justify-between">
                        <span>Position Y</span>
                        <span className="font-mono text-white">{Math.round(rectY * 100)}%</span>
                      </div>
                      <input type="range" min={0} max={0.88} step={0.01} value={rectY} onChange={(e) => setRectY(Number(e.target.value))} className="studio-slider w-full" />
                    </div>
                    <div>
                      <div className="flex justify-between">
                        <span>Largeur</span>
                        <span className="font-mono text-white">{Math.round(rectW * 100)}%</span>
                      </div>
                      <input type="range" min={0.15} max={1} step={0.01} value={rectW} onChange={(e) => setRectW(Number(e.target.value))} className="studio-slider w-full" />
                    </div>
                    <div>
                      <div className="flex justify-between">
                        <span>Hauteur</span>
                        <span className="font-mono text-white">{Math.round(rectH * 100)}%</span>
                      </div>
                      <input type="range" min={0.1} max={1} step={0.01} value={rectH} onChange={(e) => setRectH(Number(e.target.value))} className="studio-slider w-full" />
                    </div>
                  </div>
                )}

                {/* 4-side crop controls */}
                <div className="border-t border-[#232830] pt-2 space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] font-semibold text-[#CBD5E1]">
                    <span>Recadrage (Rogner les bords)</span>
                    {(cropTop > 0 || cropRight > 0 || cropBottom > 0 || cropLeft > 0) && (
                      <button
                        type="button"
                        onClick={() => {
                          setCropTop(0);
                          setCropRight(0);
                          setCropBottom(0);
                          setCropLeft(0);
                        }}
                        className="text-[10px] font-normal text-[#60A5FA] hover:underline"
                      >
                        Annuler
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[10px] text-[#94A3B8]">
                    <div>
                      <div className="flex justify-between">
                        <span>Haut</span>
                        <span className="font-mono text-white">{Math.round(cropTop * 100)}%</span>
                      </div>
                      <input type="range" min={0} max={0.45} step={0.01} value={cropTop} onChange={(e) => setCropTop(Number(e.target.value))} className="studio-slider w-full" />
                    </div>
                    <div>
                      <div className="flex justify-between">
                        <span>Bas</span>
                        <span className="font-mono text-white">{Math.round(cropBottom * 100)}%</span>
                      </div>
                      <input type="range" min={0} max={0.45} step={0.01} value={cropBottom} onChange={(e) => setCropBottom(Number(e.target.value))} className="studio-slider w-full" />
                    </div>
                    <div>
                      <div className="flex justify-between">
                        <span>Gauche</span>
                        <span className="font-mono text-white">{Math.round(cropLeft * 100)}%</span>
                      </div>
                      <input type="range" min={0} max={0.45} step={0.01} value={cropLeft} onChange={(e) => setCropLeft(Number(e.target.value))} className="studio-slider w-full" />
                    </div>
                    <div>
                      <div className="flex justify-between">
                        <span>Droite</span>
                        <span className="font-mono text-white">{Math.round(cropRight * 100)}%</span>
                      </div>
                      <input type="range" min={0} max={0.45} step={0.01} value={cropRight} onChange={(e) => setCropRight(Number(e.target.value))} className="studio-slider w-full" />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Action Buttons (Strict Preview-first — only main Transition sends to Direct) */}
            <div className="mt-auto space-y-2">
              <button
                type="button"
                disabled={!stagedOverlay}
                onClick={handleGoLiveConfirmed}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#3B82F6] text-sm font-semibold text-white transition-colors hover:bg-[#2563EB] disabled:opacity-50"
              >
                <Radio className="h-4 w-4" />
                <span>Valider en aperçu (attente Transition)</span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={!stagedOverlay}
                  onClick={() => stagedOverlay && onSetPreview(stagedOverlay)}
                  className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-[#2C333F] bg-[#1A1E24] text-xs font-medium text-[#E2E8F0] hover:bg-[#232830] disabled:opacity-50"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Mettre à jour l’aperçu</span>
                </button>
                <button
                  type="button"
                  disabled={!liveScripture}
                  onClick={onClearLive}
                  className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-[#E53935]/50 bg-[#1F1214] text-xs font-medium text-[#FCA5A5] hover:bg-[#E53935] hover:text-white disabled:cursor-not-allowed disabled:border-[#262B34] disabled:bg-[#171B21] disabled:text-[#64748B]"
                >
                  <EyeOff className="h-3.5 w-3.5" />
                  <span>Retirer du direct</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

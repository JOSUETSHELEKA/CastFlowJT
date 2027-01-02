import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ExternalLink,
  FileAudio,
  FileText,
  FolderOpen,
  Link2,
  Loader2,
  Pause,
  Play,
  Plus,
  Radio,
  Search,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import {
  BRANHAM_FR_PORTAL_URL,
  BRANHAM_OFFICIAL_ARCHIVE_URL,
  DEFAULT_BRANHAM_CATALOG,
  DEFAULT_FRANK_CATALOG,
  FRANK_OFFICIAL_ARCHIVE_URL,
  MessageAudioOverride,
  MessageAuthor,
  MessageDocument,
  deleteImportedMessageDoc,
  deleteMessageAudioBlob,
  deleteMessageAudioOverride,
  loadImportedMessageDocs,
  loadMessageAudioBlob,
  loadMessageAudioOverrides,
  parseMessageImportFile,
  saveImportedMessageDocs,
  saveMessageAudioBlob,
  saveMessageAudioOverride,
  splitTextIntoParagraphs,
} from '../data/messageLibrary';

interface MessageLibraryPanelProps {
  author: MessageAuthor;
  onSelectParagraph: (doc: MessageDocument, paragraphIdx: number) => void;
  onPlayAudioLive?: (
    title: string,
    audioUrl: string,
    artist: string
  ) => void;
  onSendAudioToRadio?: (
    title: string,
    audioUrl: string,
    artist: string,
    audioBlob?: Blob | null
  ) => void;
}

function formatClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const s = Math.floor(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  return `${m}:${String(r).padStart(2, '0')}`;
}

export const MessageLibraryPanel: React.FC<MessageLibraryPanelProps> = ({
  author,
  onSelectParagraph,
  onPlayAudioLive,
  onSendAudioToRadio,
}) => {
  const [importedDocs, setImportedDocs] = useState<MessageDocument[]>([]);
  const [audioOverrides, setAudioOverrides] = useState<
    Record<string, MessageAudioOverride>
  >({});
  const [search, setSearch] = useState('');
  const [yearFilter, setYearFilter] = useState<string>('all');
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [selectedParaIdx, setSelectedParaIdx] = useState<number>(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  // Paste text state
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteTitle, setPasteTitle] = useState('');
  const [pasteCode, setPasteCode] = useState('');
  const [pasteYear, setPasteYear] = useState('');
  const [pasteText, setPasteText] = useState('');

  // Audio attach / preview player state
  const [showAudioUrlForm, setShowAudioUrlForm] = useState(false);
  const [audioUrlInput, setAudioUrlInput] = useState('');
  const [resolvedAudioUrl, setResolvedAudioUrl] = useState<string | null>(null);
  const [resolvedAudioBlob, setResolvedAudioBlob] = useState<Blob | null>(null);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [audioTime, setAudioTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [savingAudio, setSavingAudio] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const audioFileInputRef = useRef<HTMLInputElement | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const activeObjectUrlRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.all([loadImportedMessageDocs(), loadMessageAudioOverrides()]).then(
      ([docs, overrides]) => {
        if (!active) return;
        setImportedDocs(docs);
        setAudioOverrides(overrides);
      }
    );
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setYearFilter('all');
    setSearch('');
    setSelectedDocId(null);
    setSelectedParaIdx(0);
    setNotice(null);
    setShowAudioUrlForm(false);
    setAudioPlaying(false);
  }, [author]);

  const allDocs = useMemo(() => {
    const base =
      author === 'branham' ? DEFAULT_BRANHAM_CATALOG : DEFAULT_FRANK_CATALOG;
    const custom = importedDocs.filter((d) => d.author === author);
    return [...custom, ...base].map((doc) => {
      const ov = audioOverrides[doc.id];
      if (!ov) return doc;
      return {
        ...doc,
        audioUrl: ov.audioUrl ?? doc.audioUrl,
        audioFileName: ov.audioFileName ?? doc.audioFileName,
        audioMediaKey: ov.audioMediaKey ?? doc.audioMediaKey,
      };
    });
  }, [author, importedDocs, audioOverrides]);

  const availableYears = useMemo(
    () => Array.from(new Set(allDocs.map((d) => d.year))).sort((a, b) => a - b),
    [allDocs]
  );

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allDocs.filter((doc) => {
      if (yearFilter !== 'all' && String(doc.year) !== yearFilter) return false;
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.code.toLowerCase().includes(q) ||
        String(doc.year).includes(q) ||
        doc.seriesOrLocation.toLowerCase().includes(q) ||
        doc.paragraphs.some((p) => p.toLowerCase().includes(q))
      );
    });
  }, [allDocs, search, yearFilter]);

  const selectedDoc = useMemo(() => {
    if (selectedDocId) {
      const hit = allDocs.find((d) => d.id === selectedDocId);
      if (hit) return hit;
    }
    return filteredDocs[0] || allDocs[0] || null;
  }, [allDocs, filteredDocs, selectedDocId]);

  const audioCount = useMemo(
    () =>
      allDocs.filter((d) => Boolean(d.audioMediaKey || d.audioUrl)).length,
    [allDocs]
  );

  // Resolve active document audio URL (from IndexedDB blob or direct HTTP URL)
  useEffect(() => {
    let cancelled = false;
    setAudioPlaying(false);
    setAudioTime(0);
    setAudioDuration(0);
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
    }
    if (activeObjectUrlRef.current) {
      URL.revokeObjectURL(activeObjectUrlRef.current);
      activeObjectUrlRef.current = null;
    }
    setResolvedAudioUrl(null);
    setResolvedAudioBlob(null);

    if (!selectedDoc) return;
    if (selectedDoc.audioMediaKey) {
      void loadMessageAudioBlob(selectedDoc.audioMediaKey).then((blob) => {
        if (cancelled || !blob) return;
        const url = URL.createObjectURL(blob);
        activeObjectUrlRef.current = url;
        setResolvedAudioBlob(blob);
        setResolvedAudioUrl(url);
      });
    } else if (selectedDoc.audioUrl) {
      setResolvedAudioUrl(selectedDoc.audioUrl);
    }

    return () => {
      cancelled = true;
    };
  }, [selectedDoc?.id, selectedDoc?.audioMediaKey, selectedDoc?.audioUrl]);

  useEffect(() => {
    return () => {
      if (activeObjectUrlRef.current) {
        URL.revokeObjectURL(activeObjectUrlRef.current);
        activeObjectUrlRef.current = null;
      }
    };
  }, []);

  const readFileSmartText = async (file: File): Promise<string> => {
    const buffer = await file.arrayBuffer();
    const utf8 = new TextDecoder('utf-8').decode(buffer);
    if (utf8.includes('\uFFFD')) {
      try {
        return new TextDecoder('windows-1252').decode(buffer);
      } catch {
        return utf8;
      }
    }
    return utf8;
  };

  const handleImportFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFiles = Array.from(e.target.files || []);
    e.target.value = '';
    const files = rawFiles.filter((f) =>
      /\.(txt|md|json|html?|text)$/i.test(f.name)
    );
    if (files.length === 0) {
      if (rawFiles.length > 0) {
        setNotice(
          'Aucun fichier texte exploitable (.txt, .md, .html, .json) trouvé dans cette sélection.'
        );
      }
      return;
    }

    setImporting(true);
    setNotice(null);
    try {
      const added: MessageDocument[] = [];
      let totalParas = 0;
      for (const file of files) {
        const raw = await readFileSmartText(file);
        const parsed = parseMessageImportFile(raw, file.name, author);
        for (const doc of parsed) {
          totalParas += doc.paragraphs.length;
        }
        added.push(...parsed);
      }
      if (added.length === 0) {
        setNotice(
          'Aucun texte exploitable détecté. Formats acceptés : .txt, .md, .html, .json.'
        );
        return;
      }
      await saveImportedMessageDocs(added);
      setImportedDocs((prev) => [...added, ...prev]);
      setSelectedDocId(added[0].id);
      setSelectedParaIdx(0);
      if (added[0].paragraphs.length > 0) {
        onSelectParagraph(added[0], 0);
      }
      setNotice(
        `${added.length} document${added.length > 1 ? 's' : ''} (${totalParas} paragraphes) enregistré${added.length > 1 ? 's' : ''} hors ligne.`
      );
    } catch {
      setNotice('Erreur lors de l’importation des fichiers.');
    } finally {
      setImporting(false);
    }
  };

  const handleSavePastedDoc = async () => {
    const cleanTitle = pasteTitle.trim();
    const paragraphs = splitTextIntoParagraphs(pasteText);
    if (!cleanTitle || paragraphs.length === 0) {
      setNotice('Renseignez un titre et collez le texte complet.');
      return;
    }
    const yearNum =
      parseInt(pasteYear.trim(), 10) ||
      (author === 'branham' ? 1963 : new Date().getFullYear());
    const doc: MessageDocument = {
      id: `msg-paste-${author}-${Date.now()}`,
      author,
      code: pasteCode.trim() || String(yearNum),
      year: yearNum,
      title: cleanTitle,
      seriesOrLocation:
        author === 'branham'
          ? 'Brochure ajoutée hors ligne'
          : 'Lettre circulaire ajoutée hors ligne',
      officialUrl:
        author === 'branham'
          ? BRANHAM_OFFICIAL_ARCHIVE_URL
          : FRANK_OFFICIAL_ARCHIVE_URL,
      paragraphs,
      imported: true,
    };
    await saveImportedMessageDocs([doc]);
    setImportedDocs((prev) => [doc, ...prev]);
    setSelectedDocId(doc.id);
    setSelectedParaIdx(0);
    onSelectParagraph(doc, 0);
    setPasteTitle('');
    setPasteCode('');
    setPasteYear('');
    setPasteText('');
    setShowPasteBox(false);
    setNotice(
      `« ${doc.title} » enregistré hors ligne (${doc.paragraphs.length} paragraphes).`
    );
  };

  const handleDeleteDoc = async (doc: MessageDocument) => {
    if (!doc.imported) return;
    await deleteImportedMessageDoc(doc.id);
    if (doc.audioMediaKey) {
      await deleteMessageAudioBlob(doc.audioMediaKey);
    }
    await deleteMessageAudioOverride(doc.id);
    setImportedDocs((prev) => prev.filter((d) => d.id !== doc.id));
    setAudioOverrides((prev) => {
      const next = { ...prev };
      delete next[doc.id];
      return next;
    });
    if (selectedDocId === doc.id) {
      setSelectedDocId(null);
      setSelectedParaIdx(0);
    }
    setNotice(`« ${doc.title} » retiré.`);
  };

  const handleAttachAudioFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !selectedDoc) return;

    setSavingAudio(true);
    setNotice(null);
    try {
      const mediaKey = `msg-audio-${selectedDoc.id}`;
      const ok = await saveMessageAudioBlob(mediaKey, file);
      if (!ok) {
        setNotice('Impossible de sauvegarder ce fichier audio dans le navigateur.');
        return;
      }
      const override: MessageAudioOverride = {
        docId: selectedDoc.id,
        audioMediaKey: mediaKey,
        audioFileName: file.name,
        audioUrl: undefined,
        updatedAt: Date.now(),
      };
      await saveMessageAudioOverride(override);
      setAudioOverrides((prev) => ({ ...prev, [selectedDoc.id]: override }));
      setNotice(`Audio « ${file.name} » attaché hors ligne à « ${selectedDoc.title} ».`);
    } catch {
      setNotice('Erreur lors de l’enregistrement du fichier audio.');
    } finally {
      setSavingAudio(false);
    }
  };

  const handleAttachAudioUrl = async () => {
    if (!selectedDoc) return;
    const clean = audioUrlInput.trim();
    if (!/^https?:\/\//i.test(clean)) {
      setNotice('Veuillez entrer un lien audio http(s):// valide (ex. MP3).');
      return;
    }
    setSavingAudio(true);
    try {
      if (selectedDoc.audioMediaKey) {
        await deleteMessageAudioBlob(selectedDoc.audioMediaKey);
      }
      const override: MessageAudioOverride = {
        docId: selectedDoc.id,
        audioUrl: clean,
        audioFileName: clean.split('/').pop()?.split('?')[0] || 'Audio externe',
        audioMediaKey: undefined,
        updatedAt: Date.now(),
      };
      await saveMessageAudioOverride(override);
      setAudioOverrides((prev) => ({ ...prev, [selectedDoc.id]: override }));
      setAudioUrlInput('');
      setShowAudioUrlForm(false);
      setNotice(`Lien audio attaché à « ${selectedDoc.title} ».`);
    } finally {
      setSavingAudio(false);
    }
  };

  const handleRemoveAudio = async () => {
    if (!selectedDoc) return;
    if (selectedDoc.audioMediaKey) {
      await deleteMessageAudioBlob(selectedDoc.audioMediaKey);
    }
    await deleteMessageAudioOverride(selectedDoc.id);
    setAudioOverrides((prev) => {
      const next = { ...prev };
      delete next[selectedDoc.id];
      return next;
    });
    if (selectedDoc.imported) {
      const updated = {
        ...selectedDoc,
        audioUrl: undefined,
        audioFileName: undefined,
        audioMediaKey: undefined,
      };
      await saveImportedMessageDocs([updated]);
      setImportedDocs((prev) =>
        prev.map((d) => (d.id === updated.id ? updated : d))
      );
    }
    setAudioPlaying(false);
    setNotice('Audio retiré de ce document.');
  };

  const toggleAudioPreview = () => {
    const el = previewAudioRef.current;
    if (!el || !resolvedAudioUrl) return;
    if (audioPlaying) {
      el.pause();
    } else {
      void el.play().catch(() => {
        setNotice('Lecture impossible. Vérifiez le format audio ou le lien.');
      });
    }
  };

  const authorDisplay =
    author === 'branham' ? 'Fr. William M. Branham' : 'Fr. Ewald Frank';

  return (
    <div className="flex flex-1 min-h-0 flex-col">
      {/* Toolbar */}
      <div className="space-y-2 border-b border-[#232830] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-bold text-white">
              {author === 'branham'
                ? 'Brochures — Fr. William M. Branham (1947–1965)'
                : 'Lettres circulaires — Fr. Ewald Frank (Krefeld)'}
            </div>
            <div className="text-[10px] text-[#94A3B8]">
              {allDocs.length} titres · {audioCount} audio{audioCount > 1 ? 's' : ''} attaché{audioCount > 1 ? 's' : ''} (hors ligne)
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={importing}
              className="inline-flex min-h-[30px] items-center gap-1 rounded-md bg-[#2563EB] px-2.5 text-[11px] font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50"
              title="Importer un ou plusieurs fichiers (.txt, .md, .html, .json)"
            >
              {importing ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Upload className="h-3 w-3" />
              )}
              <span>Importer textes</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".txt,.md,.json,.html,.htm,text/plain,text/html,application/json"
              className="hidden"
              onChange={(e) => void handleImportFiles(e)}
            />
            <button
              type="button"
              onClick={() => folderInputRef.current?.click()}
              disabled={importing}
              className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-[#3B82F6]/60 bg-[#1E3A8A]/35 px-2.5 text-[11px] font-semibold text-[#BFDBFE] hover:bg-[#2563EB] hover:text-white disabled:opacity-50"
              title="Importer tout un dossier de brochures / lettres (tous les paragraphes hors ligne)"
            >
              <FolderOpen className="h-3 w-3" />
              <span>Dossier complet</span>
            </button>
            <input
              ref={folderInputRef}
              type="file"
              multiple
              {...({ webkitdirectory: '', directory: '' } as React.InputHTMLAttributes<HTMLInputElement>)}
              className="hidden"
              onChange={(e) => void handleImportFiles(e)}
            />
            <button
              type="button"
              onClick={() => setShowPasteBox((v) => !v)}
              className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-[#2C333F] bg-[#181C22] px-2.5 text-[11px] font-medium text-[#CBD5E1] hover:text-white"
            >
              <Plus className="h-3 w-3" />
              <span>Coller</span>
            </button>
          </div>
        </div>

        {/* Search + Year filter */}
        <div className="flex flex-wrap gap-2">
          <div className="relative min-w-[160px] flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                author === 'branham'
                  ? 'Rechercher une brochure, code (63-0318), mot…'
                  : 'Rechercher une lettre, année, mot…'
              }
              className="h-8 w-full rounded-md border border-[#2C333F] bg-[#0D0F12] pl-8 pr-3 text-xs text-white placeholder:text-[#64748B] outline-none focus:border-[#3B82F6]"
            />
          </div>
          <select
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="h-8 rounded-md border border-[#2C333F] bg-[#0D0F12] px-2 text-xs text-white outline-none focus:border-[#3B82F6]"
          >
            <option value="all">Toutes années</option>
            {availableYears.map((y) => (
              <option key={y} value={String(y)}>
                {y}
              </option>
            ))}
          </select>
        </div>

        {/* Official portal links */}
        <div className="flex flex-wrap items-center gap-2 text-[10px]">
          {author === 'branham' ? (
            <>
              <a
                href={BRANHAM_OFFICIAL_ARCHIVE_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded border border-[#2C333F] bg-[#161B24] px-2 py-0.5 text-[#93C5FD] hover:border-[#3B82F6]"
              >
                <ExternalLink className="h-2.5 w-2.5" /> branham.org (Textes &amp; Audio)
              </a>
              <a
                href={BRANHAM_FR_PORTAL_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded border border-[#2C333F] bg-[#161B24] px-2 py-0.5 text-[#93C5FD] hover:border-[#3B82F6]"
              >
                <ExternalLink className="h-2.5 w-2.5" /> branham.fr
              </a>
            </>
          ) : (
            <a
              href={FRANK_OFFICIAL_ARCHIVE_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded border border-[#2C333F] bg-[#161B24] px-2 py-0.5 text-[#93C5FD] hover:border-[#3B82F6]"
            >
              <ExternalLink className="h-2.5 w-2.5" /> freie-volksmission.de (Krefeld)
            </a>
          )}
        </div>

        {notice && (
          <div className="rounded-md border border-[#3B82F6]/35 bg-[#122038] px-2.5 py-1.5 text-[11px] text-[#BFDBFE]">
            {notice}
          </div>
        )}

        {showPasteBox && (
          <div className="space-y-1.5 rounded-lg border border-[#2C333F] bg-[#0B0E13] p-2.5">
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
              <input
                type="text"
                value={pasteTitle}
                onChange={(e) => setPasteTitle(e.target.value)}
                placeholder="Titre complet"
                className="sm:col-span-2 rounded border border-[#2C333F] bg-[#13161B] px-2 py-1 text-xs text-white outline-none focus:border-[#3B82F6]"
              />
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  value={pasteCode}
                  onChange={(e) => setPasteCode(e.target.value)}
                  placeholder="Code"
                  className="rounded border border-[#2C333F] bg-[#13161B] px-2 py-1 text-xs text-white outline-none"
                />
                <input
                  type="number"
                  value={pasteYear}
                  onChange={(e) => setPasteYear(e.target.value)}
                  placeholder="Année"
                  className="rounded border border-[#2C333F] bg-[#13161B] px-2 py-1 text-xs text-white outline-none"
                />
              </div>
            </div>
            <textarea
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              rows={3}
              placeholder="Collez ici le texte complet de la brochure ou lettre circulaire..."
              className="w-full rounded border border-[#2C333F] bg-[#13161B] p-2 text-xs text-white outline-none focus:border-[#3B82F6]"
            />
            <div className="flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setShowPasteBox(false)}
                className="rounded border border-[#2C333F] px-2.5 py-1 text-[11px] text-[#94A3B8] hover:text-white"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => void handleSavePastedDoc()}
                className="rounded bg-[#22C55E] px-3 py-1 text-[11px] font-bold text-black hover:bg-[#16A34A]"
              >
                Enregistrer
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Split List + Reader/Audio */}
      <div className="grid flex-1 min-h-0 grid-cols-1 divide-y divide-[#232830] sm:grid-cols-12 sm:divide-x sm:divide-y-0 overflow-hidden">
        {/* Document List */}
        <div className="max-h-48 sm:max-h-none overflow-y-auto sm:col-span-5 divide-y divide-[#1D222B]">
          {filteredDocs.map((doc) => {
            const active = selectedDoc?.id === doc.id;
            const hasAudio = Boolean(doc.audioMediaKey || doc.audioUrl);
            return (
              <button
                key={doc.id}
                type="button"
                onClick={() => {
                  setSelectedDocId(doc.id);
                  setSelectedParaIdx(0);
                  if (doc.paragraphs.length > 0) {
                    onSelectParagraph(doc, 0);
                  }
                }}
                className={`flex w-full items-start justify-between gap-2 px-3 py-2 text-left transition-colors ${
                  active
                    ? 'bg-[#1A2639] text-white'
                    : 'text-[#CBD5E1] hover:bg-[#161A20]'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-[10px]">
                    <span className="font-mono font-semibold text-[#60A5FA]">
                      {doc.code}
                    </span>
                    <span className="text-[#64748B]">· {doc.year}</span>
                    {doc.imported && (
                      <span className="rounded bg-[#14532D]/60 px-1 text-[9px] text-[#86EFAC]">
                        Local
                      </span>
                    )}
                    {hasAudio && (
                      <span
                        className="inline-flex items-center gap-0.5 rounded bg-pink-500/20 px-1 text-[9px] text-pink-300"
                        title="Audio attaché"
                      >
                        <Volume2 className="h-2.5 w-2.5" /> MP3
                      </span>
                    )}
                  </div>
                  <div className="truncate text-xs font-medium mt-0.5">
                    {doc.title}
                  </div>
                </div>
                {doc.imported && (
                  <span
                    role="button"
                    tabIndex={0}
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleDeleteDoc(doc);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.stopPropagation();
                        void handleDeleteDoc(doc);
                      }
                    }}
                    className="mt-0.5 rounded p-1 text-[#64748B] hover:bg-[#450A0A]/60 hover:text-[#FCA5A5]"
                    title="Supprimer ce document"
                  >
                    <Trash2 className="h-3 w-3" />
                  </span>
                )}
              </button>
            );
          })}
          {filteredDocs.length === 0 && (
            <div className="p-4 text-center text-xs text-[#64748B]">
              Aucun titre trouvé.
            </div>
          )}
        </div>

        {/* Selected Doc Audio + Paragraphs */}
        <div className="flex flex-1 min-h-0 flex-col sm:col-span-7 overflow-hidden">
          {selectedDoc ? (
            <>
              {/* Audio Player & Attachment Section */}
              <div className="border-b border-[#232830] bg-[#10141C] p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#F8FAFC] min-w-0">
                    <FileAudio className="h-3.5 w-3.5 shrink-0 text-pink-400" />
                    <span className="truncate">
                      Audio : {selectedDoc.audioFileName || 'Aucun audio attaché'}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      disabled={savingAudio}
                      onClick={() => audioFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1 rounded border border-pink-500/40 bg-pink-500/15 px-2 py-1 text-[10px] font-semibold text-pink-200 hover:bg-pink-500/25 disabled:opacity-50"
                      title="Importer un fichier MP3, WAV, OGG ou M4A hors ligne"
                    >
                      <Upload className="h-2.5 w-2.5" />
                      <span>{selectedDoc.audioMediaKey ? 'Changer MP3' : 'Ajouter MP3'}</span>
                    </button>
                    <input
                      ref={audioFileInputRef}
                      type="file"
                      accept="audio/*"
                      className="hidden"
                      onChange={(e) => void handleAttachAudioFile(e)}
                    />
                    <button
                      type="button"
                      onClick={() => setShowAudioUrlForm((v) => !v)}
                      className="inline-flex items-center gap-1 rounded border border-[#2C333F] bg-[#181C22] px-2 py-1 text-[10px] font-medium text-[#CBD5E1] hover:text-white"
                      title="Associer un lien audio direct (URL MP3)"
                    >
                      <Link2 className="h-2.5 w-2.5" />
                      <span>Lien</span>
                    </button>
                    {resolvedAudioUrl && (
                      <button
                        type="button"
                        onClick={() => void handleRemoveAudio()}
                        className="rounded border border-[#7F1D1D]/50 bg-[#450A0A]/40 p-1 text-[#FCA5A5] hover:bg-[#7F1D1D]/60"
                        title="Retirer l’audio"
                      >
                        <Trash2 className="h-2.5 w-2.5" />
                      </button>
                    )}
                  </div>
                </div>

                {showAudioUrlForm && (
                  <div className="flex gap-1.5">
                    <input
                      type="url"
                      value={audioUrlInput}
                      onChange={(e) => setAudioUrlInput(e.target.value)}
                      placeholder="https://.../predication.mp3"
                      className="min-w-0 flex-1 rounded border border-[#2C333F] bg-[#0D0F12] px-2 py-1 text-[11px] text-white outline-none focus:border-pink-400"
                    />
                    <button
                      type="button"
                      onClick={() => void handleAttachAudioUrl()}
                      className="shrink-0 rounded bg-pink-600 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-pink-500"
                    >
                      OK
                    </button>
                  </div>
                )}

                {resolvedAudioUrl && (
                  <div className="space-y-2 rounded-lg border border-pink-500/25 bg-[#0B0E14] p-2">
                    <audio
                      ref={previewAudioRef}
                      src={resolvedAudioUrl}
                      onPlay={() => setAudioPlaying(true)}
                      onPause={() => setAudioPlaying(false)}
                      onEnded={() => setAudioPlaying(false)}
                      onTimeUpdate={(e) =>
                        setAudioTime((e.currentTarget as HTMLAudioElement).currentTime)
                      }
                      onLoadedMetadata={(e) =>
                        setAudioDuration((e.currentTarget as HTMLAudioElement).duration || 0)
                      }
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={toggleAudioPreview}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-pink-600 text-white hover:bg-pink-500"
                        title={audioPlaying ? 'Pause' : 'Écouter en aperçu'}
                      >
                        {audioPlaying ? (
                          <Pause className="h-3.5 w-3.5" />
                        ) : (
                          <Play className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <input
                        type="range"
                        min={0}
                        max={audioDuration || 1}
                        step={0.5}
                        value={Math.min(audioTime, audioDuration || 1)}
                        onChange={(e) => {
                          const t = parseFloat(e.target.value);
                          setAudioTime(t);
                          if (previewAudioRef.current) {
                            previewAudioRef.current.currentTime = t;
                          }
                        }}
                        className="studio-slider flex-1"
                        aria-label="Position audio"
                      />
                      <span className="shrink-0 font-mono text-[10px] text-[#94A3B8] tabular-nums">
                        {formatClock(audioTime)} / {formatClock(audioDuration)}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {onPlayAudioLive && (
                        <button
                          type="button"
                          onClick={() =>
                            onPlayAudioLive(
                              `${selectedDoc.code} — ${selectedDoc.title}`,
                              resolvedAudioUrl,
                              authorDisplay
                            )
                          }
                          className="flex items-center justify-center gap-1.5 rounded-md bg-[#2563EB] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#1D4ED8]"
                        >
                          <Volume2 className="h-3.5 w-3.5" />
                          <span>Lancer en Direct (TV/Régie)</span>
                        </button>
                      )}
                      {onSendAudioToRadio && (
                        <button
                          type="button"
                          onClick={() =>
                            onSendAudioToRadio(
                              `${selectedDoc.code} — ${selectedDoc.title}`,
                              resolvedAudioUrl,
                              authorDisplay,
                              resolvedAudioBlob
                            )
                          }
                          className="flex items-center justify-center gap-1.5 rounded-md bg-pink-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-pink-500"
                        >
                          <Radio className="h-3.5 w-3.5" />
                          <span>Lancer sur la Radio</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Paragraphs reader */}
              <div className="flex-1 overflow-y-auto p-3 space-y-2">
                <div className="flex items-center justify-between gap-2 pb-1">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">
                      {selectedDoc.title}
                    </div>
                    <div className="text-[10px] text-[#94A3B8]">
                      {selectedDoc.code} · {selectedDoc.year} · {selectedDoc.seriesOrLocation}
                    </div>
                  </div>
                </div>

                {selectedDoc.paragraphs.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-[#2C333F] bg-[#0B0E13] p-4 text-center space-y-2">
                    <FileText className="mx-auto h-7 w-7 text-[#475569]" />
                    <p className="text-xs font-medium text-[#CBD5E1]">
                      Texte intégral non encore importé hors ligne
                    </p>
                    <p className="text-[11px] text-[#94A3B8]">
                      Importez le fichier texte (.txt/.json/.md) ou collez le contenu pour projeter les paragraphes. Vous pouvez déjà attacher son fichier audio MP3 ci-dessus pour le diffuser en direct ou sur la Radio !
                    </p>
                  </div>
                ) : (
                  selectedDoc.paragraphs.map((para, idx) => {
                    const active = idx === selectedParaIdx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setSelectedParaIdx(idx);
                          onSelectParagraph(selectedDoc, idx);
                        }}
                        className={`w-full rounded-lg border p-2.5 text-left text-xs leading-relaxed transition-colors ${
                          active
                            ? 'border-[#3B82F6] bg-[#1A2639] text-white'
                            : 'border-[#232830] bg-[#0E1116] text-[#CBD5E1] hover:border-[#3B82F6]/50 hover:text-white'
                        }`}
                      >
                        <div className="mb-1 text-[10px] font-mono font-semibold text-[#60A5FA]">
                          § {idx + 1} / {selectedDoc.paragraphs.length}
                        </div>
                        <p className="line-clamp-4">{para}</p>
                      </button>
                    );
                  })
                )}
              </div>
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center p-6 text-xs text-[#64748B]">
              Sélectionnez un titre dans la liste.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

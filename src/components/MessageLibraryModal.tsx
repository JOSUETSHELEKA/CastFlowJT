import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ExternalLink,
  Eye,
  FileText,
  Loader2,
  Mail,
  Play,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  BRANHAM_FR_PORTAL_URL,
  BRANHAM_OFFICIAL_ARCHIVE_URL,
  DEFAULT_BRANHAM_CATALOG,
  DEFAULT_FRANK_CATALOG,
  FRANK_OFFICIAL_ARCHIVE_URL,
  MessageAuthor,
  MessageDocument,
  deleteImportedMessageDoc,
  loadImportedMessageDocs,
  parseMessageImportFile,
  saveImportedMessageDocs,
  splitTextIntoParagraphs,
} from '../data/messageLibrary';

interface MessageLibraryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onProjectToPreview: (reference: string, text: string) => void;
  onProjectToLive: (reference: string, text: string) => void;
}

export const MessageLibraryModal: React.FC<MessageLibraryModalProps> = ({
  isOpen,
  onClose,
  onProjectToPreview,
  onProjectToLive,
}) => {
  const [authorTab, setAuthorTab] = useState<MessageAuthor>('branham');
  const [importedDocs, setImportedDocs] = useState<MessageDocument[]>([]);
  const [search, setSearch] = useState('');
  const [yearFilter, setYearFilter] = useState<string>('all');
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteTitle, setPasteTitle] = useState('');
  const [pasteCode, setPasteCode] = useState('');
  const [pasteYear, setPasteYear] = useState('');
  const [pasteText, setPasteText] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    void loadImportedMessageDocs().then((rows) => {
      setImportedDocs(rows);
    });
  }, [isOpen]);

  const allDocs = useMemo(() => {
    const base =
      authorTab === 'branham' ? DEFAULT_BRANHAM_CATALOG : DEFAULT_FRANK_CATALOG;
    const custom = importedDocs.filter((d) => d.author === authorTab);
    return [...custom, ...base];
  }, [authorTab, importedDocs]);

  const availableYears = useMemo(() => {
    const years = Array.from(new Set(allDocs.map((d) => d.year))).sort((a, b) => a - b);
    return years;
  }, [allDocs]);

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

  const importedCount = useMemo(
    () => importedDocs.filter((d) => d.author === authorTab).length,
    [importedDocs, authorTab]
  );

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
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    setImporting(true);
    setNotice(null);
    try {
      const added: MessageDocument[] = [];
      for (const file of files) {
        const raw = await readFileSmartText(file);
        const parsed = parseMessageImportFile(raw, file.name, authorTab);
        added.push(...parsed);
      }
      if (added.length === 0) {
        setNotice('Aucun texte exploitable détecté. Formats acceptés : .txt, .md, .json.');
        return;
      }
      await saveImportedMessageDocs(added);
      setImportedDocs((prev) => [...added, ...prev]);
      setSelectedDocId(added[0].id);
      setNotice(
        `${added.length} document${added.length > 1 ? 's' : ''} enregistré${added.length > 1 ? 's' : ''} hors ligne (${added.reduce((acc, d) => acc + d.paragraphs.length, 0)} paragraphes prêts à projeter).`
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
      (authorTab === 'branham' ? 1963 : new Date().getFullYear());
    const doc: MessageDocument = {
      id: `msg-paste-${authorTab}-${Date.now()}`,
      author: authorTab,
      code: pasteCode.trim() || String(yearNum),
      year: yearNum,
      title: cleanTitle,
      seriesOrLocation:
        authorTab === 'branham'
          ? 'Brochure ajoutée hors ligne'
          : 'Lettre circulaire ajoutée hors ligne',
      officialUrl:
        authorTab === 'branham'
          ? BRANHAM_OFFICIAL_ARCHIVE_URL
          : FRANK_OFFICIAL_ARCHIVE_URL,
      paragraphs,
      imported: true,
    };
    await saveImportedMessageDocs([doc]);
    setImportedDocs((prev) => [doc, ...prev]);
    setSelectedDocId(doc.id);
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
    setImportedDocs((prev) => prev.filter((d) => d.id !== doc.id));
    if (selectedDocId === doc.id) setSelectedDocId(null);
    setNotice(`« ${doc.title} » retiré du stockage local.`);
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-2 sm:p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-[#232830] bg-[#0F1216] text-[#F1F5F9] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#232830] bg-[#14181F] px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#2563EB]/20 text-[#60A5FA]">
              <BookOpen className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-sm sm:text-base font-bold text-white">
                Brochures &amp; Lettres circulaires (hors ligne)
              </h2>
              <p className="truncate text-[11px] text-[#94A3B8]">
                Catalogue officiel de Fr. William M. Branham (1947–1965) &amp; Lettres circulaires de Fr. Ewald Frank
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={importing}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50"
              title="Importer plusieurs brochures ou lettres complètes (.txt, .md, .json) pour lecture et projection hors ligne"
            >
              {importing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
              <span>Importer tout (.txt/.json)</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".txt,.md,.json,text/plain,application/json"
              className="hidden"
              onChange={(e) => void handleImportFiles(e)}
            />
            <button
              type="button"
              onClick={() => setShowPasteBox((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2C333F] bg-[#181C22] px-3 py-1.5 text-xs font-medium text-[#CBD5E1] hover:text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Coller un texte</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#2C333F] bg-[#181C22] text-[#94A3B8] hover:text-white"
              aria-label="Fermer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#232830] bg-[#11151B] px-4 py-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setAuthorTab('branham');
                setYearFilter('all');
                setSelectedDocId(null);
                setNotice(null);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                authorTab === 'branham'
                  ? 'bg-[#2563EB] text-white'
                  : 'bg-[#181C22] text-[#94A3B8] hover:text-white'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>Brochures Fr. W. M. Branham</span>
              <span className="rounded bg-black/25 px-1.5 py-0.5 text-[10px]">
                {DEFAULT_BRANHAM_CATALOG.length +
                  importedDocs.filter((d) => d.author === 'branham').length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthorTab('frank');
                setYearFilter('all');
                setSelectedDocId(null);
                setNotice(null);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                authorTab === 'frank'
                  ? 'bg-[#2563EB] text-white'
                  : 'bg-[#181C22] text-[#94A3B8] hover:text-white'
              }`}
            >
              <Mail className="h-3.5 w-3.5" />
              <span>Lettres circulaires Fr. Ewald Frank</span>
              <span className="rounded bg-black/25 px-1.5 py-0.5 text-[10px]">
                {DEFAULT_FRANK_CATALOG.length +
                  importedDocs.filter((d) => d.author === 'frank').length}
              </span>
            </button>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-[#94A3B8]">
            <span>{importedCount} importé{importedCount > 1 ? 's' : ''} hors ligne</span>
            <a
              href={
                authorTab === 'branham'
                  ? BRANHAM_OFFICIAL_ARCHIVE_URL
                  : FRANK_OFFICIAL_ARCHIVE_URL
              }
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded border border-[#2C333F] bg-[#181C22] px-2.5 py-1 text-[11px] font-medium text-[#93C5FD] hover:text-white"
            >
              <ExternalLink className="h-3 w-3" />
              <span>
                {authorTab === 'branham' ? 'branham.org (officiel)' : 'freie-volksmission.de'}
              </span>
            </a>
            {authorTab === 'branham' && (
              <a
                href={BRANHAM_FR_PORTAL_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden sm:inline-flex items-center gap-1 rounded border border-[#2C333F] bg-[#181C22] px-2.5 py-1 text-[11px] font-medium text-[#93C5FD] hover:text-white"
              >
                <ExternalLink className="h-3 w-3" />
                <span>branham.fr</span>
              </a>
            )}
          </div>
        </div>

        {/* Paste new brochure / letter panel */}
        {showPasteBox && (
          <div className="border-b border-[#232830] bg-[#151A22] px-4 py-3 space-y-2">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
              <input
                type="text"
                value={pasteTitle}
                onChange={(e) => setPasteTitle(e.target.value)}
                placeholder={
                  authorTab === 'branham'
                    ? 'Titre de la brochure (ex. Le Premier Sceau)'
                    : 'Titre de la lettre circulaire (ex. Janvier 2024)'
                }
                className="sm:col-span-2 rounded border border-[#2C333F] bg-[#0D1015] px-2.5 py-1.5 text-xs text-white placeholder:text-[#64748B] focus:border-[#3B82F6] focus:outline-none"
              />
              <input
                type="text"
                value={pasteCode}
                onChange={(e) => setPasteCode(e.target.value)}
                placeholder={authorTab === 'branham' ? 'Code (ex. 63-0318)' : 'Réf. (ex. LC-2024-01)'}
                className="rounded border border-[#2C333F] bg-[#0D1015] px-2.5 py-1.5 text-xs text-white placeholder:text-[#64748B] focus:border-[#3B82F6] focus:outline-none"
              />
              <input
                type="number"
                value={pasteYear}
                onChange={(e) => setPasteYear(e.target.value)}
                placeholder={authorTab === 'branham' ? 'Année (1963)' : 'Année (2024)'}
                className="rounded border border-[#2C333F] bg-[#0D1015] px-2.5 py-1.5 text-xs text-white placeholder:text-[#64748B] focus:border-[#3B82F6] focus:outline-none"
              />
            </div>
            <textarea
              rows={4}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder="Collez ici le texte intégral de la brochure ou de la lettre circulaire. Il sera découpé en paragraphes et sauvegardé hors ligne pour projection directe…"
              className="w-full rounded border border-[#2C333F] bg-[#0D1015] p-2.5 text-xs text-white placeholder:text-[#64748B] focus:border-[#3B82F6] focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPasteBox(false)}
                className="rounded border border-[#2C333F] px-3 py-1 text-xs text-[#94A3B8] hover:text-white"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => void handleSavePastedDoc()}
                className="rounded bg-[#16A34A] px-3 py-1 text-xs font-semibold text-white hover:bg-[#15803D]"
              >
                Enregistrer hors ligne
              </button>
            </div>
          </div>
        )}

        {notice && (
          <div className="border-b border-emerald-500/30 bg-emerald-950/35 px-4 py-2 text-xs text-emerald-200">
            {notice}
          </div>
        )}

        {/* Main Split Body */}
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          {/* Left: Searchable Index */}
          <div className="flex w-full md:w-[340px] lg:w-[380px] shrink-0 flex-col border-b md:border-b-0 md:border-r border-[#232830] bg-[#0D1015]">
            <div className="flex items-center gap-2 border-b border-[#232830] p-2.5">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#64748B]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Rechercher titre, code, année ou mot…"
                  className="w-full rounded-lg border border-[#2C333F] bg-[#14181F] py-1.5 pl-8 pr-2.5 text-xs text-white placeholder:text-[#64748B] focus:border-[#3B82F6] focus:outline-none"
                />
              </div>
              <select
                value={yearFilter}
                onChange={(e) => setYearFilter(e.target.value)}
                className="rounded-lg border border-[#2C333F] bg-[#14181F] px-2 py-1.5 text-xs text-[#CBD5E1] focus:border-[#3B82F6] focus:outline-none"
                aria-label="Filtrer par année"
              >
                <option value="all">Toutes</option>
                {availableYears.map((y) => (
                  <option key={y} value={String(y)}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[#1E242D]">
              {filteredDocs.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#64748B]">
                  Aucun document trouvé.
                </div>
              ) : (
                filteredDocs.map((doc) => {
                  const active = selectedDoc?.id === doc.id;
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => setSelectedDocId(doc.id)}
                      className={`w-full px-3 py-2.5 text-left transition ${
                        active
                          ? 'bg-[#1D4ED8]/20 border-l-2 border-[#3B82F6]'
                          : 'hover:bg-[#14181F]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] font-semibold text-[#60A5FA]">
                          {doc.code}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[9px] font-semibold ${
                            doc.paragraphs.length > 0
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-white/5 text-[#94A3B8]'
                          }`}
                        >
                          {doc.paragraphs.length > 0
                            ? `Hors ligne (${doc.paragraphs.length} §)`
                            : 'Catalogue'}
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs font-semibold text-white line-clamp-2">
                        {doc.title}
                      </div>
                      <div className="mt-0.5 text-[10px] text-[#64748B] truncate">
                        {doc.seriesOrLocation} · {doc.year}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right: Reader & Live Projection */}
          <div className="flex min-h-0 flex-1 flex-col bg-[#0F1216]">
            {selectedDoc ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#232830] bg-[#13171E] px-4 py-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-[#2563EB]/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#93C5FD]">
                        {selectedDoc.code}
                      </span>
                      <span className="text-[11px] text-[#94A3B8]">
                        {selectedDoc.seriesOrLocation} · {selectedDoc.year}
                      </span>
                    </div>
                    <h3 className="mt-1 truncate text-sm font-bold text-white">
                      {selectedDoc.title}
                    </h3>
                  </div>

                  <div className="flex items-center gap-2">
                    <a
                      href={selectedDoc.officialUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-[#2C333F] bg-[#181C22] px-2.5 py-1.5 text-xs font-medium text-[#93C5FD] hover:text-white"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Archive officielle</span>
                    </a>
                    {selectedDoc.imported && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteDoc(selectedDoc)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-950/30 px-2.5 py-1.5 text-xs font-medium text-red-300 hover:bg-red-950/60"
                        title="Supprimer ce fichier local"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  {selectedDoc.paragraphs.length > 0 ? (
                    selectedDoc.paragraphs.map((para, idx) => {
                      const refLabel = `${
                        selectedDoc.author === 'branham'
                          ? 'Fr. W. M. Branham'
                          : 'Fr. Ewald Frank'
                      } — ${selectedDoc.title} (${selectedDoc.code}) §${idx + 1}`;
                      return (
                        <div
                          key={`${selectedDoc.id}-p-${idx}`}
                          className="rounded-lg border border-[#232830] bg-[#14181F] p-3 hover:border-[#3B82F6]/50 transition"
                        >
                          <div className="mb-1.5 flex items-center justify-between gap-2">
                            <span className="font-mono text-[10px] font-bold text-[#60A5FA]">
                              Paragraphe #{idx + 1}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onProjectToPreview(refLabel, para)}
                                className="inline-flex items-center gap-1 rounded bg-[#2563EB]/25 px-2 py-1 text-[10px] font-semibold text-[#93C5FD] hover:bg-[#2563EB] hover:text-white transition"
                              >
                                <Eye className="h-3 w-3" />
                                <span>Aperçu</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onProjectToLive(refLabel, para)}
                                className="inline-flex items-center gap-1 rounded bg-[#E53935]/90 px-2 py-1 text-[10px] font-semibold text-white hover:bg-[#EF4444] transition"
                              >
                                <Play className="h-2.5 w-2.5 fill-current" />
                                <span>Direct</span>
                              </button>
                            </div>
                          </div>
                          <p className="text-xs sm:text-sm leading-relaxed text-[#E2E8F0]">
                            {para}
                          </p>
                        </div>
                      );
                    })
                  ) : (
                    <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-[#2C333F] bg-[#13171E]/60 p-6 text-center">
                      <FileText className="h-10 w-10 text-[#60A5FA]/70" />
                      <h4 className="mt-3 text-sm font-bold text-white">
                        Texte complet prêt à être importé hors ligne
                      </h4>
                      <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[#94A3B8]">
                        Pour respecter les droits d’auteur et garantir l’authenticité intégrale des textes, importez vos fichiers{' '}
                        <strong className="text-[#CBD5E1]">.txt / .md / .json</strong> officiels (vous pouvez sélectionner toute une collection d’un seul coup) ou collez le texte depuis l’archive officielle.
                      </p>
                      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          <span>Importer des fichiers</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPasteTitle(selectedDoc.title);
                            setPasteCode(selectedDoc.code);
                            setPasteYear(String(selectedDoc.year));
                            setShowPasteBox(true);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#2C333F] bg-[#181C22] px-3.5 py-2 text-xs font-medium text-[#CBD5E1] hover:text-white"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Coller ce texte</span>
                        </button>
                        <a
                          href={selectedDoc.officialUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#2C333F] bg-[#181C22] px-3.5 py-2 text-xs font-medium text-[#93C5FD] hover:text-white"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>Ouvrir l’archive officielle</span>
                        </a>
                      </div>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="flex flex-1 items-center justify-center text-xs text-[#64748B]">
                Sélectionnez une brochure ou une lettre circulaire.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

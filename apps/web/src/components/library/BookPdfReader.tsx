import * as React from 'react';
import { VFBadge, VFButton, cn } from '@vidyafloww/ui';
import {
  Bookmark,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Columns2,
  ExternalLink,
  FileText,
  Minus,
  Plus,
  X,
} from 'lucide-react';

export interface ReaderBookItem {
  title: string;
  author?: string;
  category?: string;
  code?: string;
  pdfUrl?: string;
  coverUrl?: string;
  summary?: string;
}

interface BookPdfReaderProps {
  book: ReaderBookItem | null;
  isHindi: boolean;
  onClose: () => void;
}

type ReaderTheme = 'light' | 'sepia' | 'night';

interface BookPage {
  label: string;
  heading: string;
  body: string;
  isTitlePage?: boolean;
  isBackCover?: boolean;
}

const COVER_STYLES = [
  { bg: 'from-slate-800 via-slate-900 to-slate-950', spine: 'bg-amber-500', border: 'border-amber-400/50', accent: 'text-amber-300' },
  { bg: 'from-emerald-900 via-emerald-950 to-slate-950', spine: 'bg-emerald-400', border: 'border-emerald-300/45', accent: 'text-emerald-200' },
  { bg: 'from-indigo-900 via-indigo-950 to-slate-950', spine: 'bg-sky-400', border: 'border-sky-300/45', accent: 'text-sky-200' },
  { bg: 'from-rose-950 via-red-950 to-slate-950', spine: 'bg-rose-400', border: 'border-rose-300/45', accent: 'text-rose-200' },
  { bg: 'from-amber-900 via-stone-900 to-slate-950', spine: 'bg-orange-400', border: 'border-amber-300/45', accent: 'text-amber-200' },
  { bg: 'from-teal-900 via-cyan-950 to-slate-950', spine: 'bg-teal-400', border: 'border-teal-300/45', accent: 'text-teal-200' },
];

function hashTitle(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i += 1) {
    h = (h * 31 + str.charCodeAt(i)) >>> 0;
  }
  return h % COVER_STYLES.length;
}

function chunkText(text: string, maxChars = 620): string[] {
  const clean = text.trim();
  if (!clean) return [];
  const paragraphs = clean.split(/\n{2,}/);
  const chunks: string[] = [];
  let buf = '';
  for (const p of paragraphs) {
    if ((buf + '\n\n' + p).length > maxChars && buf) {
      chunks.push(buf.trim());
      buf = p;
    } else {
      buf = buf ? `${buf}\n\n${p}` : p;
    }
  }
  if (buf.trim()) chunks.push(buf.trim());
  return chunks;
}

function buildBookPages(book: ReaderBookItem, isHindi: boolean): BookPage[] {
  const author = book.author || (isHindi ? 'विद्यालय पुस्तकालय' : 'School Library');
  const category = book.category || (isHindi ? 'अकादमिक पुस्तक' : 'Academic Reference');
  const pages: BookPage[] = [
    {
      label: isHindi ? 'शीर्षक पृष्ठ' : 'Title Page',
      heading: book.title,
      body: isHindi
        ? `लेखक: ${author}\nश्रेणी: ${category}\nपुस्तक कोड / ISBN: ${book.code || '—'}\n\nयह पुस्तक आपके विद्यालय के ई-लाइब्रेरी संग्रह का हिस्सा है। पन्ने पलटने के लिए दाएँ/बाएँ तीर कुंजी (← / →) या नीचे के बटन का उपयोग करें।`
        : `Author: ${author}\nCategory: ${category}\nCatalog / ISBN: ${book.code || '—'}\n\nIssued from your school digital library collection. Use the Previous / Next Page controls or your keyboard arrow keys (← / →) to turn pages.`,
      isTitlePage: true,
    },
  ];

  const summaryChunks = book.summary ? chunkText(book.summary) : [];
  if (summaryChunks.length > 0) {
    summaryChunks.forEach((chunk, idx) => {
      pages.push({
        label: isHindi ? `अध्याय पृष्ठ ${idx + 1}` : `Section ${idx + 1}`,
        heading: idx === 0
          ? isHindi ? 'पुस्तक परिचय व अध्ययन नोट्स' : 'Overview & Reading Notes'
          : isHindi ? 'अध्ययन जारी' : 'Continued Notes',
        body: chunk,
      });
    });
  } else {
    pages.push({
      label: isHindi ? 'अध्याय 1' : 'Chapter 1',
      heading: isHindi ? 'विषय परिचय' : 'About This Edition',
      body: isHindi
        ? `"${book.title}" (${author}) श्रेणी "${category}" में सूचीबद्ध है।\n\nयह डिजिटल पठन कार्ड आपको पुस्तक का विवरण, उपलब्धता और पठन प्रगति एक ही स्थान पर दिखाता है। पूर्ण मुद्रित प्रति अपने विद्यालय पुस्तकालय काउंटर से जारी करवाई जा सकती है।`
        : `"${book.title}" by ${author} is cataloged under ${category}.\n\nUse this reading edition to review catalog notes and bookmark your place. You may borrow the full printed volume from your school library counter anytime it shows available copies.`,
    });
    pages.push({
      label: isHindi ? 'पठन निर्देश' : 'Digital Edition',
      heading: isHindi ? 'पूर्ण PDF स्थिति' : 'Full PDF Attachment',
      body: isHindi
        ? 'इस शीर्षक की पूर्ण स्कैन PDF अभी शिक्षक या पुस्तकालयाध्यक्ष द्वारा अपलोड नहीं की गई है।\n\nजैसे ही डिजिटल PDF इस पुस्तक रिकॉर्ड से जोड़ी जाएगी, वह सीधे इसी रीडर के अंदर खुलेगी और आप पृष्ठ-दर-पृष्ठ पढ़ सकेंगे।'
        : 'A scanned or digital PDF file has not yet been attached to this catalog record.\n\nOnce your librarian uploads the PDF for this book, it will automatically render directly inside this reader alongside your bookmarks and zoom controls.',
    });
  }

  pages.push({
    label: isHindi ? 'पठन सारांश' : 'End Notes',
    heading: isHindi ? 'पठन समाप्त' : 'Library Reference Card',
    body: isHindi
      ? `शीर्षक: ${book.title}\nलेखक: ${author}\nकोड: ${book.code || '—'}\n\nसुझाव: अगली बार वहीं से शुरू करने के लिए शीर्ष पट्टी से बुकमार्क सेव कर सकते हैं।`
      : `Title: ${book.title}\nAuthor: ${author}\nCode / ISBN: ${book.code || '—'}\n\nTip: Use the Bookmark toggle in the toolbar to remember your last page in this book.`,
    isBackCover: true,
  });

  return pages;
}

const BOOKMARK_STORAGE_KEY = 'af:elibrary:bookmarks:v1';

function readBookmarks(): Record<string, number> {
  try {
    const raw = typeof window !== 'undefined' ? window.localStorage.getItem(BOOKMARK_STORAGE_KEY) : null;
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

export function BookPdfReader({ book, isHindi, onClose }: BookPdfReaderProps) {
  const tr = (en: string, hi: string) => (isHindi ? hi : en);
  const [fontScale, setFontScale] = React.useState(100);
  const [theme, setTheme] = React.useState<ReaderTheme>('sepia');
  // 0 = Front cover view; 1..N = open pages (spread index increments by 2 in spread mode)
  const [viewIdx, setViewIdx] = React.useState(0);
  const [spreadMode, setSpreadMode] = React.useState(true);
  const [turnDir, setTurnDir] = React.useState<'next' | 'prev'>('next');
  const [bookmarks, setBookmarks] = React.useState<Record<string, number>>(readBookmarks);

  const isPdf = Boolean(
    book?.pdfUrl &&
      (book.pdfUrl.toLowerCase().includes('.pdf') ||
        book.pdfUrl.startsWith('data:application/pdf')),
  );
  const pages = React.useMemo(
    () => (book ? buildBookPages(book, isHindi) : []),
    [book, isHindi],
  );

  // Total step slots: 0 is front cover, then pages 1..pages.length
  const totalPages = pages.length;
  const maxStep = totalPages;
  const savedBookmark = book ? bookmarks[book.title] : undefined;
  const isCurrentBookmarked = book !== null && savedBookmark === viewIdx;

  React.useEffect(() => {
    if (!book) return;
    const saved = readBookmarks()[book.title];
    setViewIdx(saved && saved >= 0 && saved <= pages.length ? saved : 0);
    setFontScale(100);
  }, [book?.title, pages.length]);

  const goNext = React.useCallback(() => {
    setTurnDir('next');
    setViewIdx((curr) => {
      if (curr === 0) return 1;
      const step = spreadMode ? 2 : 1;
      return Math.min(maxStep, curr + step);
    });
  }, [spreadMode, maxStep]);

  const goPrev = React.useCallback(() => {
    setTurnDir('prev');
    setViewIdx((curr) => {
      if (curr <= 1) return 0;
      const step = spreadMode ? 2 : 1;
      return Math.max(0, curr - step);
    });
  }, [spreadMode]);

  React.useEffect(() => {
    if (!book) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (!isPdf && (e.key === 'ArrowRight' || e.key === ' ')) {
        e.preventDefault();
        goNext();
      }
      if (!isPdf && e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [book, isPdf, goNext, goPrev, onClose]);

  const toggleBookmark = () => {
    if (!book) return;
    setBookmarks((prev) => {
      const next = { ...prev };
      if (next[book.title] === viewIdx) {
        delete next[book.title];
      } else {
        next[book.title] = viewIdx;
      }
      try {
        window.localStorage.setItem(BOOKMARK_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  };

  if (!book) return null;

  const coverStyle = COVER_STYLES[hashTitle(book.title + (book.category ?? ''))];

  const paperClass: Record<ReaderTheme, string> = {
    light: 'bg-[#ffffff] text-slate-900 border-stone-300',
    sepia: 'bg-[#faf3e3] text-[#2f261b] border-[#dccba8]',
    night: 'bg-[#111827] text-slate-100 border-slate-700',
  };

  const paperEdgeClass: Record<ReaderTheme, string> = {
    light: 'border-r-[#e7e5e4] border-b-[#d6d3d1]',
    sepia: 'border-r-[#e6d7b9] border-b-[#d4c09b]',
    night: 'border-r-slate-800 border-b-slate-900',
  };

  const leftPage = viewIdx >= 1 ? pages[viewIdx - 1] : undefined;
  const rightPage = spreadMode && viewIdx >= 1 ? pages[viewIdx] : undefined;
  const progressPct =
    totalPages > 0 ? Math.min(100, Math.round((Math.min(totalPages, viewIdx + (spreadMode && rightPage ? 1 : 0)) / totalPages) * 100)) : 100;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={book.title}
      className="fixed inset-0 z-[110] bg-stone-950/90 flex flex-col overflow-hidden"
    >
      {/* Reader Top Bar */}
      <div className="shrink-0 bg-slate-900 text-white border-b border-slate-700 px-3 py-2 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-8 w-8 rounded-[3px] bg-primary/20 border border-primary/40 text-primary flex items-center justify-center shrink-0">
            <BookOpen className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-black truncate">{book.title}</div>
            <div className="text-[10.5px] text-slate-300 truncate">
              {[book.author, book.category, book.code].filter(Boolean).join(' · ') || tr('E-Library Reader', 'ई-लाइब्रेरी रीडर')}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {!isPdf && (
            <>
              <button
                type="button"
                onClick={toggleBookmark}
                className={cn(
                  'inline-flex items-center gap-1 px-2 h-7 rounded-[3px] border text-[10.5px] font-bold cursor-pointer',
                  isCurrentBookmarked
                    ? 'bg-amber-500 border-amber-400 text-slate-950'
                    : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700',
                )}
              >
                <Bookmark className={cn('h-3 w-3', isCurrentBookmarked && 'fill-slate-950')} />
                {isCurrentBookmarked ? tr('Saved', 'सहेजा') : tr('Bookmark', 'बुकमार्क')}
              </button>

              <button
                type="button"
                onClick={() => setSpreadMode((s) => !s)}
                className={cn(
                  'hidden md:inline-flex items-center gap-1 px-2 h-7 rounded-[3px] border text-[10.5px] font-bold cursor-pointer',
                  spreadMode
                    ? 'bg-slate-700 border-slate-500 text-white'
                    : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700',
                )}
                title={tr('Toggle two-page book spread', 'दो-पृष्ठ पुस्तक दृश्य बदलें')}
              >
                {spreadMode ? <Columns2 className="h-3 w-3" /> : <FileText className="h-3 w-3" />}
                {spreadMode ? tr('2-Page', '2-पृष्ठ') : tr('1-Page', '1-पृष्ठ')}
              </button>

              <div className="inline-flex items-center rounded-[3px] border border-slate-700 overflow-hidden">
                {(['light', 'sepia', 'night'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTheme(t)}
                    className={cn(
                      'px-2 py-1 text-[10px] font-bold uppercase cursor-pointer',
                      theme === t ? 'bg-primary text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700',
                    )}
                  >
                    {t}
                  </button>
                ))}
              </div>

              <div className="inline-flex items-center rounded-[3px] border border-slate-700 bg-slate-800">
                <button
                  type="button"
                  onClick={() => setFontScale((s) => Math.max(85, s - 10))}
                  className="p-1.5 hover:bg-slate-700 cursor-pointer"
                  aria-label="Zoom out"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <span className="px-1.5 text-[10.5px] font-mono">{fontScale}%</span>
                <button
                  type="button"
                  onClick={() => setFontScale((s) => Math.min(140, s + 10))}
                  className="p-1.5 hover:bg-slate-700 cursor-pointer"
                  aria-label="Zoom in"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>
            </>
          )}

          {book.pdfUrl && (
            <a
              href={book.pdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 h-7 rounded-[3px] border border-slate-600 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white"
            >
              {tr('Open Externally', 'बाहर खोलें')}
              <ExternalLink className="h-3 w-3" />
            </a>
          )}

          <VFButton
            size="sm"
            variant="outline"
            className="h-7 px-2.5 rounded-[3px] border-slate-600 bg-slate-800 text-white hover:bg-slate-700"
            leftIcon={<X className="h-3.5 w-3.5" />}
            onClick={onClose}
          >
            {tr('Close', 'बंद करें')}
          </VFButton>
        </div>
      </div>

      {/* Main Reading Area */}
      <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
        {isPdf && book.pdfUrl ? (
          <iframe
            title={`PDF reader for ${book.title}`}
            src={book.pdfUrl}
            className="w-full h-full flex-1 border-0 bg-white"
          />
        ) : (
          <>
            <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 flex items-center justify-center">
              {viewIdx === 0 ? (
                /* ACTUAL HARDCOVER FRONT COVER VIEW */
                <div className="flex flex-col items-center gap-4 my-auto">
                  <div
                    className={cn(
                      'relative w-[290px] sm:w-[340px] aspect-[3/4] rounded-r-[4px] rounded-l-[2px] border-r-[8px] border-b-[8px] border-r-stone-200 border-b-stone-300 shadow-[0_24px_60px_rgba(0,0,0,0.65)] overflow-hidden flex flex-col justify-between p-6 pl-9 text-white bg-gradient-to-br',
                      coverStyle.bg,
                    )}
                    style={{
                      backgroundImage: book.coverUrl ? `url(${book.coverUrl})` : undefined,
                      backgroundSize: 'cover',
                      backgroundPosition: 'center',
                    }}
                  >
                    {/* Cloth binding spine + crease */}
                    <span className={cn('absolute inset-y-0 left-0 w-3.5', coverStyle.spine)} />
                    <span className="absolute inset-y-0 left-3.5 w-[2px] bg-black/45" />
                    <span className="absolute inset-y-0 left-[16px] w-px bg-white/20" />

                    {/* Optional dark veil when using real photo cover */}
                    {book.coverUrl && <span className="absolute inset-0 bg-slate-950/55" />}

                    {/* Inner ornamental jacket frame */}
                    <div className={cn('relative z-10 h-full border p-4 flex flex-col justify-between rounded-[2px]', coverStyle.border)}>
                      <div className="flex items-center justify-between gap-2">
                        <span className={cn('text-[10px] font-black uppercase tracking-[0.18em] truncate', coverStyle.accent)}>
                          {book.category || tr('School Edition', 'विद्यालय संस्करण')}
                        </span>
                        <span className="text-[9.5px] font-mono text-white/60">
                          {book.code || 'E-LIB'}
                        </span>
                      </div>

                      <div className="my-auto text-center space-y-3 py-4">
                        <div className={cn('mx-auto h-11 w-11 rounded-[3px] border flex items-center justify-center bg-white/5', coverStyle.border, coverStyle.accent)}>
                          <BookOpen className="h-5 w-5" />
                        </div>
                        <h2 className="font-serif text-2xl sm:text-[26px] font-bold leading-tight tracking-tight text-white">
                          {book.title}
                        </h2>
                        <div className={cn('mx-auto w-14 border-t', coverStyle.border)} />
                        <p className="text-xs font-semibold uppercase tracking-widest text-white/80">
                          {book.author || tr('School Library', 'विद्यालय पुस्तकालय')}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-2 text-[10px] uppercase tracking-wider text-white/65 border-t border-white/15 pt-2.5">
                        <span>{tr('AdarshFlow Library', 'आदर्शफ़्लो पुस्तकालय')}</span>
                        <span className="font-mono">{totalPages} {tr('Pages', 'पृष्ठ')}</span>
                      </div>
                    </div>
                  </div>

                  <VFButton
                    size="sm"
                    variant="primary"
                    className="h-9 px-6 rounded-[3px] font-bold shadow-md"
                    rightIcon={<ChevronRight className="h-4 w-4" />}
                    onClick={goNext}
                  >
                    {tr('Open Book & Read', 'पुस्तक खोलें और पढ़ें')}
                  </VFButton>
                </div>
              ) : (
                /* OPEN BOOK SPREAD (LEFT + RIGHT PAPER PAGES WITH SPINE GUTTER) */
                <div
                  key={`${viewIdx}-${turnDir}`}
                  className={cn(
                    'w-full my-auto flex flex-col md:flex-row rounded-[3px] border shadow-[0_24px_60px_rgba(0,0,0,0.55)] overflow-hidden transition-all duration-200',
                    spreadMode ? 'max-w-5xl' : 'max-w-2xl',
                    paperClass[theme],
                    paperEdgeClass[theme],
                    'border-r-[6px] border-b-[6px]',
                  )}
                  style={{ fontSize: `${fontScale}%` }}
                >
                  {/* Left Page */}
                  <button
                    type="button"
                    onClick={goPrev}
                    title={tr('Click to turn back', 'पिछला पृष्ठ खोलें')}
                    className={cn(
                      'flex-1 min-w-0 min-h-[420px] sm:min-h-[480px] p-6 sm:p-9 flex flex-col justify-between text-left cursor-pointer relative',
                      spreadMode && 'md:border-r md:border-current/15',
                    )}
                  >
                    {spreadMode && (
                      <span className="pointer-events-none hidden md:block absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-black/10 to-transparent" />
                    )}
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-current/15">
                        <span className="text-[10.5px] font-serif italic opacity-65 truncate">{book.title}</span>
                        <VFBadge variant="outline" className="text-[9.5px] rounded-[3px]">
                          {leftPage?.label}
                        </VFBadge>
                      </div>
                      {leftPage?.isTitlePage ? (
                        <div className="py-10 text-center space-y-4">
                          <div className="text-[11px] font-bold uppercase tracking-[0.2em] opacity-60">
                            {book.category || 'E-Library'}
                          </div>
                          <h2 className="font-serif text-2xl sm:text-3xl font-bold leading-snug">
                            {leftPage.heading}
                          </h2>
                          <div className="mx-auto w-16 border-t border-current/25" />
                          <p className="text-sm font-serif whitespace-pre-wrap leading-relaxed opacity-85">
                            {leftPage.body}
                          </p>
                        </div>
                      ) : (
                        <>
                          <h2 className="font-serif text-xl font-bold tracking-tight">
                            {leftPage?.heading}
                          </h2>
                          <p className="font-serif whitespace-pre-wrap leading-relaxed opacity-90 text-[0.95em]">
                            {leftPage?.body}
                          </p>
                        </>
                      )}
                    </div>
                    <div className="pt-5 mt-5 border-t border-current/10 flex items-center justify-between text-[11px] font-mono opacity-60">
                      <span>← {tr('Prev', 'पिछला')}</span>
                      <span>{viewIdx}</span>
                    </div>
                  </button>

                  {/* Right Page (Spread Mode) */}
                  {spreadMode && (
                    <button
                      type="button"
                      onClick={() => {
                        if (rightPage) goNext();
                      }}
                      title={rightPage ? tr('Click to turn next page', 'अगला पृष्ठ खोलें') : undefined}
                      className={cn(
                        'hidden md:flex flex-1 min-w-0 min-h-[480px] p-9 flex-col justify-between text-left relative',
                        rightPage ? 'cursor-pointer' : 'cursor-default opacity-70',
                      )}
                    >
                      <span className="pointer-events-none absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-black/10 to-transparent" />
                      {rightPage ? (
                        <>
                          <div className="space-y-4">
                            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-current/15">
                              <VFBadge variant="outline" className="text-[9.5px] rounded-[3px]">
                                {rightPage.label}
                              </VFBadge>
                              <span className="text-[10.5px] font-serif italic opacity-65 truncate">
                                {book.author || book.category}
                              </span>
                            </div>
                            <h2 className="font-serif text-xl font-bold tracking-tight">
                              {rightPage.heading}
                            </h2>
                            <p className="font-serif whitespace-pre-wrap leading-relaxed opacity-90 text-[0.95em]">
                              {rightPage.body}
                            </p>
                          </div>
                          <div className="pt-5 mt-5 border-t border-current/10 flex items-center justify-between text-[11px] font-mono opacity-60">
                            <span>{viewIdx + 1}</span>
                            <span>{tr('Next', 'अगला')} →</span>
                          </div>
                        </>
                      ) : (
                        <div className="my-auto text-center space-y-2 opacity-60">
                          <BookOpen className="h-6 w-6 mx-auto" />
                          <p className="font-serif text-sm italic">
                            {tr('End of this edition', 'पुस्तक समाप्त')}
                          </p>
                        </div>
                      )}
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Bottom Page Navigation Bar */}
            <div className="shrink-0 bg-slate-900 text-white border-t border-slate-700 px-3 sm:px-4 py-2 flex items-center justify-between gap-3 flex-wrap">
              <VFButton
                size="sm"
                variant="outline"
                disabled={viewIdx === 0}
                className="h-7 rounded-[3px] border-slate-600 bg-slate-800 text-white hover:bg-slate-700 disabled:opacity-40"
                leftIcon={<ChevronLeft className="h-3.5 w-3.5" />}
                onClick={goPrev}
              >
                {viewIdx === 1 ? tr('Cover', 'कवर') : tr('Previous Page', 'पिछला पृष्ठ')}
              </VFButton>

              <div className="flex items-center gap-2.5 flex-1 max-w-sm">
                <span className="text-[11px] font-mono text-slate-300 whitespace-nowrap">
                  {viewIdx === 0
                    ? tr('Cover', 'कवर')
                    : spreadMode && rightPage
                      ? `${viewIdx}–${viewIdx + 1} / ${totalPages}`
                      : `${viewIdx} / ${totalPages}`}
                </span>
                <div className="flex-1 h-1.5 bg-slate-700 rounded-[2px] overflow-hidden">
                  <div className="h-full bg-primary transition-all" style={{ width: `${viewIdx === 0 ? 0 : progressPct}%` }} />
                </div>
                <span className="text-[11px] font-mono text-slate-400">{viewIdx === 0 ? '0%' : `${progressPct}%`}</span>
              </div>

              <VFButton
                size="sm"
                variant="primary"
                disabled={spreadMode ? viewIdx >= totalPages - 1 && viewIdx > 0 : viewIdx >= totalPages}
                className="h-7 rounded-[3px] disabled:opacity-40"
                rightIcon={<ChevronRight className="h-3.5 w-3.5" />}
                onClick={goNext}
              >
                {viewIdx === 0 ? tr('Open Book', 'खोलें') : tr('Next Page', 'अगला पृष्ठ')}
              </VFButton>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

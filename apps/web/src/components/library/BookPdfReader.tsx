import * as React from 'react';
import { VFBadge, VFButton, cn } from '@vidyafloww/ui';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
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
  summary?: string;
}

interface BookPdfReaderProps {
  book: ReaderBookItem | null;
  isHindi: boolean;
  onClose: () => void;
}

type ReaderTheme = 'light' | 'sepia' | 'night';

function buildPreviewPages(book: ReaderBookItem, isHindi: boolean): Array<{ heading: string; body: string }> {
  const author = book.author || (isHindi ? 'विद्यालय पुस्तकालय' : 'School Library');
  const category = book.category || (isHindi ? 'अकादमिक पुस्तक' : 'Academic Reference');
  if (book.summary && book.summary.trim().length > 0) {
    return [
      {
        heading: isHindi ? 'पुस्तक परिचय व नोट्स' : 'Overview & Reading Notes',
        body: book.summary,
      },
      {
        heading: isHindi ? 'प्रमुख बिंदु' : 'Key Takeaways',
        body: isHindi
          ? `यह सामग्री "${book.title}" (${author}) से जुड़ी है। पूर्ण PDF प्रति के लिए अपने विद्यालय पुस्तकालय से संपर्क करें या यदि लिंक उपलब्ध हो तो ऊपर दिए गए PDF बटन का उपयोग करें।`
          : `This reading preview accompanies "${book.title}" by ${author} (${category}). Use your school library counter to borrow the printed edition or view the attached PDF whenever uploaded by faculty.`,
      },
    ];
  }
  return [
    {
      heading: isHindi ? 'पुस्तक कवर विवरण' : 'Title Page',
      body: isHindi
        ? `शीर्षक: ${book.title}\nलेखक: ${author}\nश्रेणी: ${category}\nकोड / ISBN: ${book.code || '—'}\n\nयह पुस्तक आपके स्कूल के ई-लाइब्रेरी कैटलॉग में सूचीबद्ध है।`
        : `Title: ${book.title}\nAuthor: ${author}\nCategory: ${category}\nCode / ISBN: ${book.code || '—'}\n\nThis title is listed in your school E-Library catalog.`,
    },
    {
      heading: isHindi ? 'डिजिटल पठन सूचना' : 'Digital Edition Notice',
      body: isHindi
        ? 'इस शीर्षक की पूर्ण स्कैन PDF अभी शिक्षक/पुस्तकालयाध्यक्ष द्वारा अपलोड नहीं की गई है। जैसे ही डिजिटल PDF अपलोड होगी, वह सीधे इसी रीडर में पेज-दर-पेज खुल जाएगी।'
        : 'A full digital PDF file has not been uploaded for this title yet. Once your librarian attaches a PDF to this catalog entry, it will render directly inside this built-in reader.',
    },
  ];
}

export function BookPdfReader({ book, isHindi, onClose }: BookPdfReaderProps) {
  const tr = (en: string, hi: string) => (isHindi ? hi : en);
  const [fontScale, setFontScale] = React.useState(100);
  const [theme, setTheme] = React.useState<ReaderTheme>('sepia');
  const [pageIdx, setPageIdx] = React.useState(0);

  const isPdf = Boolean(
    book?.pdfUrl &&
      (book.pdfUrl.toLowerCase().includes('.pdf') ||
        book.pdfUrl.startsWith('data:application/pdf')),
  );
  const pages = React.useMemo(
    () => (book ? buildPreviewPages(book, isHindi) : []),
    [book, isHindi],
  );

  React.useEffect(() => {
    setPageIdx(0);
    setFontScale(100);
  }, [book?.title]);

  React.useEffect(() => {
    if (!book) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (!isPdf && e.key === 'ArrowRight') setPageIdx((p) => Math.min(pages.length - 1, p + 1));
      if (!isPdf && e.key === 'ArrowLeft') setPageIdx((p) => Math.max(0, p - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [book, isPdf, pages.length, onClose]);

  if (!book) return null;

  const themeClass: Record<ReaderTheme, string> = {
    light: 'bg-white text-slate-900 border-border',
    sepia: 'bg-[#faf4e8] text-[#2f261b] border-[#e2d4bc]',
    night: 'bg-slate-900 text-slate-100 border-slate-700',
  };

  const progressPct =
    pages.length > 0 ? Math.round(((pageIdx + 1) / pages.length) * 100) : 100;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={book.title}
      className="fixed inset-0 z-[110] bg-slate-950/85 flex flex-col overflow-hidden"
    >
      {/* Reader Top Bar */}
      <div className="shrink-0 bg-slate-900 text-white border-b border-slate-700 px-3 py-2 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-8 w-8 rounded-[4px] bg-primary/20 border border-primary/40 text-primary flex items-center justify-center shrink-0">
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
              <div className="inline-flex items-center rounded-[4px] border border-slate-700 overflow-hidden">
                {(['light', 'sepia', 'night'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTheme(t)}
                    className={cn(
                      'px-2 py-1 text-[10.5px] font-bold uppercase cursor-pointer',
                      theme === t ? 'bg-primary text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700',
                    )}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <div className="inline-flex items-center rounded-[4px] border border-slate-700 bg-slate-800">
                <button
                  type="button"
                  onClick={() => setFontScale((s) => Math.max(80, s - 10))}
                  className="p-1.5 hover:bg-slate-700 cursor-pointer"
                  aria-label="Zoom out"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="px-2 text-[11px] font-mono">{fontScale}%</span>
                <button
                  type="button"
                  onClick={() => setFontScale((s) => Math.min(150, s + 10))}
                  className="p-1.5 hover:bg-slate-700 cursor-pointer"
                  aria-label="Zoom in"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </>
          )}

          {book.pdfUrl && (
            <a
              href={book.pdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 h-7 rounded-[4px] border border-slate-600 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white"
            >
              {tr('Open Externally', 'बाहर खोलें')}
              <ExternalLink className="h-3 w-3" />
            </a>
          )}

          <VFButton
            size="sm"
            variant="outline"
            className="h-7 px-2.5 border-slate-600 bg-slate-800 text-white hover:bg-slate-700"
            leftIcon={<X className="h-3.5 w-3.5" />}
            onClick={onClose}
          >
            {tr('Close', 'बंद करें')}
          </VFButton>
        </div>
      </div>

      {/* Main Reading Area (Full Height) */}
      <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
        {isPdf && book.pdfUrl ? (
          <iframe
            title={`PDF reader for ${book.title}`}
            src={book.pdfUrl}
            className="w-full h-full flex-1 border-0 bg-white"
          />
        ) : (
          <>
            <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-8 flex justify-center">
              <article
                className={cn(
                  'w-full max-w-3xl rounded-[4px] border shadow-2xl p-6 sm:p-10 flex flex-col justify-between min-h-[420px]',
                  themeClass[theme],
                )}
                style={{ fontSize: `${fontScale}%` }}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-current/15">
                    <VFBadge variant="outline" className="text-[10px]">
                      {tr(`Page ${pageIdx + 1} of ${pages.length}`, `पृष्ठ ${pageIdx + 1} / ${pages.length}`)}
                    </VFBadge>
                    <span className="text-[11px] font-mono opacity-60">{book.category || 'E-Book'}</span>
                  </div>
                  <h2 className="text-xl font-black tracking-tight">{pages[pageIdx]?.heading}</h2>
                  <p className="whitespace-pre-wrap leading-relaxed opacity-90">{pages[pageIdx]?.body}</p>
                </div>
                <div className="pt-6 mt-6 border-t border-current/15 text-[11px] opacity-60 flex items-center justify-between font-mono">
                  <span>{book.title}</span>
                  <span>{progressPct}%</span>
                </div>
              </article>
            </div>

            {/* Bottom Page Turn Bar */}
            <div className="shrink-0 bg-slate-900 text-white border-t border-slate-700 px-4 py-2 flex items-center justify-between gap-3">
              <VFButton
                size="sm"
                variant="outline"
                disabled={pageIdx === 0}
                className="h-7 border-slate-600 bg-slate-800 text-white hover:bg-slate-700 disabled:opacity-40"
                leftIcon={<ChevronLeft className="h-3.5 w-3.5" />}
                onClick={() => setPageIdx((p) => Math.max(0, p - 1))}
              >
                {tr('Previous Page', 'पिछला पृष्ठ')}
              </VFButton>
              <div className="flex-1 max-w-xs h-1.5 bg-slate-700 rounded-[2px] overflow-hidden">
                <div className="h-full bg-primary transition-all" style={{ width: `${progressPct}%` }} />
              </div>
              <VFButton
                size="sm"
                variant="outline"
                disabled={pageIdx >= pages.length - 1}
                className="h-7 border-slate-600 bg-slate-800 text-white hover:bg-slate-700 disabled:opacity-40"
                rightIcon={<ChevronRight className="h-3.5 w-3.5" />}
                onClick={() => setPageIdx((p) => Math.min(pages.length - 1, p + 1))}
              >
                {tr('Next Page', 'अगला पृष्ठ')}
              </VFButton>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

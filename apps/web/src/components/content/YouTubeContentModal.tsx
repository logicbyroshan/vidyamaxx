import * as React from 'react';
import { VFBadge, VFButton, cn } from '@vidyafloww/ui';
import {
  CheckCircle2,
  ExternalLink,
  FileText,
  Globe,
  Play,
  PlaySquare,
  Video,
  X,
} from 'lucide-react';

export interface WatchableContentItem {
  id: string;
  title: string;
  subject: string;
  class_label: string;
  resource_type: string;
  file_url: string;
  uploaded_by: string;
  note_body: string;
  created_at: string;
  kind: 'youtube' | 'blog' | 'video' | 'pdf' | 'pyq';
}

export function extractYouTubeId(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  const patterns = [
    /(?:youtube\.com\/watch\?.*v=)([a-zA-Z0-9_-]{11})/,
    /(?:youtu\.be\/)([a-zA-Z0-9_-]{11})/,
    /(?:youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
    /(?:youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/,
  ];
  for (const re of patterns) {
    const match = trimmed.match(re);
    if (match?.[1]) return match[1];
  }
  return null;
}

export function getYouTubeThumbUrl(url: string | null | undefined): string | null {
  const id = extractYouTubeId(url);
  return id ? `https://img.youtube.com/vi/${id}/hqdefault.jpg` : null;
}

interface YouTubeContentModalProps {
  item: WatchableContentItem | null;
  queue: WatchableContentItem[];
  isHindi: boolean;
  consumedIds: Record<string, string>;
  onSelect: (item: WatchableContentItem) => void;
  onToggleDone: (itemId: string) => void;
  onClose: () => void;
}

export function YouTubeContentModal({
  item,
  queue,
  isHindi,
  consumedIds,
  onSelect,
  onToggleDone,
  onClose,
}: YouTubeContentModalProps) {
  const tr = (en: string, hi: string) => (isHindi ? hi : en);

  React.useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item, onClose]);

  if (!item) return null;

  const ytId = extractYouTubeId(item.file_url);
  const isDirectVideo =
    !ytId &&
    Boolean(item.file_url) &&
    /\.(mp4|webm|ogg)(\?|#|$)/i.test(item.file_url);
  const isDone = Boolean(consumedIds[item.id]);
  const upNext = queue.filter((q) => q.id !== item.id && (q.kind === 'youtube' || q.kind === 'video'));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-2 sm:p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
      onClick={onClose}
    >
      <div
        className="flex h-full max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-[4px] border border-slate-700 bg-slate-950 text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/90 px-3 py-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[4px] bg-rose-600 text-white">
              <PlaySquare className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <div className="truncate text-xs font-bold text-white">{item.subject || tr('Learning Video', 'अध्ययन वीडियो')}</div>
              <div className="truncate text-[10.5px] text-slate-400">{item.class_label}</div>
            </div>
          </div>
          <VFButton
            size="sm"
            variant="ghost"
            onClick={onClose}
            className="h-8 w-8 p-0 text-slate-300 hover:bg-slate-800 hover:text-white"
            aria-label={tr('Close player', 'प्लेयर बंद करें')}
          >
            <X className="h-4 w-4" />
          </VFButton>
        </div>

        {/* Watch stage + Up Next */}
        <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden flex flex-col lg:flex-row">
          {/* Primary player column */}
          <div className="flex-1 min-w-0 lg:overflow-y-auto p-2.5 sm:p-3 space-y-2.5">
            <div className="relative aspect-video w-full overflow-hidden rounded-[4px] bg-black border border-slate-800">
              {ytId ? (
                <iframe
                  title={item.title}
                  src={`https://www.youtube.com/embed/${ytId}?rel=0&autoplay=1`}
                  className="h-full w-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              ) : isDirectVideo ? (
                <video
                  controls
                  autoPlay
                  src={item.file_url}
                  className="h-full w-full object-contain bg-black"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-4 text-center">
                  <div className="flex h-14 w-14 items-center justify-center rounded-[4px] bg-rose-600/20 text-rose-400 border border-rose-500/30">
                    {item.kind === 'video' ? <Video className="h-7 w-7" /> : <Play className="h-7 w-7" />}
                  </div>
                  <div className="max-w-md space-y-1">
                    <h4 className="text-sm font-bold text-white">{item.title}</h4>
                    <p className="text-xs text-slate-400">
                      {tr(
                        'This video opens on an external platform. Use the button below to watch it directly.',
                        'यह वीडियो बाहरी प्लेटफ़ॉर्म पर खुलता है। देखने के लिए नीचे दिए गए बटन का उपयोग करें।',
                      )}
                    </p>
                  </div>
                  {item.file_url && (
                    <a
                      href={item.file_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-[4px] bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-500 transition-colors"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      {tr('Open Video Link', 'वीडियो लिंक खोलें')}
                    </a>
                  )}
                </div>
              )}
            </div>

            {/* Video title & YouTube-style action bar */}
            <div className="space-y-3">
              <h2 className="text-base sm:text-lg font-black leading-snug text-white">
                {item.title}
              </h2>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[4px] bg-primary/20 border border-primary/40 text-xs font-black text-orange-300 uppercase">
                    {(item.subject || item.uploaded_by || 'A').slice(0, 2)}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-slate-100">{item.uploaded_by}</div>
                    <div className="truncate text-[11px] text-slate-400">{item.subject} · {item.class_label}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => onToggleDone(item.id)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-[3px] px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer border',
                      isDone
                        ? 'bg-emerald-600 border-emerald-500 text-white hover:bg-emerald-500'
                        : 'bg-slate-800 border-slate-700 text-slate-100 hover:bg-slate-700',
                    )}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {isDone ? tr('Watched', 'देखा जा चुका') : tr('Mark Watched', 'पूर्ण चिह्नित करें')}
                  </button>
                  {item.file_url && (
                    <a
                      href={item.file_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-[3px] border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-100 hover:bg-slate-700 transition-colors"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      {ytId ? tr('Open on YouTube', 'YouTube पर खोलें') : tr('Open Source', 'स्रोत खोलें')}
                    </a>
                  )}
                </div>
              </div>

              {/* Description box */}
              <div className="rounded-[4px] bg-slate-900 border border-slate-800 p-3.5 space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap text-[11px] font-semibold text-slate-300">
                  <VFBadge variant="outline" className="border-slate-700 bg-slate-800 text-slate-200 text-[10px]">
                    {item.resource_type}
                  </VFBadge>
                  {item.created_at && (
                    <span className="text-slate-400">
                      {new Date(item.created_at).toLocaleDateString(isHindi ? 'hi-IN' : 'en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </span>
                  )}
                </div>
                <p className="text-xs leading-relaxed text-slate-300 whitespace-pre-wrap">
                  {item.note_body?.trim() ||
                    tr(
                      'Watch this lesson carefully and mark it watched once completed.',
                      'इस पाठ को ध्यान से देखें और पूरा होने पर पूर्ण चिह्नित करें।',
                    )}
                </p>
              </div>
            </div>
          </div>

          {/* Up Next sidebar */}
          <div className="w-full lg:w-[320px] xl:w-[340px] shrink-0 border-t lg:border-t-0 lg:border-l border-slate-800 bg-slate-950 lg:overflow-y-auto p-3.5 space-y-2.5">
            <div className="text-xs font-black uppercase tracking-wider text-slate-300 px-0.5">
              {tr('Up Next', 'आगे देखें')} ({upNext.length})
            </div>
            {upNext.length === 0 ? (
              <div className="rounded-[4px] border border-slate-800 bg-slate-900/60 p-3 text-xs text-slate-400">
                {tr('No other videos queued right now.', 'अभी कोई अन्य वीडियो सूची में नहीं है।')}
              </div>
            ) : (
              <div className="space-y-2">
                {upNext.map((next) => {
                  const thumb = getYouTubeThumbUrl(next.file_url);
                  const watched = Boolean(consumedIds[next.id]);
                  return (
                    <button
                      key={next.id}
                      type="button"
                      onClick={() => onSelect(next)}
                      className="group w-full flex gap-2.5 rounded-[4px] p-1.5 text-left hover:bg-slate-900 transition-colors cursor-pointer"
                    >
                      <div className="relative h-16 w-28 shrink-0 overflow-hidden rounded-[4px] bg-slate-800 border border-slate-700/80">
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={next.title}
                            className="h-full w-full object-cover group-hover:scale-105 transition-transform"
                            loading="lazy"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-800 to-slate-900 text-slate-400">
                            {next.kind === 'blog' ? (
                              <Globe className="h-4 w-4" />
                            ) : next.kind === 'pdf' ? (
                              <FileText className="h-4 w-4" />
                            ) : (
                              <Play className="h-4 w-4" />
                            )}
                          </div>
                        )}
                        {watched && (
                          <span className="absolute right-1 top-1 inline-flex h-4 w-4 items-center justify-center rounded-[3px] bg-emerald-600 text-white shadow">
                            <CheckCircle2 className="h-3 w-3" />
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5 py-0.5">
                        <div className="line-clamp-2 text-[11.5px] font-bold leading-snug text-slate-100 group-hover:text-white">
                          {next.title}
                        </div>
                        <div className="truncate text-[10.5px] text-slate-400">{next.subject}</div>
                        <div className="truncate text-[10px] text-slate-500">{next.uploaded_by}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

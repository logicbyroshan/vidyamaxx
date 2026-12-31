import * as React from 'react';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFConfirmDialog,
  VFDrawer,
  VFEmptyState,
  VFInput,
  VFSelect,
  VFTabs,
  VFTextarea,
} from '@vidyafloww/ui';
import { API_ENDPOINTS } from '@vidyafloww/constants';
import { apiClient, extractApiList } from '@vidyafloww/api';
import { escapeHtml } from '@vidyafloww/utils';
import {
  Bold,
  Download,
  ExternalLink,
  FilePlus2,
  FileText,
  Heading2,
  Heading3,
  Link2,
  List,
  Minus,
  Pencil,
  Printer,
  Quote,
  Trash2,
  Upload,
} from 'lucide-react';
import { useGlobalStore } from '../../stores/globalStore';
import { useTranslation } from '../../hooks/useTranslation';

export interface NoteResourceItem {
  id: string;
  resourceCode: string;
  title: string;
  subjectName: string;
  classLabel: string;
  resourceType: string;
  fileUrl: string;
  uploadedByName: string;
  createdAt: string;
  noteBody?: string;
  pdfName?: string;
}

interface LocalNoteContent {
  mode: 'formatted' | 'pdf';
  body?: string;
  fileName?: string;
  dataUrl?: string;
}

const LOCAL_NOTES_KEY_PREFIX = 'vidyafloww-teaching-notes-';

function getNotesStorageKey(schoolId?: string | null): string {
  return `${LOCAL_NOTES_KEY_PREFIX}${schoolId || 'default'}`;
}

function readLocalNotesMap(schoolId?: string | null): Record<string, LocalNoteContent> {
  try {
    return JSON.parse(localStorage.getItem(getNotesStorageKey(schoolId)) || '{}');
  } catch {
    return {};
  }
}

function writeLocalNotesMap(schoolId: string | null | undefined, map: Record<string, LocalNoteContent>) {
  localStorage.setItem(getNotesStorageKey(schoolId), JSON.stringify(map));
}

function formatInlineMarkdown(text: string): string {
  const safe = escapeHtml(text);
  return safe
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code style="background:#f1f5f9;padding:1px 4px;border-radius:3px;font-family:monospace;">$1</code>');
}

function renderFormattedNoteHtml(raw: string): string {
  const lines = (raw || '').split('\n');
  const htmlParts: string[] = [];
  let inList = false;

  const closeList = () => {
    if (inList) {
      htmlParts.push('</ul>');
      inList = false;
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      closeList();
      htmlParts.push('<div style="height:8px;"></div>');
      continue;
    }
    if (line === '---') {
      closeList();
      htmlParts.push('<hr style="border:0;border-top:1px solid #cbd5e1;margin:12px 0;" />');
      continue;
    }
    if (line.startsWith('## ')) {
      closeList();
      htmlParts.push(`<h2 style="font-size:17px;font-weight:800;margin:14px 0 6px;border-bottom:1px solid #e2e8f0;padding-bottom:3px;">${formatInlineMarkdown(line.slice(3))}</h2>`);
      continue;
    }
    if (line.startsWith('### ')) {
      closeList();
      htmlParts.push(`<h3 style="font-size:14.5px;font-weight:700;margin:10px 0 4px;">${formatInlineMarkdown(line.slice(4))}</h3>`);
      continue;
    }
    if (line.startsWith('> ')) {
      closeList();
      htmlParts.push(`<div style="border-left:3px solid #ea580c;background:#fff7ed;padding:8px 12px;margin:8px 0;font-size:13px;">${formatInlineMarkdown(line.slice(2))}</div>`);
      continue;
    }
    if (line.startsWith('- ') || line.startsWith('* ')) {
      if (!inList) {
        htmlParts.push('<ul style="margin:6px 0 6px 20px;padding:0;">');
        inList = true;
      }
      htmlParts.push(`<li style="margin-bottom:4px;font-size:13.5px;line-height:1.55;">${formatInlineMarkdown(line.slice(2))}</li>`);
      continue;
    }
    closeList();
    htmlParts.push(`<p style="margin:4px 0;font-size:13.5px;line-height:1.6;">${formatInlineMarkdown(line)}</p>`);
  }
  closeList();
  return htmlParts.join('');
}

function printFormattedNotePdf(params: {
  schoolName: string;
  title: string;
  classLabel: string;
  subjectName: string;
  resourceType: string;
  teacherName: string;
  body: string;
}) {
  const html = `<!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>${escapeHtml(params.title)}</title>
        <style>
          @page { size: A4; margin: 16mm; }
          body { font-family: "Anek Devanagari", Georgia, system-ui, sans-serif; color: #0f172a; max-width: 780px; margin: 0 auto; }
        </style>
      </head>
      <body>
        <div style="border-bottom:2px solid #0f172a;padding-bottom:10px;margin-bottom:14px;">
          <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.6px;color:#475569;">${escapeHtml(params.schoolName)} · ${escapeHtml(params.resourceType)}</div>
          <h1 style="font-size:21px;font-weight:800;margin:4px 0 6px;">${escapeHtml(params.title)}</h1>
          <div style="display:flex;gap:18px;flex-wrap:wrap;font-size:12px;color:#334155;">
            <span><strong>Class:</strong> ${escapeHtml(params.classLabel)}</span>
            <span><strong>Subject:</strong> ${escapeHtml(params.subjectName)}</span>
            <span><strong>Teacher:</strong> ${escapeHtml(params.teacherName)}</span>
            <span><strong>Date:</strong> ${new Date().toISOString().slice(0, 10)}</span>
          </div>
        </div>
        <div>${renderFormattedNoteHtml(params.body)}</div>
      </body>
    </html>`;

  try {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc || !iframe.contentWindow) {
      document.body.removeChild(iframe);
      throw new Error('iframe unavailable');
    }
    doc.open();
    doc.write(html);
    doc.close();
    setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        setTimeout(() => {
          if (document.body.contains(iframe)) document.body.removeChild(iframe);
        }, 1500);
      }
    }, 250);
  } catch {
    const win = window.open('', '_blank');
    if (win) {
      win.opener = null;
      win.document.write(html);
      win.document.close();
      win.focus();
      setTimeout(() => win.print(), 250);
    }
  }
}

function normalizeClassLabel(raw?: string): string {
  const cleaned = (raw || '').trim();
  if (!cleaned) return '';
  return cleaned.toLowerCase().startsWith('class ') ? cleaned.slice(6).trim() : cleaned;
}

function formatClassDisplay(raw?: string): string {
  const norm = normalizeClassLabel(raw);
  return norm ? `Class ${norm}` : 'Class 10-A';
}

export function NotesPanel({
  classFilter,
  classOptions,
  subjectOptions,
  isDrawerOpen,
  onCloseDrawer,
  onOpenDrawer,
}: {
  classFilter: string;
  classOptions: Array<{ label: string; value: string }>;
  subjectOptions: Array<{ label: string; value: string }>;
  isDrawerOpen: boolean;
  onCloseDrawer: () => void;
  onOpenDrawer: () => void;
}) {
  const { lang } = useTranslation();
  const isHindi = lang === 'hi';
  const t = (en: string, hi: string) => (isHindi ? hi : en);
  const { activeMembership, currentUser, schoolProfile, addNotification } = useGlobalStore();
  const schoolId = activeMembership?.school_id;

  const [notes, setNotes] = React.useState<NoteResourceItem[]>([]);
  const [localMap, setLocalMap] = React.useState<Record<string, LocalNoteContent>>(() =>
    readLocalNotesMap(schoolId),
  );
  const [isLoading, setIsLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState(false);
  const [deleteTarget, setDeleteTarget] = React.useState<NoteResourceItem | null>(null);
  const [isDeleting, setIsDeleting] = React.useState(false);

  // Composer Drawer state
  const [drawerMode, setDrawerMode] = React.useState<'create' | 'upload'>('create');
  const [editingNote, setEditingNote] = React.useState<NoteResourceItem | null>(null);
  const [title, setTitle] = React.useState('');
  const [classLabel, setClassLabel] = React.useState(classOptions[0]?.value || 'Class 10-A');
  const [subjectName, setSubjectName] = React.useState(subjectOptions[0]?.value || 'Mathematics');
  const [resourceType, setResourceType] = React.useState('PDF Notes');
  const [bodyText, setBodyText] = React.useState(
    '## Key Concepts\n- Point 1: Define the main concept clearly.\n- Point 2: Write important formulas or laws.\n\n> **Exam Tip:** Practice solved examples before attempting exercises.\n\n---\n### Practice Questions\n- Question 1\n- Question 2',
  );
  const [fileUrl, setFileUrl] = React.useState('');
  const [uploadedFileName, setUploadedFileName] = React.useState('');
  const [uploadedDataUrl, setUploadedDataUrl] = React.useState('');
  const [formError, setFormError] = React.useState<string | null>(null);
  const [isSaving, setIsSaving] = React.useState(false);

  // Preview Drawer state
  const [previewNote, setPreviewNote] = React.useState<NoteResourceItem | null>(null);
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);

  const loadNotes = React.useCallback(async (signal?: AbortSignal) => {
    setIsLoading(true);
    setLoadError(false);
    try {
      const res = await apiClient.get(API_ENDPOINTS.TEACHING.RESOURCES, {
        params: { page_size: 100 },
        signal,
      });
      if (signal?.aborted) return;
      const rows = extractApiList<{
        id: string;
        resource_code: string;
        title: string;
        subject_name: string;
        class_label: string;
        resource_type: string;
        file_url?: string;
        uploaded_by_name?: string;
        created_at?: string;
        note_body?: string;
        pdf_name?: string;
      }>(res);
      setNotes(
        rows.map((r) => ({
          id: r.id,
          resourceCode: r.resource_code || r.id.slice(0, 8),
          title: r.title,
          subjectName: r.subject_name,
          classLabel: formatClassDisplay(r.class_label),
          resourceType: r.resource_type || 'PDF Notes',
          fileUrl: r.file_url || '',
          uploadedByName: r.uploaded_by_name || 'Faculty',
          createdAt: r.created_at || '',
          noteBody: r.note_body,
          pdfName: r.pdf_name,
        })),
      );
    } catch {
      if (!signal?.aborted) {
        setNotes([]);
        setLoadError(true);
      }
    } finally {
      if (!signal?.aborted) setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    const controller = new AbortController();
    void loadNotes(controller.signal);
    setLocalMap(readLocalNotesMap(schoolId));
    return () => controller.abort();
  }, [loadNotes, schoolId]);

  const resetForm = (nextMode: 'create' | 'upload' = 'create') => {
    setDrawerMode(nextMode);
    setEditingNote(null);
    setTitle('');
    setClassLabel(classFilter !== 'ALL' ? classFilter : classOptions[0]?.value || 'Class 10-A');
    setSubjectName(subjectOptions[0]?.value || 'Mathematics');
    setResourceType('PDF Notes');
    setBodyText(
      '## Key Concepts\n- Point 1: Define the main concept clearly.\n- Point 2: Write important formulas or laws.\n\n> **Exam Tip:** Practice solved examples before attempting exercises.\n\n---\n### Practice Questions\n- Question 1\n- Question 2',
    );
    setFileUrl('');
    setUploadedFileName('');
    setUploadedDataUrl('');
    setFormError(null);
  };

  const openEditNote = (note: NoteResourceItem) => {
    const local = localMap[note.resourceCode];
    setEditingNote(note);
    setTitle(note.title);
    setClassLabel(note.classLabel);
    setSubjectName(note.subjectName);
    setResourceType(note.resourceType);
    setFileUrl(note.fileUrl);
    if (note.pdfName || note.fileUrl || local?.mode === 'pdf') {
      setDrawerMode('upload');
      setUploadedFileName(note.pdfName || local?.fileName || '');
      setUploadedDataUrl(note.pdfName ? '' : local?.dataUrl || '');
    } else {
      setDrawerMode('create');
      setBodyText(note.noteBody || local?.body || '');
      setUploadedFileName('');
      setUploadedDataUrl('');
    }
    setFormError(null);
    onOpenDrawer();
  };

  const insertSnippet = (snippet: string) => {
    const el = textareaRef.current;
    if (!el) {
      setBodyText((prev) => `${prev}\n${snippet}`);
      return;
    }
    const start = el.selectionStart ?? bodyText.length;
    const end = el.selectionEnd ?? bodyText.length;
    const selected = bodyText.slice(start, end);
    const inserted = snippet.includes('{text}') ? snippet.replace('{text}', selected || 'Text') : snippet;
    const next = `${bodyText.slice(0, start)}${inserted}${bodyText.slice(end)}`;
    setBodyText(next);
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + inserted.length, start + inserted.length);
    }, 0);
  };

  const handleFileSelect = (file?: File | null) => {
    if (!file) return;
    if (!/\.pdf$/i.test(file.name)) {
      setFormError(t('Select a PDF file.', 'PDF फ़ाइल चुनें।'));
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setFormError(t('File must be 4 MB or smaller.', 'फ़ाइल अधिकतम 4 MB होनी चाहिए।'));
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = String(ev.target?.result || '');
      if (dataUrl) {
        setUploadedDataUrl(dataUrl);
        setUploadedFileName(file.name);
        if (!title.trim()) setTitle(file.name.replace(/\.[^.]+$/, ''));
        setFormError(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveNote = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!title.trim()) {
      setFormError(t('Note title is required.', 'नोट का शीर्षक आवश्यक है।'));
      return;
    }
    if (drawerMode === 'upload' && !uploadedDataUrl && !fileUrl.trim() && !editingNote?.pdfName) {
      setFormError(t('Upload a PDF file or paste a valid document link.', 'PDF फ़ाइल अपलोड करें या दस्तावेज़ लिंक पेस्ट करें।'));
      return;
    }
    if (drawerMode === 'upload' && fileUrl.trim() && !/^https?:\/\//i.test(fileUrl.trim())) {
      setFormError(t('Link must start with http:// or https://', 'लिंक http:// या https:// से शुरू होना चाहिए।'));
      return;
    }
    setFormError(null);
    setIsSaving(true);

    const code = editingNote?.resourceCode || `NOTE-${crypto.randomUUID()}`;
    const payload = {
      resource_code: code,
      title: title.trim(),
      subject_name: subjectName,
      class_label: normalizeClassLabel(classLabel) || classLabel,
      resource_type: resourceType,
      file_url: drawerMode === 'upload' && fileUrl.trim() ? fileUrl.trim() : '',
      uploaded_by_name: currentUser?.full_name || 'Faculty',
      note_body: drawerMode === 'create' ? bodyText : '',
      ...(uploadedDataUrl && drawerMode === 'upload'
        ? { pdf_data: uploadedDataUrl.split(',', 2)[1], pdf_name: uploadedFileName }
        : drawerMode === 'create' || fileUrl.trim()
          ? { pdf_data: '' }
          : {}),
    };

    try {
      if (editingNote) {
        await apiClient.patch(API_ENDPOINTS.TEACHING.RESOURCE_DETAIL(editingNote.id), payload);
      } else {
        await apiClient.post(API_ENDPOINTS.TEACHING.RESOURCES, payload);
      }

      const nextLocal = { ...localMap };
      delete nextLocal[code];
      setLocalMap(nextLocal);
      try {
        writeLocalNotesMap(schoolId, nextLocal);
      } catch {
        // The server copy is already saved.
      }

      await loadNotes();
      onCloseDrawer();
      addNotification({
        title: editingNote ? t('Note Updated', 'नोट अपडेट हुआ') : t('Note Saved', 'नोट सेव हुआ'),
        description: `${title.trim()} (${classLabel})`,
        type: 'success',
      });
      resetForm('create');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t('Unable to save note.', 'नोट सेव नहीं हो सका।'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || isDeleting) return;
    setIsDeleting(true);
    try {
      await apiClient.delete(API_ENDPOINTS.TEACHING.RESOURCE_DETAIL(deleteTarget.id));
      const nextLocal = { ...localMap };
      delete nextLocal[deleteTarget.resourceCode];
      setLocalMap(nextLocal);
      try {
        writeLocalNotesMap(schoolId, nextLocal);
      } catch {
        // Ignore storage errors
      }
      setDeleteTarget(null);
      await loadNotes();
      addNotification({
        title: t('Note Removed', 'नोट हटाया गया'),
        description: deleteTarget.title,
        type: 'success',
      });
    } catch (err) {
      addNotification({
        title: t('Delete Failed', 'हटाने में विफल'),
        description: err instanceof Error ? err.message : 'Unable to delete note.',
        type: 'error',
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const filteredNotes = React.useMemo(
    () => (classFilter === 'ALL' ? notes : notes.filter((n) => n.classLabel === classFilter)),
    [notes, classFilter],
  );

  return (
    <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-2">
      {isLoading ? (
        <div className="bg-white border border-border rounded-[4px] p-6 text-sm text-muted-foreground">
          {t('Loading notes…', 'नोट्स लोड हो रहे हैं…')}
        </div>
      ) : loadError ? (
        <div role="alert" className="bg-white border border-border rounded-[4px] p-4 flex items-center justify-between gap-2 text-xs text-destructive">
          <span>{t('Could not load study notes.', 'स्टडी नोट्स लोड नहीं हो सके।')}</span>
          <VFButton size="sm" variant="outline" className="h-8 rounded-[4px]" onClick={() => void loadNotes()}>
            {t('Retry', 'पुनः प्रयास')}
          </VFButton>
        </div>
      ) : filteredNotes.length === 0 ? (
        <VFEmptyState
          compact
          icon={<FileText className="h-5 w-5" />}
          title={t('No Study Notes Yet', 'अभी कोई नोट्स नहीं हैं')}
          description={t(
            'Create formatted notes, upload a PDF, or save a document link.',
            'फ़ॉर्मेट किए गए नोट्स बनाएँ, PDF अपलोड करें, या दस्तावेज़ लिंक सेव करें।',
          )}
          primaryAction={{
            label: t('Create / Upload Note', 'नोट बनाएं / अपलोड करें'),
            onClick: () => {
              resetForm('create');
              onOpenDrawer();
            },
          }}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {filteredNotes.map((note) => {
            const local: LocalNoteContent | undefined = note.noteBody
              ? { mode: 'formatted', body: note.noteBody }
              : localMap[note.resourceCode];
            const isFormatted = local?.mode === 'formatted' && Boolean(local.body);
            const isUploadedPdf = Boolean(note.pdfName) || (local?.mode === 'pdf' && Boolean(local.dataUrl));
            return (
              <div
                key={note.id}
                className="bg-white border border-border rounded-[4px] p-4 flex flex-col gap-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <VFBadge variant="outline" className="text-[11px] font-bold min-h-[22px] px-2 rounded-[3px]">
                      {note.classLabel}
                    </VFBadge>
                    <VFBadge variant="secondary" className="text-[10px] min-h-[22px] px-2 rounded-[3px]">
                      {note.resourceType}
                    </VFBadge>
                  </div>
                  <span className="font-mono text-[10px] text-muted-foreground shrink-0">
                    {note.resourceCode}
                  </span>
                </div>

                <div>
                  <h3 className="text-sm font-bold text-foreground line-clamp-1">{note.title}</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">{note.subjectName}</p>
                </div>

                {isUploadedPdf && (
                  <p className="text-[11px] font-mono text-slate-600 bg-slate-50 border border-border/70 rounded-[4px] px-2.5 py-1.5 truncate">
                    {note.pdfName || local?.fileName}
                  </p>
                )}

                {note.fileUrl && !isUploadedPdf && (
                  <p className="text-[11px] font-mono text-slate-600 bg-slate-50 border border-border/70 rounded-[4px] px-2.5 py-1.5 truncate">
                    {note.fileUrl}
                  </p>
                )}

                <div className="flex items-center justify-between gap-1.5 flex-wrap pt-2.5 border-t border-border/70 mt-auto">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {isFormatted && (
                      <>
                        <VFButton
                          size="sm"
                          variant="primary"
                          className="h-7 px-2.5 text-xs rounded-[4px]"
                          leftIcon={<FileText className="h-3 w-3" />}
                          onClick={() => setPreviewNote(note)}
                        >
                          {t('Open', 'खोलें')}
                        </VFButton>
                        <VFButton
                          size="sm"
                          variant="outline"
                          className="h-7 px-2.5 text-xs rounded-[4px]"
                          leftIcon={<Printer className="h-3 w-3" />}
                          onClick={() =>
                            printFormattedNotePdf({
                              schoolName: schoolProfile.name || 'AdarshFlow Academy',
                              title: note.title,
                              classLabel: note.classLabel,
                              subjectName: note.subjectName,
                              resourceType: note.resourceType,
                              teacherName: note.uploadedByName,
                              body: local.body || '',
                            })
                          }
                        >
                          PDF
                        </VFButton>
                      </>
                    )}
                    {note.pdfName ? (
                      <VFButton size="sm" leftIcon={<Download className="h-3 w-3" />} onClick={async () => {
                        try {
                          const { data } = await apiClient.get<Blob>(API_ENDPOINTS.TEACHING.RESOURCE_DETAIL(note.id), {
                            responseType: 'blob',
                          });
                          const url = URL.createObjectURL(data);
                          const link = document.createElement('a');
                          link.href = url;
                          link.download = note.pdfName || 'notes.pdf';
                          link.click();
                          setTimeout(() => URL.revokeObjectURL(url), 1000);
                        } catch {
                          addNotification({ title: t('PDF download failed', 'PDF डाउनलोड विफल'), type: 'error' });
                        }
                      }}>{t('Download', 'डाउनलोड')}</VFButton>
                    ) : isUploadedPdf && (
                      <a
                        href={local?.dataUrl}
                        download={local?.fileName || `${note.title}.pdf`}
                        className="inline-flex items-center gap-1 h-7 px-2.5 text-xs font-bold rounded-[4px] bg-primary text-white hover:bg-primary/90"
                      >
                        <Download className="h-3 w-3" />
                        {t('Download', 'डाउनलोड')}
                      </a>
                    )}
                    {note.fileUrl && (
                      <a
                        href={note.fileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 h-7 px-2.5 text-xs font-bold rounded-[4px] border border-border bg-white hover:bg-slate-50 text-foreground"
                      >
                        <ExternalLink className="h-3 w-3" />
                        {t('Open Link', 'लिंक खोलें')}
                      </a>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditNote(note)}
                      className="h-7 w-7 rounded-[4px] border border-border hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                      title={t('Edit', 'एडिट')}
                    >
                      <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(note)}
                      className="h-7 w-7 rounded-[4px] border border-rose-200 hover:bg-rose-50 flex items-center justify-center cursor-pointer"
                      title={t('Remove', 'हटाएं')}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-rose-700" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── Create / Upload Note Drawer ── */}
      <VFDrawer
        isOpen={isDrawerOpen}
        onClose={() => {
          onCloseDrawer();
          resetForm('create');
        }}
        title={editingNote ? t('Edit Study Note', 'नोट एडिट करें') : t('Add Study Notes / PDF', 'नोट्स / PDF जोड़ें')}
        description={t(
          'Format structured study notes and export to PDF, or upload an existing PDF file / document link.',
          'फ़ॉर्मेट किए गए नोट्स बनाकर PDF एक्सपोर्ट करें, या PDF फ़ाइल / लिंक जोड़ें।',
        )}
        className="max-w-3xl"
        bodyClassName="p-4 space-y-3.5"
        footerActions={
          <div className="flex items-center justify-between gap-2 w-full">
            <div>
              {drawerMode === 'create' && (
                <VFButton
                  size="sm"
                  variant="outline"
                  className="h-8 rounded-[4px]"
                  leftIcon={<Printer className="h-3.5 w-3.5" />}
                  disabled={!title.trim()}
                  onClick={() =>
                    printFormattedNotePdf({
                      schoolName: schoolProfile.name || 'AdarshFlow Academy',
                      title: title.trim(),
                      classLabel,
                      subjectName,
                      resourceType,
                      teacherName: currentUser?.full_name || 'Faculty',
                      body: bodyText,
                    })
                  }
                >
                  {t('Preview / Save PDF', 'PDF देखें / सेव करें')}
                </VFButton>
              )}
            </div>
            <div className="flex items-center gap-2">
              <VFButton
                size="sm"
                variant="outline"
                className="h-8 rounded-[4px]"
                onClick={() => {
                  onCloseDrawer();
                  resetForm('create');
                }}
              >
                {t('Cancel', 'रद्द करें')}
              </VFButton>
              <VFButton
                size="sm"
                variant="primary"
                className="h-8 rounded-[4px] font-bold"
                disabled={isSaving}
                onClick={() => handleSaveNote()}
              >
                {isSaving
                  ? t('Saving…', 'सेव हो रहा है…')
                  : editingNote
                    ? t('Update Note', 'अपडेट करें')
                    : t('Save Note', 'नोट सेव करें')}
              </VFButton>
            </div>
          </div>
        }
      >
        <form onSubmit={handleSaveNote} className="space-y-3.5">
          {/* Mode Toggle */}
          <VFTabs
            variant="pills"
            activeTabId={drawerMode}
            onTabChange={(id) => {
              setDrawerMode(id as 'create' | 'upload');
              setFormError(null);
            }}
            items={[
              {
                id: 'create',
                label: t('Create & Format PDF', 'नोट्स बनाकर PDF'),
                icon: <FilePlus2 />,
              },
              {
                id: 'upload',
                label: t('Upload PDF / Link', 'PDF अपलोड / लिंक'),
                icon: <Upload />,
              },
            ]}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <VFInput
                label={t('Note Title *', 'नोट शीर्षक *')}
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="e.g. Quadratic Equations — Summary Notes"
              />
            </div>
            <VFSelect
              label={t('Class', 'कक्षा')}
              size="sm"
              value={classLabel}
              onChange={(e) => setClassLabel(String(e.target.value))}
              options={classOptions}
            />
            <VFSelect
              label={t('Subject', 'विषय')}
              size="sm"
              value={subjectName}
              onChange={(e) => setSubjectName(String(e.target.value))}
              options={subjectOptions}
            />
          </div>

          <VFSelect
            label={t('Note Type', 'नोट प्रकार')}
            size="sm"
            value={resourceType}
            onChange={(e) => setResourceType(String(e.target.value))}
            wrapperClassName="w-48"
            options={[
              { label: 'PDF Notes', value: 'PDF Notes' },
              { label: 'Worksheet', value: 'Worksheet' },
              { label: 'Formula Sheet', value: 'Formula Sheet' },
              { label: 'Chapter Summary', value: 'Chapter Summary' },
            ]}
          />

          {drawerMode === 'create' ? (
            <div className="space-y-2">
              {/* Simple Formatting Toolbar */}
              <div className="flex items-center gap-1 flex-wrap bg-slate-100 border border-border rounded-[4px] p-1">
                <button type="button" onClick={() => insertSnippet('\n## Heading\n')} className="h-7 px-2 rounded-[3px] hover:bg-white text-xs font-bold flex items-center gap-1 cursor-pointer" title="Heading">
                  <Heading2 className="h-3.5 w-3.5" /> H2
                </button>
                <button type="button" onClick={() => insertSnippet('\n### Subheading\n')} className="h-7 px-2 rounded-[3px] hover:bg-white text-xs font-bold flex items-center gap-1 cursor-pointer" title="Subheading">
                  <Heading3 className="h-3.5 w-3.5" /> H3
                </button>
                <button type="button" onClick={() => insertSnippet('**{text}**')} className="h-7 px-2 rounded-[3px] hover:bg-white text-xs font-bold flex items-center gap-1 cursor-pointer" title="Bold">
                  <Bold className="h-3.5 w-3.5" />
                </button>
                <button type="button" onClick={() => insertSnippet('\n- Item 1\n- Item 2\n')} className="h-7 px-2 rounded-[3px] hover:bg-white text-xs font-bold flex items-center gap-1 cursor-pointer" title="Bullet list">
                  <List className="h-3.5 w-3.5" /> List
                </button>
                <button type="button" onClick={() => insertSnippet('\n> **Important:** Note text here\n')} className="h-7 px-2 rounded-[3px] hover:bg-white text-xs font-bold flex items-center gap-1 cursor-pointer" title="Highlight Box">
                  <Quote className="h-3.5 w-3.5" /> Callout
                </button>
                <button type="button" onClick={() => insertSnippet('\n---\n')} className="h-7 px-2 rounded-[3px] hover:bg-white text-xs font-bold flex items-center gap-1 cursor-pointer" title="Divider">
                  <Minus className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <VFTextarea
                  ref={textareaRef}
                  rows={12}
                  value={bodyText}
                  onChange={(e) => setBodyText(e.target.value)}
                  className="font-mono text-xs leading-relaxed"
                  placeholder={t('Write formatted notes here…', 'यहाँ फ़ॉर्मेट किए गए नोट्स लिखें…')}
                />
                <div className="border border-border rounded-[4px] bg-white p-3.5 max-h-[290px] overflow-y-auto no-scrollbar">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground pb-1.5 mb-2 border-b border-border/60">
                    {t('Live PDF Preview', 'लाइव PDF प्रीव्यू')}
                  </p>
                  <div
                    className="text-slate-900"
                    dangerouslySetInnerHTML={{ __html: renderFormattedNoteHtml(bodyText) }}
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <label className="flex flex-col items-center justify-center gap-2 p-7 rounded-[4px] border-2 border-dashed border-border bg-slate-50 hover:bg-slate-100 hover:border-primary/60 cursor-pointer transition-colors text-center">
                <Upload className="h-6 w-6 text-primary" />
                <span className="text-sm font-bold text-foreground">
                  {uploadedFileName || t('Click to upload a PDF file (max 4 MB)', 'PDF फ़ाइल अपलोड करने के लिए क्लिक करें (अधिकतम 4 MB)')}
                </span>
                <span className="text-xs text-muted-foreground">
                  {t('PDF files only', 'केवल PDF फ़ाइलें')}
                </span>
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  onChange={(e) => handleFileSelect(e.target.files?.[0])}
                />
              </label>

              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <span className="h-px bg-border flex-1" />
                <span>{t('OR SHARE DOCUMENT LINK', 'या दस्तावेज़ लिंक जोड़ें')}</span>
                <span className="h-px bg-border flex-1" />
              </div>

              <VFInput
                label={t('External PDF / Drive Link', 'बाहरी PDF / ड्राइव लिंक')}
                leftIcon={<Link2 className="h-4 w-4" />}
                value={fileUrl}
                onChange={(e) => {
                  setFileUrl(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="https://drive.google.com/..."
              />
            </div>
          )}

          {formError && (
            <p role="alert" className="text-xs font-medium text-destructive bg-rose-50 border border-rose-200 rounded-[4px] px-3 py-2">
              {formError}
            </p>
          )}
        </form>
      </VFDrawer>

      {/* ── View Formatted Note Drawer ── */}
      <VFDrawer
        isOpen={Boolean(previewNote)}
        onClose={() => setPreviewNote(null)}
        title={previewNote?.title || ''}
        description={previewNote ? `${previewNote.classLabel} · ${previewNote.subjectName} · ${previewNote.resourceType}` : ''}
        className="max-w-2xl"
        bodyClassName="p-5"
        footerActions={
          previewNote && (
            <div className="flex items-center justify-end gap-2 w-full">
              <VFButton
                size="sm"
                variant="outline"
                onClick={() => {
                  const target = previewNote;
                  setPreviewNote(null);
                  openEditNote(target);
                }}
                leftIcon={<Pencil className="h-3.5 w-3.5" />}
              >
                {t('Edit Note', 'एडिट करें')}
              </VFButton>
              <VFButton
                size="sm"
                leftIcon={<Printer className="h-3.5 w-3.5" />}
                onClick={() =>
                  printFormattedNotePdf({
                    schoolName: schoolProfile.name || 'AdarshFlow Academy',
                    title: previewNote.title,
                    classLabel: previewNote.classLabel,
                    subjectName: previewNote.subjectName,
                    resourceType: previewNote.resourceType,
                    teacherName: previewNote.uploadedByName,
                    body: previewNote.noteBody || localMap[previewNote.resourceCode]?.body || '',
                  })
                }
              >
                {t('Print / Save PDF', 'प्रिंट / PDF सेव करें')}
              </VFButton>
            </div>
          )
        }
      >
        {previewNote && (
          <VFCard bodyClassName="p-5 bg-white">
            <div
              className="text-slate-900"
              dangerouslySetInnerHTML={{
                __html: renderFormattedNoteHtml(previewNote.noteBody || localMap[previewNote.resourceCode]?.body || ''),
              }}
            />
          </VFCard>
        )}
      </VFDrawer>

      {/* ── Delete Note Confirm Modal ── */}
      <VFConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title={t('Remove Study Note?', 'नोट्स हटाएं?')}
        description={deleteTarget ? `"${deleteTarget.title}" will be removed from your notes library.` : ''}
        confirmLabel={t('Remove', 'हटाएं')}
        variant="danger"
        isLoading={isDeleting}
      />
    </div>
  );
}

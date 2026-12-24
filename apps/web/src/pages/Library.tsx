import { VFBadge, VFPageContainer } from '@vidyafloww/ui';
import { BookMarked } from 'lucide-react';
import { useTranslation } from '../hooks/useTranslation';

export default function Library() {
  const { lang } = useTranslation();
  const hi = lang === 'hi';

  return (
    <VFPageContainer className="overflow-hidden">
      <div className="flex-1 min-h-0 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-[4px] border border-border bg-white p-8 text-center space-y-3">
          <div className="mx-auto h-11 w-11 rounded-[4px] border border-border bg-slate-50 flex items-center justify-center text-slate-600">
            <BookMarked className="h-5 w-5" />
          </div>
          <div className="flex justify-center">
            <VFBadge variant="outline" className="rounded-[3px] text-[10px] font-bold uppercase tracking-wider">
              {hi ? 'अलग मॉड्यूल' : 'Separate Module'}
            </VFBadge>
          </div>
          <h2 className="text-base font-bold text-slate-900">
            {hi ? 'पुस्तकालय मॉड्यूल बाद में बनाया जाएगा' : 'Library Module Coming Later'}
          </h2>
          <p className="text-xs text-muted-foreground leading-relaxed">
            {hi
              ? 'पुस्तकालय को एक अलग स्वतंत्र सिस्टम के रूप में बाद में तैयार किया जाएगा।'
              : 'Library management will be built as a separate standalone module in a future release.'}
          </p>
        </div>
      </div>
    </VFPageContainer>
  );
}

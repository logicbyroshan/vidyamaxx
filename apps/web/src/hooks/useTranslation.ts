import * as React from 'react';
import { useGlobalStore } from '../stores/globalStore';
import { translate, TranslationKey } from '../lib/i18n';

/**
 * useTranslation — hook to access translations and current language.
 *
 * Usage:
 *   const { t, lang } = useTranslation();
 *   t('nav.students')  // → 'Students' or 'स्टूडेंट्स'
 */
export function useTranslation() {
  const lang = useGlobalStore((s) => s.language);

  const t = React.useCallback(
    (key: TranslationKey): string => translate(key, lang),
    [lang]
  );

  return { t, lang };
}

import type { SupportedLocale } from '@agenda/contracts';
import type { Locale } from 'date-fns';
import { enUS, ptBR as ptBRLocale } from 'date-fns/locale';
import i18n from 'i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import { initReactI18next } from 'react-i18next';

import { en } from './locales/en';
import { ptBR } from './locales/pt-BR';

export function normalizeLocale(language?: string): SupportedLocale {
  return language?.toLowerCase().startsWith('pt') ? 'pt-BR' : 'en';
}

export function getDateLocale(language?: string): Locale {
  return normalizeLocale(language) === 'pt-BR' ? ptBRLocale : enUS;
}

void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: en },
      'pt-BR': { translation: ptBR },
    },
    supportedLngs: ['en', 'pt-BR'],
    fallbackLng: 'en',
    interpolation: {
      escapeValue: false,
    },
    detection: {
      order: ['localStorage', 'navigator'],
      caches: ['localStorage'],
      lookupLocalStorage: 'agenda:lang',
    },
  });

function syncDocumentLang(language?: string) {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = normalizeLocale(language);
  }
}

syncDocumentLang(i18n.resolvedLanguage ?? i18n.language);
i18n.on('languageChanged', syncDocumentLang);

export { i18n };

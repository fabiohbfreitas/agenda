import { Select } from '@agenda/ui';
import { useTranslation } from 'react-i18next';

import { normalizeLocale } from './i18n';

export function LanguageSwitcher() {
  const { i18n, t } = useTranslation();
  const current = normalizeLocale(i18n.resolvedLanguage ?? i18n.language);

  return (
    <div className="w-24 shrink-0">
      <Select
        aria-label={t('common.language')}
        value={current}
        onChange={(event) => {
          void i18n.changeLanguage(event.target.value);
        }}
        className="h-8 pr-7 pl-2.5 text-xs font-medium"
      >
        <option value="en">EN</option>
        <option value="pt-BR">PT-BR</option>
      </Select>
    </div>
  );
}

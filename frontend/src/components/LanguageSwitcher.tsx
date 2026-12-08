import { SegmentedControl } from '@mantine/core'
import { useTranslation } from 'react-i18next'

import { SUPPORTED_LANGUAGES, type SupportedLanguage } from '../i18n'

const LABELS: Record<SupportedLanguage, string> = {
  'pt-BR': 'PT-BR',
  en: 'EN',
}

export function LanguageSwitcher() {
  const { t, i18n } = useTranslation()
  const current = SUPPORTED_LANGUAGES.find((lng) => i18n.resolvedLanguage === lng) ?? 'pt-BR'

  return (
    <SegmentedControl
      aria-label={t('language.label')}
      size="xs"
      value={current}
      onChange={(lng) => void i18n.changeLanguage(lng)}
      data={SUPPORTED_LANGUAGES.map((lng) => ({ value: lng, label: LABELS[lng] }))}
    />
  )
}

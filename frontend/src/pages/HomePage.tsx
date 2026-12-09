import { Card, Stack, Text, Title } from '@mantine/core'
import { useTranslation } from 'react-i18next'

import { useAuth } from '../auth/useAuth'
import { HealthStatus } from '../components/HealthStatus'

export function HomePage() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const firstName = user?.full_name.split(' ')[0] ?? ''

  return (
    <Stack py="md">
      <Title order={2}>{t('home.greeting', { name: firstName })}</Title>
      <Text c="dimmed">{t('app.subtitle')}</Text>
      <Card withBorder>
        <Text>{t('home.comingSoon')}</Text>
      </Card>
      <HealthStatus />
    </Stack>
  )
}

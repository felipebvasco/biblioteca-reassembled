import { Alert, Anchor, Card, Stack, Text, Title } from '@mantine/core'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { useActiveContext } from '../auth/useActiveContext'
import { useAuth } from '../auth/useAuth'
import { useContextLabel } from '../components/contextLabel'
import { HealthStatus } from '../components/HealthStatus'

export function HomePage() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { active } = useActiveContext()
  const contextLabel = useContextLabel()
  const firstName = user?.full_name.split(' ')[0] ?? ''

  return (
    <Stack py="md">
      <Title order={2}>{t('home.greeting', { name: firstName })}</Title>
      <Text c="dimmed">{t('home.actingAs', { context: contextLabel(active) })}</Text>

      {active.kind === 'visitor' && (
        <Alert color="teal" title={t('home.visitorTitle')}>
          {t('home.visitorText')}{' '}
          <Anchor component={Link} to="/libraries">
            {t('home.browseLibraries')}
          </Anchor>
        </Alert>
      )}

      <Card withBorder>
        <Text>{t('home.comingSoon')}</Text>
      </Card>
      <HealthStatus />
    </Stack>
  )
}

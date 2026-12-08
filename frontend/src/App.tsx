import { AppShell, Container, Group, Stack, Text, Title } from '@mantine/core'
import { useTranslation } from 'react-i18next'

import { HealthStatus } from './components/HealthStatus'
import { LanguageSwitcher } from './components/LanguageSwitcher'

export default function App() {
  const { t } = useTranslation()

  return (
    <AppShell header={{ height: 60 }} padding="md">
      <AppShell.Header>
        <Group h="100%" px="md" justify="space-between">
          <Title order={3}>{t('app.title')}</Title>
          <LanguageSwitcher />
        </Group>
      </AppShell.Header>

      <AppShell.Main>
        <Container size="sm">
          <Stack>
            <Text c="dimmed">{t('app.subtitle')}</Text>
            <HealthStatus />
          </Stack>
        </Container>
      </AppShell.Main>
    </AppShell>
  )
}

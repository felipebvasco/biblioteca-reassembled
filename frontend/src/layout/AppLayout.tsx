import { Anchor, AppShell, Button, Container, Group, Text, Title } from '@mantine/core'
import { useTranslation } from 'react-i18next'
import { Link, Outlet, useNavigate } from 'react-router'

import { useAuth } from '../auth/useAuth'
import { LanguageSwitcher } from '../components/LanguageSwitcher'

export function AppLayout() {
  const { t } = useTranslation()
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  async function handleLogout() {
    await logout()
    await navigate('/login')
  }

  return (
    <AppShell header={{ height: 60 }} padding="md">
      <AppShell.Header>
        <Group h="100%" px="md" justify="space-between" wrap="nowrap">
          <Anchor component={Link} to="/" underline="never" c="inherit">
            <Title order={3}>{t('app.title')}</Title>
          </Anchor>
          <Group gap="sm" wrap="nowrap">
            {user && (
              <>
                <Text size="sm" visibleFrom="sm">
                  {user.full_name}
                </Text>
                <Button variant="subtle" size="xs" onClick={() => void handleLogout()}>
                  {t('auth.logout')}
                </Button>
              </>
            )}
            <LanguageSwitcher />
          </Group>
        </Group>
      </AppShell.Header>

      <AppShell.Main>
        <Container size="md">
          <Outlet />
        </Container>
      </AppShell.Main>
    </AppShell>
  )
}

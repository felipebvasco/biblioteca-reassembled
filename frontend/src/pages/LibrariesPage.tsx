import { Alert, Badge, Button, Card, Group, Loader, Modal, SimpleGrid, Stack, Text, TextInput, Title } from '@mantine/core'
import { useDebouncedValue } from '@mantine/hooks'
import { notifications } from '@mantine/notifications'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ApiError } from '../api/client'
import { librariesApi, type LibrarySummary } from '../api/libraries'
import { useActiveContext } from '../auth/useActiveContext'
import { useAuth } from '../auth/useAuth'
import { useApiData } from '../hooks/useApiData'

/** Browse active libraries; join immediately or leave. */
export function LibrariesPage() {
  const { t } = useTranslation()
  const { user, refresh } = useAuth()
  const { setActive } = useActiveContext()
  const [search, setSearch] = useState('')
  const [query] = useDebouncedValue(search, 300)
  const { data: libraries, reload } = useApiData(() => librariesApi.list(query), query)
  const [error, setError] = useState<string | null>(null)
  const [leaving, setLeaving] = useState<LibrarySummary | null>(null)
  const [busyId, setBusyId] = useState<number | null>(null)

  async function run(library: LibrarySummary, action: 'join' | 'leave') {
    setBusyId(library.id)
    setError(null)
    try {
      await librariesApi[action](library.id)
      reload()
      await refresh()
      if (action === 'join') setActive(`member:${library.id}`)
      notifications.show({
        color: 'green',
        message: t(action === 'join' ? 'libraries.joined' : 'libraries.left', {
          name: library.name,
        }),
      })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('errors.unexpected'))
    } finally {
      setBusyId(null)
      setLeaving(null)
    }
  }

  return (
    <Stack py="md">
      <Title order={2}>{t('libraries.title')}</Title>
      <Text c="dimmed">{t('libraries.subtitle')}</Text>

      {user && !user.profile_complete && (
        <Alert color="yellow">{t('libraries.profileIncomplete')}</Alert>
      )}
      {error && <Alert color="red">{error}</Alert>}

      <TextInput
        placeholder={t('libraries.searchPlaceholder')}
        aria-label={t('libraries.searchPlaceholder')}
        value={search}
        onChange={(e) => setSearch(e.currentTarget.value)}
      />

      {libraries === null ? (
        <Loader />
      ) : libraries.length === 0 ? (
        <Text c="dimmed">{t('libraries.empty')}</Text>
      ) : (
        <SimpleGrid cols={{ base: 1, sm: 2, md: 3 }}>
          {libraries.map((library) => (
            <Card key={library.id} withBorder>
              <Stack gap="xs" h="100%" justify="space-between">
                <div>
                  <Group justify="space-between" wrap="nowrap">
                    <Text fw={600}>{library.name}</Text>
                    {library.is_member && <Badge color="teal">{t('libraries.memberBadge')}</Badge>}
                  </Group>
                  <Text size="sm" c="dimmed">
                    {library.city} - {library.state}
                  </Text>
                </div>
                {library.is_member ? (
                  <Button
                    variant="light"
                    color="red"
                    loading={busyId === library.id}
                    onClick={() => setLeaving(library)}
                  >
                    {t('libraries.leave')}
                  </Button>
                ) : (
                  <Button loading={busyId === library.id} onClick={() => void run(library, 'join')}>
                    {t('libraries.join')}
                  </Button>
                )}
              </Stack>
            </Card>
          ))}
        </SimpleGrid>
      )}

      <Modal
        opened={leaving !== null}
        onClose={() => setLeaving(null)}
        title={t('libraries.leaveTitle')}
      >
        <Stack>
          <Text>{t('libraries.leaveConfirm', { name: leaving?.name })}</Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setLeaving(null)}>
              {t('common.cancel')}
            </Button>
            <Button color="red" onClick={() => leaving && void run(leaving, 'leave')}>
              {t('libraries.leave')}
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  )
}

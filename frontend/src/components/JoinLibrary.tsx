import { Alert, Button, Group, Modal, Stack, Text } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ApiError } from '../api/client'
import { librariesApi } from '../api/libraries'
import { useAuth } from '../auth/useAuth'
import { useApiData } from '../hooks/useApiData'

interface Props {
  libraryId: number
  /** banner: top of the catalog; page: in place of the borrow button on a book page;
   * card: the same on a magazine issue card. */
  variant?: 'banner' | 'page' | 'card'
}

/**
 * "Tornar-se membro" for people browsing a library they have not joined. Adults join at
 * once; members aged 15-17 send a request the library approves with their guardian.
 * Shows the pending or rejected request instead when there is one. Renders nothing for
 * members and staff.
 */
export function JoinLibrary({ libraryId, variant = 'banner' }: Props) {
  const { t } = useTranslation()
  const { user, refresh } = useAuth()
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const isMember = user?.memberships.some((m) => m.library_id === libraryId) ?? false
  const isStaff = user?.staff_roles.some((s) => s.library_id === libraryId) ?? false
  const skip = !user || isMember || isStaff
  const { data: status, reload } = useApiData(
    () => (skip ? Promise.resolve(null) : librariesApi.membership(libraryId)),
    `${libraryId}/${skip}`,
  )

  if (skip || !status || status.is_member) return null

  const compact = variant !== 'banner'
  const libraryName = status.name

  if (status.request_status === 'pending') {
    return (
      <Alert color="yellow" title={t('libraries.pendingBadge')} p={compact ? 'xs' : undefined}>
        {t('libraries.pendingHint')}
      </Alert>
    )
  }

  if (!user.profile_complete) {
    return (
      <Alert color="yellow" p={compact ? 'xs' : undefined}>
        {t('libraries.profileIncomplete')}
      </Alert>
    )
  }

  async function join() {
    setBusy(true)
    try {
      const result = await librariesApi.join(libraryId)
      if (result?.status === 'pending') {
        notifications.show({ color: 'blue', message: result.detail, autoClose: 10000 })
        reload()
      } else {
        notifications.show({
          color: 'green',
          message: t('libraries.joined', { name: libraryName }),
        })
        await refresh()
      }
    } catch (err) {
      notifications.show({
        color: 'red',
        autoClose: 8000,
        message: err instanceof ApiError ? err.message : t('errors.unexpected'),
      })
    } finally {
      setBusy(false)
      setConfirming(false)
    }
  }

  const rejected = status.request_status === 'rejected'
  const label = t(
    !user.is_minor ? 'join.button' : rejected ? 'libraries.requestAgain' : 'libraries.requestJoin',
  )

  const button = (
    <Button
      size={variant === 'card' ? 'sm' : 'md'}
      onClick={() => setConfirming(true)}
      style={{ alignSelf: 'flex-start', flexShrink: 0 }}
    >
      {label}
    </Button>
  )

  return (
    <>
      {compact ? (
        <Stack gap={8}>
          <Text size="sm" fw={600}>
            {t('borrow.joinFirst')}
          </Text>
          {rejected && (
            <Text size="sm" c="red">
              {t('libraries.rejected', { reason: status.rejection_reason })}
            </Text>
          )}
          {button}
        </Stack>
      ) : (
        <Alert color="lilac" variant="light">
          <Group justify="space-between" align="center" gap="sm">
            <Stack gap={2} style={{ flex: 1, minWidth: 220 }}>
              <Text fw={700}>{t('join.bannerTitle', { name: libraryName })}</Text>
              <Text size="sm">{t('join.bannerText')}</Text>
              {rejected && (
                <Text size="sm" c="red">
                  {t('libraries.rejected', { reason: status.rejection_reason })}
                </Text>
              )}
            </Stack>
            {button}
          </Group>
        </Alert>
      )}
      <Modal opened={confirming} onClose={() => setConfirming(false)} title={label}>
        <Stack>
          <Text>{t('join.confirm', { name: libraryName })}</Text>
          <Text size="sm" c="dimmed">
            {t(user.is_minor ? 'join.confirmMinor' : 'join.confirmAdult')}
          </Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setConfirming(false)}>
              {t('common.cancel')}
            </Button>
            <Button loading={busy} onClick={() => void join()}>
              {label}
            </Button>
          </Group>
        </Stack>
      </Modal>
    </>
  )
}

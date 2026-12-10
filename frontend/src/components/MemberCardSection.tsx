import { Box, Button, Group, Modal, Stack, Text } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { cardsApi, initials } from '../api/cards'
import { ApiError } from '../api/client'

/** The member's photo (or initials) at the desk, so staff can check who they are. */
export function MemberAvatar({
  libraryId,
  member,
  size = 56,
}: {
  libraryId: number
  member: { id: number; full_name: string; has_photo: boolean }
  size?: number
}) {
  const { t } = useTranslation()
  if (member.has_photo) {
    return (
      <img
        src={cardsApi.memberPhotoUrl(libraryId, member.id)}
        alt={t('card.photoAlt', { name: member.full_name })}
        width={size}
        height={size}
        style={{ borderRadius: '50%', objectFit: 'cover', flex: 'none' }}
      />
    )
  }
  return (
    <Box
      aria-hidden="true"
      w={size}
      h={size}
      style={{
        flex: 'none',
        borderRadius: '50%',
        border: '2px solid var(--hub-input-border)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontWeight: 800,
      }}
    >
      {initials(member.full_name)}
    </Box>
  )
}

type Confirm = 'regenerate' | 'photo' | null

/** In the Balcão member panel: a new card number (old one stops) and removing the photo. */
export function MemberCardSection({
  libraryId,
  member,
  number,
  onChange,
}: {
  libraryId: number
  member: { id: number; full_name: string; has_photo: boolean }
  number: string
  onChange: () => void
}) {
  const { t } = useTranslation()
  const [confirm, setConfirm] = useState<Confirm>(null)
  const [busy, setBusy] = useState(false)

  async function run() {
    setBusy(true)
    try {
      if (confirm === 'regenerate') {
        const card = await cardsApi.regenerate(libraryId, member.id)
        notifications.show({
          color: 'green',
          message: t('card.regenerated', { number: card.number }),
        })
      } else {
        await cardsApi.removeMemberPhoto(libraryId, member.id)
        notifications.show({ color: 'green', message: t('card.photoRemovedStaff') })
      }
      setConfirm(null)
      onChange()
    } catch (err) {
      notifications.show({
        color: 'red',
        message: err instanceof ApiError ? err.message : t('errors.unexpected'),
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Stack gap="xs" pt="sm" style={{ borderTop: '2px solid var(--hub-segment-bg)' }}>
      <Text fw={700} size="sm">
        {t('card.staffTitle', { number })}
      </Text>
      <Group gap="xs">
        <Button size="xs" variant="outline" color="red" onClick={() => setConfirm('regenerate')}>
          {t('card.regenerate')}
        </Button>
        {member.has_photo && (
          <Button size="xs" variant="outline" onClick={() => setConfirm('photo')}>
            {t('card.removePhoto')}
          </Button>
        )}
      </Group>
      <Modal
        opened={confirm !== null}
        onClose={() => setConfirm(null)}
        title={confirm === 'regenerate' ? t('card.regenerate') : t('card.removePhoto')}
        centered
      >
        <Stack>
          <Text>
            {confirm === 'regenerate'
              ? t('card.regenerateConfirm', { name: member.full_name })
              : t('card.removePhotoConfirm', { name: member.full_name })}
          </Text>
          <Group justify="flex-end">
            <Button variant="subtle" onClick={() => setConfirm(null)}>
              {t('common.cancel')}
            </Button>
            <Button color="red" loading={busy} onClick={() => void run()}>
              {confirm === 'regenerate' ? t('card.regenerate') : t('card.removePhoto')}
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  )
}

import { Anchor, Button, Group, Modal, Stack, Text } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { ApiError } from '../api/client'
import { loansApi, type Loan, type MyLoan } from '../api/loans'
import { useAuth } from '../auth/useAuth'
import { useApiData } from '../hooks/useApiData'
import { shortDate } from '../utils/dates'
import { DueCountdown } from './DueCountdown'

interface Props {
  libraryId: number
  /** What a request asks for: the book or the magazine issue. */
  request: () => Promise<Loan>
  myLoan: MyLoan | null | undefined
  available: number
  restricted: boolean
  active: boolean
  onChange: () => void
  compact?: boolean
}

/**
 * The member's way to borrow: "Pedir empréstimo" holds a copy until the end of the
 * pickup window; staff hand it over at the counter. Shows the open request or loan
 * instead when there is one, and why borrowing is not possible otherwise.
 */
export function BorrowPanel({
  libraryId,
  request,
  myLoan,
  available,
  restricted,
  active,
  onChange,
  compact = false,
}: Props) {
  const { t, i18n } = useTranslation()
  const { user } = useAuth()
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const isMember = user?.memberships.some((m) => m.library_id === libraryId) ?? false
  const { data: rules } = useApiData(
    () => (confirming ? loansApi.settings(libraryId) : Promise.resolve(null)),
    `${libraryId}/${confirming}`,
  )
  const language = i18n.resolvedLanguage ?? 'pt-BR'

  if (myLoan) {
    return (
      <Stack gap={6}>
        {myLoan.status === 'requested' ? (
          <>
            <Text size="sm" fw={700}>
              {t('borrow.requested')}
            </Text>
            <DueCountdown date={myLoan.hold_until} kind="pickup" compact={compact} />
          </>
        ) : (
          <>
            <Text size="sm" fw={700}>
              {t('borrow.onLoan')}
            </Text>
            {myLoan.due_date && <DueCountdown date={myLoan.due_date} compact={compact} />}
          </>
        )}
        <Anchor component={Link} to="/loans" size="sm">
          {t('borrow.seeMyLoans')}
        </Anchor>
      </Stack>
    )
  }

  if (restricted || !active) return null

  if (!isMember) {
    return (
      <Text size="sm" c="dimmed">
        {t('borrow.joinFirst')}{' '}
        <Anchor component={Link} to="/libraries" size="sm">
          {t('borrow.seeLibraries')}
        </Anchor>
      </Text>
    )
  }

  async function confirm() {
    setBusy(true)
    try {
      const loan = await request()
      notifications.show({
        color: 'green',
        autoClose: 8000,
        message: t('borrow.done', { date: shortDate(loan.hold_until, language) }),
      })
      onChange()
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

  return (
    <>
      <Button
        size={compact ? 'xs' : 'md'}
        disabled={available === 0}
        onClick={() => setConfirming(true)}
        style={{ alignSelf: 'flex-start' }}
      >
        {available === 0 ? t('borrow.noneAvailable') : t('borrow.request')}
      </Button>
      <Modal opened={confirming} onClose={() => setConfirming(false)} title={t('borrow.request')}>
        <Stack>
          {rules ? (
            <Text>
              {t('borrow.explain', {
                count: rules.pickup_days,
                days: rules.loan_days,
                renewals: rules.renewals_allowed,
              })}
            </Text>
          ) : (
            <Text c="dimmed">…</Text>
          )}
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setConfirming(false)}>
              {t('common.cancel')}
            </Button>
            <Button loading={busy} onClick={() => void confirm()}>
              {t('borrow.confirm')}
            </Button>
          </Group>
        </Stack>
      </Modal>
    </>
  )
}

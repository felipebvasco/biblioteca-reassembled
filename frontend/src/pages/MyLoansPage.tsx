import {
  Alert,
  Anchor,
  Badge,
  Box,
  Button,
  Card,
  Group,
  Loader,
  Modal,
  SegmentedControl,
  Stack,
  Table,
  Text,
  Title,
} from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { formatRegistration } from '../api/catalog'
import { ApiError } from '../api/client'
import { loansApi, type Loan } from '../api/loans'
import { BookCover } from '../components/BookCover'
import { DueCountdown } from '../components/DueCountdown'
import { useApiData } from '../hooks/useApiData'
import { daysUntil, shortDate } from '../utils/dates'
import { itemLink, itemTitle } from '../utils/loans'

/** The member's requests and loans in every library, and their history. */
export function MyLoansPage() {
  const { t } = useTranslation()
  const [scope, setScope] = useState<'current' | 'history'>('current')
  const { data: loans, reload } = useApiData(() => loansApi.mine(scope), scope)

  return (
    <Stack py="md">
      <Title order={2}>{t('myLoans.title')}</Title>
      <SegmentedControl
        value={scope}
        onChange={(value) => setScope(value as 'current' | 'history')}
        data={[
          { value: 'current', label: t('myLoans.current') },
          { value: 'history', label: t('myLoans.history') },
        ]}
        aria-label={t('myLoans.title')}
        style={{ alignSelf: 'flex-start' }}
      />
      {loans === null ? (
        <Loader />
      ) : loans.length === 0 ? (
        <Text c="dimmed" py="lg">
          {t(scope === 'current' ? 'myLoans.empty' : 'myLoans.emptyHistory')}
        </Text>
      ) : scope === 'current' ? (
        <Stack>
          {loans.map((loan) => (
            <LoanCard key={loan.id} loan={loan} onChange={reload} />
          ))}
        </Stack>
      ) : (
        <HistoryTable loans={loans} />
      )}
    </Stack>
  )
}

function LoanCard({ loan, onChange }: { loan: Loan; onChange: () => void }) {
  const { t, i18n } = useTranslation()
  const [confirm, setConfirm] = useState<'renew' | 'cancel' | null>(null)
  const [busy, setBusy] = useState(false)
  const language = i18n.resolvedLanguage ?? 'pt-BR'
  const late = loan.status === 'active' && loan.due_date !== null && daysUntil(loan.due_date) < 0

  async function run() {
    setBusy(true)
    try {
      if (confirm === 'renew') {
        const renewed = await loansApi.renew(loan.id)
        notifications.show({
          color: 'green',
          message: t('myLoans.renewed', { date: shortDate(renewed.due_date ?? '', language) }),
        })
      } else {
        await loansApi.cancel(loan.id)
        notifications.show({ color: 'green', message: t('myLoans.cancelled') })
      }
      onChange()
    } catch (err) {
      notifications.show({
        color: 'red',
        autoClose: 8000,
        message: err instanceof ApiError ? err.message : t('errors.unexpected'),
      })
    } finally {
      setBusy(false)
      setConfirm(null)
    }
  }

  return (
    <Card>
      <Group align="flex-start" wrap="nowrap" gap="md">
        <Box w={64} style={{ flexShrink: 0 }}>
          <BookCover src={loan.item.cover_url} title={loan.item.title} />
        </Box>
        <Stack gap={6} style={{ flex: 1, minWidth: 0 }}>
          <div>
            <Anchor component={Link} to={itemLink(loan)} fw={700} c="inherit">
              {itemTitle(loan, t)}
            </Anchor>
            <Text size="sm" c="dimmed">
              {loan.library.name} · {t('myLoans.copy', { number: formatRegistration(loan.registration_number) })}
            </Text>
          </div>
          {loan.status === 'requested' ? (
            <>
              <Badge color="lilac" variant="light" style={{ alignSelf: 'flex-start' }}>
                {t('myLoans.waitingPickup')}
              </Badge>
              <DueCountdown date={loan.hold_until} kind="pickup" />
              <Text size="xs" c="dimmed">
                {t('myLoans.pickupHint')}
              </Text>
            </>
          ) : (
            loan.due_date && (
              <>
                <DueCountdown date={loan.due_date} />
                {late ? (
                  <Alert color="red" p="xs">
                    {t('myLoans.lateHint')}
                  </Alert>
                ) : (
                  <Text size="xs" c="dimmed">
                    {loan.renewals_left > 0
                      ? t('myLoans.renewalsLeft', { count: loan.renewals_left })
                      : t('myLoans.noRenewals')}
                  </Text>
                )}
              </>
            )
          )}
          <Group gap="xs">
            {loan.can_renew && (
              <Button size="xs" onClick={() => setConfirm('renew')}>
                {t('myLoans.renew')}
              </Button>
            )}
            {loan.status === 'requested' && (
              <Button size="xs" variant="light" color="red" onClick={() => setConfirm('cancel')}>
                {t('myLoans.cancel')}
              </Button>
            )}
          </Group>
        </Stack>
      </Group>
      <Modal
        opened={confirm !== null}
        onClose={() => setConfirm(null)}
        title={t(confirm === 'renew' ? 'myLoans.renew' : 'myLoans.cancel')}
      >
        <Stack>
          <Text>
            {confirm === 'renew'
              ? t('myLoans.renewConfirm', { title: itemTitle(loan, t) })
              : t('myLoans.cancelConfirm', { title: itemTitle(loan, t) })}
          </Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setConfirm(null)}>
              {t('common.back')}
            </Button>
            <Button
              color={confirm === 'cancel' ? 'red' : undefined}
              loading={busy}
              onClick={() => void run()}
            >
              {t(confirm === 'renew' ? 'myLoans.renew' : 'myLoans.cancel')}
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Card>
  )
}

const STATUS_COLORS: Record<string, string> = {
  returned: 'green',
  cancelled: 'gray',
  expired: 'yellow',
}

function HistoryTable({ loans }: { loans: Loan[] }) {
  const { t, i18n } = useTranslation()
  const language = i18n.resolvedLanguage ?? 'pt-BR'
  const when = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(language) : '—')
  return (
    <Card p={0}>
      <Table.ScrollContainer minWidth={560}>
        <Table verticalSpacing="sm" horizontalSpacing="md">
          <Table.Thead>
            <Table.Tr>
              <Table.Th>{t('myLoans.item')}</Table.Th>
              <Table.Th>{t('myLoans.library')}</Table.Th>
              <Table.Th>{t('myLoans.pickedUp')}</Table.Th>
              <Table.Th>{t('myLoans.returned')}</Table.Th>
              <Table.Th>{t('myLoans.status')}</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {loans.map((loan) => (
              <Table.Tr key={loan.id}>
                <Table.Td>
                  <Anchor component={Link} to={itemLink(loan)} size="sm">
                    {itemTitle(loan, t)}
                  </Anchor>
                </Table.Td>
                <Table.Td>{loan.library.name}</Table.Td>
                <Table.Td>{when(loan.picked_up_at)}</Table.Td>
                <Table.Td>{when(loan.returned_at)}</Table.Td>
                <Table.Td>
                  <Badge color={STATUS_COLORS[loan.status] ?? 'gray'} variant="light">
                    {t(`loanStatus.${loan.status}`)}
                  </Badge>
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
    </Card>
  )
}

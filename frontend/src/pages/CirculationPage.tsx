import {
  Alert,
  Badge,
  Button,
  Card,
  Group,
  Loader,
  Modal,
  NumberInput,
  Select,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  Title,
  UnstyledButton,
} from '@mantine/core'
import { useDebouncedValue } from '@mantine/hooks'
import { notifications } from '@mantine/notifications'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'

import { COPY_CONDITIONS, formatRegistration, type CopyCondition } from '../api/catalog'
import { ApiError } from '../api/client'
import { loansApi, type CopyLookup, type StaffLoan } from '../api/loans'
import { useAuth } from '../auth/useAuth'
import { DueCountdown } from '../components/DueCountdown'
import { BarcodeIcon, SearchIcon } from '../components/icons'
import { useApiData } from '../hooks/useApiData'
import { formatCpf } from '../utils/br'
import { itemTitle } from '../utils/loans'

type Check = { loan: StaffLoan; action: 'pickup' | 'return' }

/** The counter: hand over requested items, register returns, see what is late. */
export function CirculationPage() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const libraryId = Number(useParams().libraryId)
  const libraryName = user?.staff_roles.find((s) => s.library_id === libraryId)?.library_name
  const [version, setVersion] = useState(0)
  const [memberId, setMemberId] = useState<number | null>(null)
  const [copy, setCopy] = useState<CopyLookup | null>(null)
  const [check, setCheck] = useState<Check | null>(null)

  const { data: overview } = useApiData(
    () => loansApi.overview(libraryId),
    `${libraryId}/${version}`,
  )
  const { data: panel } = useApiData(
    () => (memberId ? loansApi.member(libraryId, memberId) : Promise.resolve(null)),
    `${libraryId}/${memberId}/${version}`,
  )

  async function refresh() {
    setVersion((v) => v + 1)
    if (copy) {
      setCopy(await loansApi.findCopy(libraryId, copy.registration_number).catch(() => null))
    }
  }

  async function cancel(loan: StaffLoan) {
    try {
      await loansApi.staffCancel(libraryId, loan.id)
      notifications.show({ color: 'green', message: t('circulation.cancelled') })
      void refresh()
    } catch (err) {
      notifications.show({
        color: 'red',
        message: err instanceof ApiError ? err.message : t('errors.unexpected'),
      })
    }
  }

  const rowProps = {
    onPickup: (loan: StaffLoan) => setCheck({ loan, action: 'pickup' }),
    onReturn: (loan: StaffLoan) => setCheck({ loan, action: 'return' }),
    onCancel: (loan: StaffLoan) => void cancel(loan),
  }

  return (
    <Stack py="md">
      <div>
        <Title order={2}>{t('circulation.title')}</Title>
        <Text c="dimmed">{libraryName}</Text>
      </div>

      <SimpleGrid cols={{ base: 1, md: 2 }}>
        <MemberSearch libraryId={libraryId} onSelect={setMemberId} />
        <CopySearch libraryId={libraryId} onFound={setCopy} />
      </SimpleGrid>

      {memberId && panel === null && <Loader size="sm" />}
      {panel && (
        <Card>
          <Stack gap="sm">
            <Group justify="space-between">
              <div>
                <Group gap="xs">
                  <Title order={4}>{panel.member.full_name}</Title>
                  {panel.member.is_minor && <Badge color="lilac">{t('circulation.minor')}</Badge>}
                </Group>
                <Text size="sm" c="dimmed">
                  CPF {formatCpf(panel.member.cpf)} ·{' '}
                  {t('circulation.itemsOf', {
                    count: panel.loans.length,
                    max: panel.max_active,
                  })}
                </Text>
              </div>
              <Button variant="subtle" size="xs" onClick={() => setMemberId(null)}>
                {t('circulation.close')}
              </Button>
            </Group>
            {panel.has_overdue && <Alert color="red">{t('circulation.memberOverdue')}</Alert>}
            {panel.loans.length === 0 ? (
              <Text c="dimmed">{t('circulation.memberNothing')}</Text>
            ) : (
              panel.loans.map((loan) => (
                <LoanRow key={loan.id} loan={loan} showMember={false} {...rowProps} />
              ))
            )}
          </Stack>
        </Card>
      )}

      {copy && (
        <Card>
          <Stack gap="sm">
            <Group justify="space-between">
              <div>
                <Title order={4}>
                  {formatRegistration(copy.registration_number)} · {copy.title}
                </Title>
                <Text size="sm" c="dimmed">
                  {copy.kind === 'issue'
                    ? t('magazines.issueNumber', { number: copy.detail })
                    : copy.detail}{' '}
                  · {t(`catalog.condition.${copy.condition}`)}
                  {!copy.is_active && ` · ${t('catalog.inactive')}`}
                </Text>
              </div>
              <Button variant="subtle" size="xs" onClick={() => setCopy(null)}>
                {t('circulation.close')}
              </Button>
            </Group>
            {copy.loan ? (
              <LoanRow loan={copy.loan} showMember {...rowProps} />
            ) : (
              <Text c="dimmed">{t('circulation.copyFree')}</Text>
            )}
          </Stack>
        </Card>
      )}

      <SimpleGrid cols={{ base: 1, md: 2 }} mt="md">
        <Stack gap="sm">
          <Title order={4}>
            {t('circulation.pickups')} {overview && `(${overview.pickups.length})`}
          </Title>
          {overview === null ? (
            <Loader size="sm" />
          ) : overview.pickups.length === 0 ? (
            <Text c="dimmed">{t('circulation.noPickups')}</Text>
          ) : (
            overview.pickups.map((loan) => (
              <LoanRow key={loan.id} loan={loan} showMember {...rowProps} />
            ))
          )}
        </Stack>
        <Stack gap="sm">
          <Title order={4}>
            {t('circulation.overdue')} {overview && `(${overview.overdue.length})`}
          </Title>
          {overview === null ? (
            <Loader size="sm" />
          ) : overview.overdue.length === 0 ? (
            <Text c="dimmed">{t('circulation.noOverdue')}</Text>
          ) : (
            overview.overdue.map((loan) => (
              <LoanRow key={loan.id} loan={loan} showMember {...rowProps} />
            ))
          )}
        </Stack>
      </SimpleGrid>

      {check && (
        <CheckModal
          libraryId={libraryId}
          check={check}
          onClose={() => setCheck(null)}
          onDone={() => {
            setCheck(null)
            void refresh()
          }}
        />
      )}
    </Stack>
  )
}

function MemberSearch({
  libraryId,
  onSelect,
}: {
  libraryId: number
  onSelect: (id: number) => void
}) {
  const { t } = useTranslation()
  const [text, setText] = useState('')
  const [q] = useDebouncedValue(text.trim(), 300)
  const { data: results } = useApiData(
    () => (q.length >= 2 ? loansApi.findMembers(libraryId, q) : Promise.resolve([])),
    `${libraryId}/${q}`,
  )
  return (
    <Card>
      <Stack gap="xs">
        <TextInput
          label={t('circulation.findMember')}
          placeholder={t('circulation.findMemberPlaceholder')}
          leftSection={<SearchIcon />}
          value={text}
          onChange={(e) => setText(e.currentTarget.value)}
        />
        {q.length >= 2 && results?.length === 0 && (
          <Text size="sm" c="dimmed">
            {t('circulation.noMember')}
          </Text>
        )}
        {results?.map((m) => (
          <UnstyledButton
            key={m.id}
            onClick={() => {
              onSelect(m.id)
              setText('')
            }}
            p="xs"
            style={{ borderRadius: 'var(--mantine-radius-md)', background: 'var(--hub-segment-bg)' }}
          >
            <Text fw={700} size="sm">
              {m.full_name}
            </Text>
            <Text size="xs" c="dimmed">
              CPF {formatCpf(m.cpf)}
            </Text>
          </UnstyledButton>
        ))}
      </Stack>
    </Card>
  )
}

function CopySearch({
  libraryId,
  onFound,
}: {
  libraryId: number
  onFound: (copy: CopyLookup) => void
}) {
  const { t } = useTranslation()
  const [number, setNumber] = useState<number | string>('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function find() {
    if (!number) return
    setBusy(true)
    setError(null)
    try {
      onFound(await loansApi.findCopy(libraryId, Number(number)))
      setNumber('')
    } catch {
      setError(t('circulation.copyNotFound'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <Stack gap="xs">
        <Group align="flex-end" wrap="nowrap">
          <NumberInput
            label={t('circulation.findCopy')}
            placeholder="000042"
            leftSection={<BarcodeIcon />}
            hideControls
            allowDecimal={false}
            allowNegative={false}
            value={number}
            onChange={setNumber}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void find()
            }}
            style={{ flex: 1 }}
          />
          <Button loading={busy} onClick={() => void find()}>
            {t('catalog.lookup')}
          </Button>
        </Group>
        {error && (
          <Text size="sm" c="red">
            {error}
          </Text>
        )}
      </Stack>
    </Card>
  )
}

function LoanRow({
  loan,
  showMember,
  onPickup,
  onReturn,
  onCancel,
}: {
  loan: StaffLoan
  showMember: boolean
  onPickup: (loan: StaffLoan) => void
  onReturn: (loan: StaffLoan) => void
  onCancel: (loan: StaffLoan) => void
}) {
  const { t } = useTranslation()
  return (
    <Card withBorder p="sm">
      <Stack gap={6}>
        <div>
          <Text fw={700} size="sm">
            {formatRegistration(loan.registration_number)} · {itemTitle(loan, t)}
          </Text>
          {showMember && (
            <Text size="xs" c="dimmed">
              {loan.member.full_name} · CPF {formatCpf(loan.member.cpf)}
            </Text>
          )}
        </div>
        {loan.status === 'requested' ? (
          <DueCountdown date={loan.hold_until} kind="pickup" compact />
        ) : (
          loan.due_date && <DueCountdown date={loan.due_date} compact />
        )}
        <Group gap="xs">
          {loan.status === 'requested' ? (
            <>
              <Button size="xs" onClick={() => onPickup(loan)}>
                {t('circulation.confirmPickup')}
              </Button>
              <Button size="xs" variant="subtle" color="red" onClick={() => onCancel(loan)}>
                {t('circulation.cancelRequest')}
              </Button>
            </>
          ) : (
            <Button size="xs" onClick={() => onReturn(loan)}>
              {t('circulation.registerReturn')}
            </Button>
          )}
        </Group>
      </Stack>
    </Card>
  )
}

/** Confirm a pickup or a return, checking the copy's condition (the last one found). */
function CheckModal({
  libraryId,
  check,
  onClose,
  onDone,
}: {
  libraryId: number
  check: Check
  onClose: () => void
  onDone: () => void
}) {
  const { t } = useTranslation()
  const { loan, action } = check
  const [condition, setCondition] = useState<CopyCondition>(loan.condition)
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function confirm() {
    setBusy(true)
    setError(null)
    try {
      const data = { condition, notes: notes.trim() }
      if (action === 'pickup') await loansApi.pickup(libraryId, loan.id, data)
      else await loansApi.giveBack(libraryId, loan.id, data)
      notifications.show({
        color: 'green',
        message: t(action === 'pickup' ? 'circulation.pickedUp' : 'circulation.returned', {
          name: loan.member.full_name,
        }),
      })
      onDone()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('errors.unexpected'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      opened
      onClose={onClose}
      title={t(action === 'pickup' ? 'circulation.confirmPickup' : 'circulation.registerReturn')}
    >
      <Stack>
        <div>
          <Text fw={700}>
            {formatRegistration(loan.registration_number)} · {itemTitle(loan, t)}
          </Text>
          <Text size="sm" c="dimmed">
            {loan.member.full_name}
          </Text>
        </div>
        <Select
          label={t('circulation.conditionNow')}
          description={t('circulation.conditionHint')}
          data={COPY_CONDITIONS.map((c) => ({ value: c, label: t(`catalog.condition.${c}`) }))}
          value={condition}
          allowDeselect={false}
          onChange={(value) => value && setCondition(value as CopyCondition)}
        />
        <TextInput
          label={t('catalog.fields.notes')}
          placeholder={t('circulation.notesPlaceholder')}
          value={notes}
          onChange={(e) => setNotes(e.currentTarget.value)}
        />
        {error && <Alert color="red">{error}</Alert>}
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button loading={busy} onClick={() => void confirm()}>
            {t(action === 'pickup' ? 'circulation.confirmPickup' : 'circulation.registerReturn')}
          </Button>
        </Group>
      </Stack>
    </Modal>
  )
}

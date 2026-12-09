import { Alert, Button, Group, Modal, Select, Stack, Text, TextInput } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { COPY_CONDITIONS, formatRegistration, type CopyCondition } from '../api/catalog'
import { ApiError } from '../api/client'
import { loansApi, type StaffLoan } from '../api/loans'
import { itemTitle } from '../utils/loans'

export type Check = { loan: StaffLoan; action: 'pickup' | 'return' }

/** Confirm a pickup or a return, checking the copy's condition (the last one found). */
export function LoanCheckModal({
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

import { Alert, Button, Card, Group, Loader, NumberInput, SimpleGrid, Stack, Text, Title } from '@mantine/core'
import { useForm } from '@mantine/form'
import { notifications } from '@mantine/notifications'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'

import { ApiError } from '../api/client'
import { loansApi, type LoanSettings } from '../api/loans'
import { useAuth } from '../auth/useAuth'
import { useApiData } from '../hooks/useApiData'

/** Each library's own loan rules. Owners and managers. */
export function LibrarySettingsPage() {
  const libraryId = Number(useParams().libraryId)
  const { data } = useApiData(() => loansApi.settings(libraryId), String(libraryId))
  if (!data) return <Loader />
  return <SettingsForm key={libraryId} libraryId={libraryId} initial={data} />
}

const FIELDS: { name: keyof LoanSettings; min: number; max: number }[] = [
  { name: 'loan_days', min: 1, max: 90 },
  { name: 'renewals_allowed', min: 0, max: 10 },
  { name: 'max_active', min: 1, max: 50 },
  { name: 'pickup_days', min: 1, max: 7 },
  { name: 'max_reservations', min: 0, max: 10 },
]

function SettingsForm({ libraryId, initial }: { libraryId: number; initial: LoanSettings }) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const libraryName = user?.staff_roles.find((s) => s.library_id === libraryId)?.library_name
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const form = useForm<LoanSettings>({
    initialValues: initial,
    validate: Object.fromEntries(
      FIELDS.map(({ name, min, max }) => [
        name,
        (value: number | string) =>
          value === '' || Number(value) < min || Number(value) > max
            ? t('settings.range', { min, max })
            : null,
      ]),
    ),
  })

  async function submit(values: LoanSettings) {
    setSaving(true)
    setError(null)
    try {
      const saved = await loansApi.updateSettings(libraryId, values)
      form.setInitialValues(saved)
      form.setValues(saved)
      notifications.show({ color: 'green', message: t('settings.saved') })
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length > 0) {
        form.setErrors(err.fieldErrors)
      } else {
        setError(err instanceof ApiError ? err.message : t('errors.unexpected'))
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <Stack py="md">
      <div>
        <Title order={2}>{t('settings.title')}</Title>
        <Text c="dimmed">{libraryName}</Text>
      </div>
      <form onSubmit={form.onSubmit((values) => void submit(values))} noValidate>
        <Card>
          <Stack>
            <Title order={4}>{t('settings.loans')}</Title>
            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              {FIELDS.map(({ name, min, max }) => (
                <NumberInput
                  key={name}
                  label={t(`settings.${name}`)}
                  description={t(`settings.${name}Hint`)}
                  min={min}
                  max={max}
                  allowDecimal={false}
                  {...form.getInputProps(name)}
                />
              ))}
            </SimpleGrid>
            <Text size="sm" c="dimmed">
              {t('settings.weekendHint')}
            </Text>
            {error && <Alert color="red">{error}</Alert>}
            <Group justify="flex-end">
              <Button type="submit" loading={saving} disabled={!form.isDirty()}>
                {t('catalog.save')}
              </Button>
            </Group>
          </Stack>
        </Card>
      </form>
    </Stack>
  )
}

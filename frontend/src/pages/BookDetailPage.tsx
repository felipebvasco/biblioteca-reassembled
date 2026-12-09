import {
  Alert,
  Anchor,
  Badge,
  Button,
  Card,
  FileButton,
  Grid,
  Group,
  Loader,
  Modal,
  NumberInput,
  Select,
  Stack,
  Switch,
  Table,
  Text,
  TextInput,
  Title,
} from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'

import { ApiError } from '../api/client'
import {
  ACQUISITIONS,
  COPY_CONDITIONS,
  catalogApi,
  formatRegistration,
  type Acquisition,
  type Book,
  type Copy,
  type CopyCondition,
} from '../api/catalog'
import { useAuth } from '../auth/useAuth'
import { AgeRatingBadge } from '../components/AgeRatingBadge'
import { BookCover } from '../components/BookCover'
import { ArrowLeftIcon, LockIcon, PlusIcon, UploadIcon } from '../components/icons'
import { useApiData } from '../hooks/useApiData'

export function BookDetailPage() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const params = useParams()
  const libraryId = Number(params.libraryId)
  const bookId = Number(params.bookId)
  const { data: book, error, reload } = useApiData(
    () => catalogApi.book(libraryId, bookId),
    `${libraryId}/${bookId}`,
  )
  const isStaff = user?.staff_roles.some((s) => s.library_id === libraryId) ?? false

  if (error) return <Alert color="red">{t('catalog.notFound')}</Alert>
  if (!book) return <Loader />

  const details: [string, string | number | null][] = [
    ['catalog.fields.publisher', book.publisher],
    ['catalog.fields.year', book.year],
    ['catalog.fields.edition', book.edition],
    ['catalog.fields.pages', book.pages],
    ['catalog.fields.language', book.language],
    ['catalog.fields.isbn', book.isbn],
    ['catalog.fields.classification', book.classification],
    ['catalog.fields.shelf_location', book.shelf_location],
  ]

  return (
    <Stack py="md">
      <Anchor component={Link} to={`/libraries/${libraryId}/catalog`} size="sm">
        <Group gap={4}>
          <ArrowLeftIcon size={16} />
          {t('catalog.back')}
        </Group>
      </Anchor>

      <Grid gap="xl">
        <Grid.Col span={{ base: 12, xs: 4, md: 3 }}>
          <Stack>
            <BookCover src={book.cover_url} title={book.title} />
            {isStaff && <CoverActions book={book} libraryId={libraryId} onChange={reload} />}
          </Stack>
        </Grid.Col>
        <Grid.Col span={{ base: 12, xs: 8, md: 9 }}>
          <Stack gap="sm">
            <div>
              <Title order={2}>{book.title}</Title>
              {book.subtitle && (
                <Text size="lg" c="dimmed">
                  {book.subtitle}
                </Text>
              )}
              {book.authors && <Text fw={600}>{book.authors.replaceAll(';', ',')}</Text>}
            </div>
            <Group gap="xs">
              <AgeRatingBadge rating={book.age_rating} size="md" />
              {book.genres.map((g) => (
                <Badge key={g.id} variant="light" color="lilac">
                  {g.name}
                </Badge>
              ))}
              {!book.is_active && <Badge color="gray">{t('catalog.inactive')}</Badge>}
            </Group>

            {book.age_restricted ? (
              <Alert color="red" icon={<LockIcon />}>
                {t('catalog.ageRestrictedLong', { age: book.age_rating })}
              </Alert>
            ) : (
              <Text fw={700} c={book.copies_available > 0 ? 'green' : 'dimmed'}>
                {book.copies_available > 0
                  ? t('catalog.available', {
                      available: book.copies_available,
                      total: book.copies_total,
                    })
                  : t('catalog.unavailable')}
              </Text>
            )}

            <Card>
              <Table variant="vertical" withRowBorders={false} layout="fixed">
                <Table.Tbody>
                  {details
                    .filter(([, value]) => value !== null && value !== '')
                    .map(([key, value]) => (
                      <Table.Tr key={key}>
                        <Table.Th w={190}>{t(key)}</Table.Th>
                        <Table.Td>{value}</Table.Td>
                      </Table.Tr>
                    ))}
                </Table.Tbody>
              </Table>
            </Card>

            {book.synopsis && (
              <div>
                <Title order={4} mb={4}>
                  {t('catalog.fields.synopsis')}
                </Title>
                <Text style={{ whiteSpace: 'pre-line' }}>{book.synopsis}</Text>
              </div>
            )}

            {isStaff && <StaffBookActions book={book} libraryId={libraryId} onChange={reload} />}
          </Stack>
        </Grid.Col>
      </Grid>

      {isStaff && <CopiesSection book={book} libraryId={libraryId} onChange={reload} />}
    </Stack>
  )
}

interface SectionProps {
  book: Book
  libraryId: number
  onChange: () => void
}

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof ApiError ? err.message : fallback
}

function CoverActions({ book, libraryId, onChange }: SectionProps) {
  const { t } = useTranslation()
  const [busy, setBusy] = useState(false)

  async function upload(file: File | null) {
    if (!file) return
    setBusy(true)
    try {
      await catalogApi.uploadCover(libraryId, book.id, file)
      onChange()
    } catch (err) {
      notifications.show({ color: 'red', message: errorMessage(err, t('errors.unexpected')) })
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    setBusy(true)
    try {
      await catalogApi.removeCover(libraryId, book.id)
      onChange()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Stack gap="xs">
      <FileButton onChange={(file) => void upload(file)} accept="image/png,image/jpeg,image/webp">
        {(props) => (
          <Button {...props} variant="light" size="xs" loading={busy} leftSection={<UploadIcon size={14} />}>
            {t(book.cover_url ? 'catalog.changeCover' : 'catalog.uploadCover')}
          </Button>
        )}
      </FileButton>
      {book.cover_url && (
        <Button variant="subtle" color="red" size="xs" onClick={() => void remove()} disabled={busy}>
          {t('catalog.removeCover')}
        </Button>
      )}
    </Stack>
  )
}

function StaffBookActions({ book, libraryId, onChange }: SectionProps) {
  const { t } = useTranslation()
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)

  async function toggleActive() {
    setBusy(true)
    try {
      await catalogApi.updateBook(libraryId, book.id, { is_active: !book.is_active })
      notifications.show({
        color: 'green',
        message: t(book.is_active ? 'catalog.deactivated' : 'catalog.reactivated'),
      })
      onChange()
    } catch (err) {
      notifications.show({ color: 'red', message: errorMessage(err, t('errors.unexpected')) })
    } finally {
      setBusy(false)
      setConfirming(false)
    }
  }

  return (
    <Group mt="sm">
      <Button component={Link} to={`/library/${libraryId}/catalog/${book.id}/edit`}>
        {t('catalog.edit')}
      </Button>
      {book.is_active ? (
        <Button variant="light" color="red" onClick={() => setConfirming(true)}>
          {t('catalog.deactivate')}
        </Button>
      ) : (
        <Button variant="light" color="green" loading={busy} onClick={() => void toggleActive()}>
          {t('catalog.reactivate')}
        </Button>
      )}
      <Modal opened={confirming} onClose={() => setConfirming(false)} title={t('catalog.deactivate')}>
        <Stack>
          <Text>{t('catalog.deactivateConfirm', { title: book.title })}</Text>
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setConfirming(false)}>
              {t('common.cancel')}
            </Button>
            <Button color="red" loading={busy} onClick={() => void toggleActive()}>
              {t('catalog.deactivate')}
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Group>
  )
}

function CopiesSection({ book, libraryId, onChange }: SectionProps) {
  const { t } = useTranslation()
  const { data: copies, reload } = useApiData(
    () => catalogApi.copies(libraryId, book.id),
    `${libraryId}/${book.id}`,
  )
  const [count, setCount] = useState<number | string>(1)
  const [acquisition, setAcquisition] = useState<Acquisition>('purchase')
  const [acquiredOn, setAcquiredOn] = useState('')
  const [adding, setAdding] = useState(false)

  function refresh() {
    reload()
    onChange()
  }

  async function add() {
    setAdding(true)
    try {
      const created = await catalogApi.addCopies(libraryId, book.id, {
        count: Number(count) || 1,
        acquisition,
        acquired_on: acquiredOn || null,
      })
      notifications.show({
        color: 'green',
        message: t('catalog.copiesAdded', {
          count: created.length,
          numbers: created.map((c) => formatRegistration(c.registration_number)).join(', '),
        }),
      })
      setCount(1)
      refresh()
    } catch (err) {
      notifications.show({ color: 'red', message: errorMessage(err, t('errors.unexpected')) })
    } finally {
      setAdding(false)
    }
  }

  async function update(copy: Copy, data: Partial<Pick<Copy, 'condition' | 'is_active'>>) {
    try {
      await catalogApi.updateCopy(libraryId, copy.id, data)
      refresh()
    } catch (err) {
      notifications.show({ color: 'red', message: errorMessage(err, t('errors.unexpected')) })
    }
  }

  return (
    <Card>
      <Stack>
        <Title order={3}>{t('catalog.copies')}</Title>
        {copies === null ? (
          <Loader size="sm" />
        ) : copies.length === 0 ? (
          <Text c="dimmed">{t('catalog.noCopies')}</Text>
        ) : (
          <Table.ScrollContainer minWidth={560}>
            <Table verticalSpacing="xs">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>{t('catalog.fields.registration')}</Table.Th>
                  <Table.Th>{t('catalog.fields.condition')}</Table.Th>
                  <Table.Th>{t('catalog.fields.acquisition')}</Table.Th>
                  <Table.Th>{t('catalog.fields.active')}</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {copies.map((copy) => (
                  <Table.Tr key={copy.id} style={{ opacity: copy.is_active ? 1 : 0.55 }}>
                    <Table.Td ff="monospace" fw={700}>
                      {formatRegistration(copy.registration_number)}
                    </Table.Td>
                    <Table.Td>
                      <Select
                        size="xs"
                        w={160}
                        aria-label={t('catalog.conditionOf', {
                          number: formatRegistration(copy.registration_number),
                        })}
                        data={COPY_CONDITIONS.map((c) => ({
                          value: c,
                          label: t(`catalog.condition.${c}`),
                        }))}
                        value={copy.condition}
                        allowDeselect={false}
                        onChange={(value) =>
                          value && void update(copy, { condition: value as CopyCondition })
                        }
                      />
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm">
                        {t(`catalog.acquisition.${copy.acquisition}`)}
                        {copy.acquired_on &&
                          ` · ${new Date(`${copy.acquired_on}T12:00`).toLocaleDateString()}`}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Switch
                        aria-label={t('catalog.activeOf', {
                          number: formatRegistration(copy.registration_number),
                        })}
                        checked={copy.is_active}
                        onChange={(e) => void update(copy, { is_active: e.currentTarget.checked })}
                      />
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
        )}

        <Group align="flex-end" wrap="wrap">
          <NumberInput
            label={t('catalog.fields.copyCount')}
            min={1}
            max={50}
            w={110}
            value={count}
            onChange={setCount}
          />
          <Select
            label={t('catalog.fields.acquisition')}
            w={160}
            data={ACQUISITIONS.map((a) => ({ value: a, label: t(`catalog.acquisition.${a}`) }))}
            value={acquisition}
            allowDeselect={false}
            onChange={(value) => value && setAcquisition(value as Acquisition)}
          />
          <TextInput
            type="date"
            label={t('catalog.fields.acquiredOn')}
            w={170}
            value={acquiredOn}
            onChange={(e) => setAcquiredOn(e.currentTarget.value)}
          />
          <Button leftSection={<PlusIcon />} loading={adding} onClick={() => void add()}>
            {t('catalog.addCopies')}
          </Button>
        </Group>
        <Text size="xs" c="dimmed">
          {t('catalog.registrationHint')}
        </Text>
      </Stack>
    </Card>
  )
}

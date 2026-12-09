import {
  Alert,
  Badge,
  Button,
  Card,
  Group,
  Loader,
  Pagination,
  Select,
  SimpleGrid,
  Stack,
  Switch,
  Text,
  TextInput,
  Title,
} from '@mantine/core'
import { useDebouncedValue } from '@mantine/hooks'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'

import { AGE_RATINGS, catalogApi, type BookSummary } from '../api/catalog'
import { AgeRatingBadge } from '../components/AgeRatingBadge'
import { BookCover } from '../components/BookCover'
import { LockIcon, PlusIcon, SearchIcon } from '../components/icons'
import { useApiData } from '../hooks/useApiData'

/** A library's catalog: open to anyone logged in, so people can choose a library. */
export function CatalogPage() {
  const { t } = useTranslation()
  const libraryId = Number(useParams().libraryId)
  const [search, setSearch] = useState('')
  const [q] = useDebouncedValue(search.trim(), 300)
  const [genre, setGenre] = useState<string | null>(null)
  const [ageMax, setAgeMax] = useState<string | null>(null)
  const [available, setAvailable] = useState(false)
  const [inactive, setInactive] = useState(false)
  const [page, setPage] = useState(1)

  const filters = { q, genre, age_max: ageMax, available, inactive, page }
  const { data, error } = useApiData(
    () => catalogApi.books(libraryId, filters),
    JSON.stringify([libraryId, filters]),
  )
  const { data: genres } = useApiData(() => catalogApi.genres(libraryId), String(libraryId))

  // Any filter change starts again from the first page.
  function change<T>(setter: (value: T) => void) {
    return (value: T) => {
      setter(value)
      setPage(1)
    }
  }

  if (error) return <Alert color="red">{t('libraries.notAvailable')}</Alert>

  const isStaff = data?.library.is_staff ?? false
  const pages = data ? Math.max(1, Math.ceil(data.count / 24)) : 1

  return (
    <Stack py="md">
      <Group justify="space-between" align="flex-end">
        <div>
          <Title order={2}>{t('catalog.title')}</Title>
          <Text c="dimmed">{data?.library.name ?? ' '}</Text>
        </div>
        {isStaff && (
          <Button
            component={Link}
            to={`/library/${libraryId}/catalog/new`}
            leftSection={<PlusIcon />}
          >
            {t('catalog.add')}
          </Button>
        )}
      </Group>

      <Card>
        <Stack gap="sm">
          <TextInput
            leftSection={<SearchIcon />}
            placeholder={t('catalog.searchPlaceholder')}
            aria-label={t('catalog.searchPlaceholder')}
            value={search}
            onChange={(e) => {
              setSearch(e.currentTarget.value)
              setPage(1)
            }}
          />
          <Group grow preventGrowOverflow={false} wrap="wrap" align="center">
            <Select
              label={t('catalog.genre')}
              placeholder={t('catalog.allGenres')}
              data={(genres ?? []).map((g) => ({ value: String(g.id), label: g.name }))}
              value={genre}
              onChange={change(setGenre)}
              clearable
              searchable
            />
            <Select
              label={t('catalog.ageFilter')}
              placeholder={t('catalog.allAges')}
              data={AGE_RATINGS.map((r) => ({ value: r, label: t(`catalog.ageUpTo.${r}`) }))}
              value={ageMax}
              onChange={change(setAgeMax)}
              clearable
            />
          </Group>
          <Group gap="lg">
            <Switch
              label={t('catalog.availableOnly')}
              checked={available}
              onChange={(e) => change(setAvailable)(e.currentTarget.checked)}
            />
            {isStaff && (
              <Switch
                label={t('catalog.showInactive')}
                checked={inactive}
                onChange={(e) => change(setInactive)(e.currentTarget.checked)}
              />
            )}
          </Group>
        </Stack>
      </Card>

      {data === null ? (
        <Loader />
      ) : data.results.length === 0 ? (
        <Text c="dimmed" ta="center" py="xl">
          {q || genre || ageMax || available ? t('catalog.noResults') : t('catalog.empty')}
        </Text>
      ) : (
        <>
          <Text size="sm" c="dimmed">
            {t('catalog.count', { count: data.count })}
          </Text>
          <SimpleGrid cols={{ base: 2, xs: 3, sm: 4, lg: 6 }} spacing="lg">
            {data.results.map((book) => (
              <BookCard key={book.id} book={book} libraryId={libraryId} />
            ))}
          </SimpleGrid>
          {pages > 1 && (
            <Group justify="center">
              <Pagination total={pages} value={page} onChange={setPage} radius="xl" />
            </Group>
          )}
        </>
      )}
    </Stack>
  )
}

function BookCard({ book, libraryId }: { book: BookSummary; libraryId: number }) {
  const { t } = useTranslation()
  return (
    <Card
      component={Link}
      to={`/libraries/${libraryId}/catalog/${book.id}`}
      className="hub-lift"
      p="sm"
      style={{ opacity: book.is_active ? 1 : 0.6 }}
    >
      <Stack gap={6}>
        <BookCover src={book.cover_url} title={book.title} />
        <Group gap={6} mt={4}>
          <AgeRatingBadge rating={book.age_rating} />
          {!book.is_active && (
            <Badge color="gray" size="sm">
              {t('catalog.inactive')}
            </Badge>
          )}
        </Group>
        <Text fw={700} lineClamp={2} lh={1.25}>
          {book.title}
        </Text>
        {book.authors && (
          <Text size="sm" c="dimmed" lineClamp={1}>
            {book.authors.replaceAll(';', ',')}
          </Text>
        )}
        {book.age_restricted ? (
          <Group gap={4} wrap="nowrap" c="red">
            <LockIcon size={14} />
            <Text size="xs" fw={700}>
              {t('catalog.ageRestricted')}
            </Text>
          </Group>
        ) : (
          <Text size="xs" fw={700} c={book.copies_available > 0 ? 'green' : 'dimmed'}>
            {book.copies_available > 0
              ? t('catalog.available', {
                  available: book.copies_available,
                  total: book.copies_total,
                })
              : t('catalog.unavailable')}
          </Text>
        )}
      </Stack>
    </Card>
  )
}

import { Alert, Card, Loader, Stack, Text, Title } from '@mantine/core'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'

import { librariesApi, type LibraryDetail } from '../api/libraries'
import { formatCep, formatPhone } from '../utils/br'

export function LibraryInfoPage() {
  const { t } = useTranslation()
  const { libraryId } = useParams()
  const [library, setLibrary] = useState<LibraryDetail | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    librariesApi
      .detail(Number(libraryId))
      .then(setLibrary)
      .catch(() => setFailed(true))
  }, [libraryId])

  if (failed) return <Alert color="red">{t('libraries.notAvailable')}</Alert>
  if (!library) return <Loader />

  return (
    <Stack py="md">
      <Title order={2}>{library.name}</Title>
      <Card withBorder>
        <Stack gap={4}>
          <Text>
            {library.street}, {library.number}
            {library.complement ? ` - ${library.complement}` : ''}
          </Text>
          <Text>
            {library.neighborhood} - {library.city}/{library.state} - CEP {formatCep(library.cep)}
          </Text>
          <Text>
            {t('fields.phone')}: {formatPhone(library.phone)}
          </Text>
          <Text>
            {t('fields.email')}: {library.email}
          </Text>
        </Stack>
      </Card>
    </Stack>
  )
}

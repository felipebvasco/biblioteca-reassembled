import { Badge, Button, Group, Loader, Modal, Stack, Table, Text } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ApiError } from '../api/client'
import { loansApi } from '../api/loans'
import { useApiData } from '../hooks/useApiData'
import { formatCpf } from '../utils/br'

interface Props {
  libraryId: number
  kind: 'book' | 'issue'
  itemId: number
  length: number
  onChange: () => void
  compact?: boolean
}

/** Staff: the waiting line of a book or issue, in order, with who would be skipped and why. */
export function QueueButton({ libraryId, kind, itemId, length, onChange, compact }: Props) {
  const { t, i18n } = useTranslation()
  const [opened, setOpened] = useState(false)
  const { data: line, reload } = useApiData(
    () => (opened ? loansApi.queue(libraryId, kind, itemId) : Promise.resolve(null)),
    `${kind}/${itemId}/${opened}`,
  )
  const language = i18n.resolvedLanguage ?? 'pt-BR'

  if (length === 0) return null

  async function remove(reservationId: number, name: string) {
    try {
      await loansApi.removeFromLine(libraryId, reservationId)
      notifications.show({ color: 'green', message: t('line.removed', { name }) })
      reload()
      onChange()
    } catch (err) {
      notifications.show({
        color: 'red',
        message: err instanceof ApiError ? err.message : t('errors.unexpected'),
      })
    }
  }

  return (
    <>
      <Button
        size="xs"
        variant="light"
        color="lilac"
        onClick={() => setOpened(true)}
        style={{ alignSelf: 'flex-start' }}
      >
        {t('line.staffButton', { count: length })}
      </Button>
      <Modal
        opened={opened}
        onClose={() => setOpened(false)}
        title={t('line.staffTitle')}
        size={compact ? 'lg' : 'xl'}
      >
        {line === null ? (
          <Loader />
        ) : line.length === 0 ? (
          <Text c="dimmed">{t('line.staffEmpty')}</Text>
        ) : (
          <Stack>
            <Text size="sm" c="dimmed">
              {t('line.staffHint')}
            </Text>
            <Table verticalSpacing="xs">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th w={40}>#</Table.Th>
                  <Table.Th>{t('libraryLoans.member')}</Table.Th>
                  <Table.Th>{t('line.since')}</Table.Th>
                  <Table.Th />
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {line.map((entry) => (
                  <Table.Tr key={entry.id}>
                    <Table.Td fw={800}>{entry.position}º</Table.Td>
                    <Table.Td>
                      <Text size="sm" fw={700}>
                        {entry.member.full_name}
                      </Text>
                      <Text size="xs" c="dimmed">
                        CPF {formatCpf(entry.member.cpf)}
                      </Text>
                      {entry.blocked && (
                        <Badge color="yellow" variant="light" size="sm" mt={4}>
                          {t('line.skipped')}: {entry.blocked.message}
                        </Badge>
                      )}
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm">
                        {new Date(entry.created_at).toLocaleDateString(language)}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Group justify="flex-end">
                        <Button
                          size="xs"
                          variant="subtle"
                          color="red"
                          onClick={() => void remove(entry.id, entry.member.full_name)}
                        >
                          {t('line.remove')}
                        </Button>
                      </Group>
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Stack>
        )}
      </Modal>
    </>
  )
}

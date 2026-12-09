import { Anchor, Box, Card, Group, Stack, Text, Title } from '@mantine/core'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { loansApi, type Loan } from '../api/loans'
import { useApiData } from '../hooks/useApiData'
import { daysUntil } from '../utils/dates'
import { itemTitle } from '../utils/loans'
import { BookCover } from './BookCover'
import { DueCountdown } from './DueCountdown'

/** The date that matters for a loan: pick up by (requests) or return by (loans). */
function keyDate(loan: Loan): string {
  return loan.status === 'requested' ? loan.hold_until : (loan.due_date ?? loan.hold_until)
}

/** Home page card: how many loans and requests, and the most urgent one. */
export function LoansSummary() {
  const { t } = useTranslation()
  const { data: loans } = useApiData(() => loansApi.mine(), 'home')
  if (!loans || loans.length === 0) return null

  const active = loans.filter((l) => l.status === 'active').length
  const requested = loans.length - active
  const urgent = [...loans].sort((a, b) => daysUntil(keyDate(a)) - daysUntil(keyDate(b)))[0]
  const dueSoon = loans.filter((l) => daysUntil(keyDate(l)) <= 2).length

  return (
    <Card padding="lg">
      <Stack gap="sm">
        <Group justify="space-between" align="flex-start">
          <div>
            <Title order={2} size="h3">
              {t('home.loansTitle')}
            </Title>
            <Text c="dimmed" size="sm">
              {[
                active > 0 && t('home.loansActive', { count: active }),
                requested > 0 && t('home.loansRequested', { count: requested }),
                dueSoon > 0 && t('home.loansSoon', { count: dueSoon }),
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          </div>
          <Anchor component={Link} to="/loans" size="sm" fw={700}>
            {t('home.loansSeeAll')}
          </Anchor>
        </Group>
        <Group wrap="nowrap" align="center">
          <Box w={44} style={{ flexShrink: 0 }}>
            <BookCover src={urgent.item.cover_url} title={urgent.item.title} />
          </Box>
          <Stack gap={4} style={{ flex: 1, minWidth: 0 }}>
            <Text fw={700} size="sm" lineClamp={1}>
              {itemTitle(urgent, t)}
            </Text>
            <DueCountdown
              date={keyDate(urgent)}
              kind={urgent.status === 'requested' ? 'pickup' : 'due'}
              compact
            />
          </Stack>
        </Group>
      </Stack>
    </Card>
  )
}

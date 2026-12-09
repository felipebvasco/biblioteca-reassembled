import { Box, Image, Text } from '@mantine/core'

import { BookMark } from './Logo'

/** Book cover at 2:3, or a soft placeholder with the title when there is no image. */
export function BookCover({ src, title, width }: { src?: string; title: string; width?: number | string }) {
  return (
    <Box
      w={width ?? '100%'}
      style={{
        aspectRatio: '2 / 3',
        borderRadius: 'var(--mantine-radius-md)',
        overflow: 'hidden',
        boxShadow: 'var(--mantine-shadow-sm)',
        background: 'var(--hub-segment-bg)',
      }}
    >
      {src ? (
        <Image src={src} alt="" h="100%" w="100%" fit="cover" />
      ) : (
        <Box
          h="100%"
          p="sm"
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            textAlign: 'center',
          }}
        >
          <BookMark size={40} />
          <Text size="xs" c="dimmed" lineClamp={3} ff="heading">
            {title}
          </Text>
        </Box>
      )}
    </Box>
  )
}

import { Group, Text } from '@mantine/core'
import { useMemo } from 'react'

import type { Branding } from '../api/branding'
import { paletteCss } from '../utils/palette'

/** Swaps the Hub's primary color for the library's while it is the active context. */
export function BrandStyle({ branding }: { branding: Branding | null }) {
  const palette = branding?.palette
  const css = useMemo(() => (palette ? paletteCss(palette) : null), [palette])
  if (!css) return null
  return <style data-library-brand="">{css}</style>
}

/** The library's logo on a white tile (logos may be dark or transparent). */
export function LibraryLogo({ url, size = 34 }: { url: string; size?: number }) {
  return (
    <img
      src={url}
      alt=""
      width={size}
      height={size}
      style={{
        objectFit: 'contain',
        background: '#FFFFFF',
        borderRadius: 8,
        padding: 2,
        flex: 'none',
        boxSizing: 'border-box',
      }}
    />
  )
}

/** Header mark for a library with a logo: the logo and the name it chose. */
export function LibraryMark({ branding }: { branding: Branding & { logo_url: string } }) {
  return (
    <Group gap={10} wrap="nowrap" style={{ minWidth: 0 }}>
      <LibraryLogo url={branding.logo_url} />
      <Text
        component="span"
        ff="heading"
        fz={20}
        fw={600}
        lh={1.1}
        c="var(--mantine-color-text)"
        truncate
        maw={260}
        visibleFrom="xs"
      >
        {branding.name}
      </Text>
    </Group>
  )
}

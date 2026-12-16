import { describe, expect, it } from 'vitest'

import { contrast, palette, paletteCss } from './palette'

// The same values are pinned in backend/apps/libraries/tests/test_branding.py.
const PINNED: Record<string, [string[], number, number]> = {
  '#2F5D8A': [
    [
      '#EEF2F6',
      '#DAE2EA',
      '#B0C1D3',
      '#86A1BB',
      '#5D81A4',
      '#446D96',
      '#2F5D8A',
      '#274C71',
      '#1F3D5B',
      // 0x5D * 0.5 = 46.5: an exact half, rounded to even like Python (46 = 0x2E).
      '#182E45',
    ],
    6,
    3,
  ],
  '#F2D35B': [
    [
      '#FEFBF2',
      '#FDF7E1',
      '#FAEEC1',
      '#F7E5A0',
      '#F5DD7F',
      '#F3D76B',
      '#F2D35B',
      '#C6AD4B',
      '#A08B3C',
      '#796A2E',
    ],
    9,
    4,
  ],
}

describe('palette', () => {
  it.each(Object.keys(PINNED))('matches the backend for %s', (color) => {
    const [shades, light, dark] = PINNED[color]
    expect(palette(color)).toEqual({ shades, light, dark, adjusted: light !== 6 })
  })

  it.each(['#000000', '#FFFFFF', '#FFFF00', '#00FF00', '#E88873', '#8E5F5B', '#7F7F7F'])(
    'always picks readable shades for %s',
    (color) => {
      const p = palette(color)
      expect(contrast(p.shades[p.light], '#FFFFFF')).toBeGreaterThanOrEqual(4.5)
      expect(contrast(p.shades[p.dark], '#1F2232')).toBeGreaterThanOrEqual(4.5)
    },
  )

  it('accepts lower-case input', () => {
    expect(palette('#2f5d8a').shades[6]).toBe('#2F5D8A')
  })

  it('overrides the primary color in both schemes', () => {
    const css = paletteCss(palette('#2F5D8A'))
    expect(css).toContain('--mantine-color-hub-6: #2F5D8A;')
    expect(css).toContain('--mantine-color-hub-filled: #2F5D8A;')
    expect(css).toMatch(
      /data-mantine-color-scheme='dark'\] \{ --mantine-color-hub-filled: #86A1BB;/,
    )
  })
})

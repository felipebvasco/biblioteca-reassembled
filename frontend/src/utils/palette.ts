import type { Palette } from '../api/branding'

/*
 * Mirror of backend/apps/libraries/branding.py palette(): the settings page previews a color
 * before it is saved. Tests on both sides pin the same values, so the two must agree.
 */

export const HUB_COLOR = '#8E5F5B'
const WHITE = '#FFFFFF'
const INK = '#1F2232'
const AA = 4.5
const LUMINANCE_THRESHOLD = 0.3
const TINTS = [0.92, 0.82, 0.62, 0.42, 0.22, 0.1]
const SHADES = [0.18, 0.34, 0.5]
const BASE = 6

export function isHexColor(value: string): boolean {
  return /^#[0-9A-Fa-f]{6}$/.test(value)
}

function rgb(color: string): number[] {
  const n = parseInt(color.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** Python's round() sends exact halves to the even number; match it so both sides agree. */
function roundHalfEven(value: number): number {
  const floor = Math.floor(value)
  if (value - floor === 0.5) return floor % 2 === 0 ? floor : floor + 1
  return Math.round(value)
}

function hex(values: number[]): string {
  return (
    '#' +
    values
      .map((v) =>
        Math.max(0, Math.min(255, roundHalfEven(v)))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
      .toUpperCase()
  )
}

export function mix(color: string, other: string, amount: number): string {
  const a = rgb(color)
  const b = rgb(other)
  return hex(a.map((x, i) => x + (b[i] - x) * amount))
}

export function luminance(color: string): number {
  const [r, g, b] = rgb(color).map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrast(a: string, b: string): number {
  const la = luminance(a)
  const lb = luminance(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

const lightOk = (color: string) => contrast(color, WHITE) >= AA
const darkOk = (color: string) =>
  contrast(color, INK) >= AA && luminance(color) > LUMINANCE_THRESHOLD

export function palette(input: string): Palette {
  const color = input.toUpperCase()
  const shades = [
    ...TINTS.map((t) => mix(color, WHITE, t)),
    color,
    ...SHADES.map((t) => mix(color, '#000000', t)),
  ]
  let light = [6, 7, 8, 9].find((i) => lightOk(shades[i]))
  if (light === undefined) {
    let step = SHADES[SHADES.length - 1]
    while (!lightOk(shades[9]) && step < 0.95) {
      step += 0.05
      shades[9] = mix(color, '#000000', step)
    }
    light = 9
  }
  const dark = [4, 3, 2, 1, 0].find((i) => darkOk(shades[i])) ?? 0
  return { shades, light, dark, adjusted: light !== BASE }
}

/** The contrast checks the settings page lists. */
export function contrastChecks(p: Palette) {
  const light = p.shades[p.light]
  const dark = p.shades[p.dark]
  return [
    { key: 'lightButton', ratio: contrast(light, WHITE) },
    { key: 'lightLink', ratio: contrast(light, '#FFF7F7') },
    { key: 'darkButton', ratio: contrast(dark, INK) },
  ].map((check) => ({ ...check, ok: check.ratio >= AA }))
}

/** CSS that swaps the Hub's primary color for the library's, in both color schemes. */
export function paletteCss(p: Palette): string {
  const shades = p.shades.map((s, i) => `--mantine-color-hub-${i}: ${s};`).join(' ')
  const light = p.shades[p.light]
  const lightHover = p.shades[Math.min(p.light + 1, 9)]
  const dark = p.shades[p.dark]
  const darkHover = p.shades[Math.max(p.dark - 1, 0)]
  return [
    `:root:root { ${shades}`,
    `--mantine-color-hub-filled: ${light}; --mantine-color-hub-filled-hover: ${lightHover};`,
    `--mantine-color-hub-outline: ${light}; --mantine-color-anchor: ${light}; }`,
    `:root:root[data-mantine-color-scheme='dark'] {`,
    `--mantine-color-hub-filled: ${dark}; --mantine-color-hub-filled-hover: ${darkHover};`,
    `--mantine-color-hub-text: ${dark}; --mantine-color-hub-outline: ${dark};`,
    `--mantine-color-anchor: ${dark}; }`,
  ].join(' ')
}

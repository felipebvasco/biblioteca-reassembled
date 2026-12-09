import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import App from '../App'
import { NOT_LOGGED_IN, mockApi, renderWithProviders } from '../test/render'

describe('ThemeSwitch', () => {
  it('switches between light and dark and remembers the choice', async () => {
    mockApi({ 'GET /api/auth/me/': NOT_LOGGED_IN })
    renderWithProviders(<App />)

    const toggle = await screen.findByRole('switch', { name: 'Tema escuro' })
    expect(toggle).toHaveAttribute('aria-checked', 'false')

    await userEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-checked', 'true')
    expect(document.documentElement).toHaveAttribute('data-mantine-color-scheme', 'dark')
    expect(localStorage.getItem('mantine-color-scheme-value')).toBe('dark')

    await userEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    expect(localStorage.getItem('mantine-color-scheme-value')).toBe('light')
  })
})

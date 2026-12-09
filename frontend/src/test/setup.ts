import '@testing-library/jest-dom/vitest'

import { notifications } from '@mantine/notifications'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach, vi } from 'vitest'

import i18n from '../i18n'

beforeEach(async () => {
  await i18n.changeLanguage('pt-BR')
  // A CSRF cookie as set by GET /api/auth/csrf/.
  document.cookie = 'csrftoken=test-csrf-token'
})

afterEach(() => {
  cleanup()
  // Notifications live in a global store: clear them so tests don't fill up its queue.
  notifications.clean()
  notifications.cleanQueue()
  localStorage.clear()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

// jsdom does not implement these browser APIs; Mantine relies on them.
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }),
})

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
window.ResizeObserver = ResizeObserverStub
Element.prototype.scrollIntoView = () => {}

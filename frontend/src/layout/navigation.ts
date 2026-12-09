import type { AppContext } from '../auth/contexts'

export interface NavItem {
  to: string
  labelKey: string
  /** Count shown next to the item (e.g. requests waiting for approval). */
  badge?: number
}

/**
 * Menu for the active context. Only features that exist are listed;
 * new items are added here as each feature is built.
 */
export function navItemsFor(context: AppContext): NavItem[] {
  const home: NavItem = { to: '/', labelKey: 'nav.home' }
  switch (context.kind) {
    case 'platform':
      return [
        home,
        { to: '/platform/libraries', labelKey: 'nav.platformLibraries' },
        { to: '/platform/legal', labelKey: 'nav.platformLegal' },
      ]
    case 'staff': {
      const items: NavItem[] = [
        home,
        {
          to: `/library/${context.libraryId}/approvals`,
          labelKey: 'nav.approvals',
          badge: context.pendingRequests,
        },
      ]
      if (context.role === 'owner') {
        items.push({ to: `/library/${context.libraryId}/staff`, labelKey: 'nav.staff' })
      }
      return items
    }
    case 'member':
      return [
        home,
        { to: `/libraries/${context.libraryId}`, labelKey: 'nav.myLibrary' },
        { to: '/libraries', labelKey: 'nav.libraries' },
      ]
    case 'visitor':
      return [home, { to: '/libraries', labelKey: 'nav.libraries' }]
  }
}

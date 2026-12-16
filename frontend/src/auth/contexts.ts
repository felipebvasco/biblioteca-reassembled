import type { StaffRole, User } from '../api/auth'

/**
 * A "context" is one way of using the system: as platform admin, as staff of a library,
 * as a member of a library, or as a visitor with no library selected.
 * The header switcher picks the active one; menus and pages follow it.
 */
export type AppContext =
  | { kind: 'platform'; id: 'platform' }
  | {
      kind: 'staff'
      id: string
      libraryId: number
      libraryName: string
      role: StaffRole
      pendingRequests: number
      openPrivacyRequests: number
    }
  | {
      kind: 'member'
      id: string
      libraryId: number
      libraryName: string
      policyPending: boolean
    }
  | { kind: 'visitor'; id: 'visitor' }

export function buildContexts(user: User): AppContext[] {
  const contexts: AppContext[] = []
  if (user.is_platform_admin) contexts.push({ kind: 'platform', id: 'platform' })
  for (const s of user.staff_roles) {
    contexts.push({
      kind: 'staff',
      id: `staff:${s.library_id}`,
      libraryId: s.library_id,
      libraryName: s.library_name,
      role: s.role,
      pendingRequests: s.pending_requests,
      openPrivacyRequests: s.open_privacy_requests ?? 0,
    })
  }
  for (const m of user.memberships) {
    contexts.push({
      kind: 'member',
      id: `member:${m.library_id}`,
      libraryId: m.library_id,
      libraryName: m.library_name,
      policyPending: m.policy_pending ?? false,
    })
  }
  // Without memberships, the visitor context lets people browse and join libraries.
  if (user.memberships.length === 0) contexts.push({ kind: 'visitor', id: 'visitor' })
  return contexts
}

/** The saved choice if it still exists, otherwise the first context (staff before member). */
export function pickContext(contexts: AppContext[], savedId: string | null): AppContext {
  return contexts.find((c) => c.id === savedId) ?? contexts[0]
}

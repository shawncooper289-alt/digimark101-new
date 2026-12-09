const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export type OwnerIdentity = { id?: string | null; email?: string | null }

export function ownerEmail() {
  return ownerEmails()[0] || ""
}

export function ownerEmails() {
  return (process.env.OWNER_EMAIL || "")
    .split(/[,;\s]+/)
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean)
}

/**
 * This module belongs to the public customer application. Founder identity is
 * deliberately not a privilege here, even for the configured founder mailbox.
 * The separate office application validates its own host-only owner session.
 */
export function isOwnerIdentity(user: OwnerIdentity | null): boolean {
  void user
  return false
}

export function isWorkspaceId(value: string | null | undefined): value is string {
  return Boolean(value && UUID.test(value))
}

/** Public sign-in must never stamp owner metadata or grant office privileges. */
export async function ensureOwnerGranted(user: OwnerIdentity | null) {
  void user
  return false
}

/** Cross-customer workspace enumeration is exclusive to the office app. */
export async function listWorkspaces(self: { id: string }) {
  return [{ id: self.id, label: "Your workspace" }]
}

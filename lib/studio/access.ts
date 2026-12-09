export type StudioSeat = "guest" | "member" | "admin" | "owner"

const rank: Record<StudioSeat, number> = { guest: 0, member: 1, admin: 2, owner: 3 }
const workspaceIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function deskOwnerId(input: { userId: string; founder: boolean; requested: string }) {
  if (input.founder && input.requested && input.requested !== input.userId && workspaceIdPattern.test(input.requested)) {
    return input.requested
  }
  return input.userId
}

export function seatFor(input: { founder: boolean; signedIn: boolean; roles: string[] }): StudioSeat {
  if (!input.signedIn) return "guest"
  if (input.founder) return "owner"
  const roles = new Set(input.roles)
  if (roles.has("owner")) return "owner"
  if (roles.has("admin")) return "admin"
  if (roles.has("member")) return "member"
  return "owner"
}

export function seatAllows(seat: StudioSeat, minRole: Exclude<StudioSeat, "guest">) {
  return rank[seat] >= rank[minRole]
}

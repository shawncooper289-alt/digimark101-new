export type StudioSeat = "guest" | "member" | "admin" | "owner"

const rank: Record<StudioSeat, number> = { guest: 0, member: 1, admin: 2, owner: 3 }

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

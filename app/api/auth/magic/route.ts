import { NextResponse } from "next/server"
import { clientIp, sameOrigin, tooManyRequests } from "@/lib/http"
import { sendExistingUserSignIn } from "@/lib/seats/deliver"

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const QUIET = "If this email already has a DigiMark101 account, a sign-in link is on the way. Open it on this site. This does not create an account. The beta welcome link is unchanged."

export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Cross-origin request blocked." }, { status: 403 })
  if (await tooManyRequests(`signin-link:${clientIp(request)}`, 5)) {
    return NextResponse.json({ error: "Too many tries. Wait a minute and try again." }, { status: 429 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Send a JSON object." }, { status: 400 })
  }
  const record = body && typeof body === "object" ? (body as Record<string, unknown>) : {}
  const email = typeof record.email === "string" ? record.email.trim().toLowerCase() : ""
  if (!EMAIL.test(email)) return NextResponse.json({ error: "Enter a real email address." }, { status: 400 })

  const result = await sendExistingUserSignIn(email)
  if (result === "unavailable") {
    return NextResponse.json({ error: "Sign-in email is not available right now. Try again in a minute." }, { status: 503 })
  }
  if (result === "limited") {
    return NextResponse.json({ error: "Too many emails were sent. Wait a few minutes and try again." }, { status: 429 })
  }
  // An unknown mailbox is rejected. The same reply avoids confirming whether the account exists.
  // A server failure is "unavailable" above and is not reported as a sent email.
  return NextResponse.json({ ok: true, message: QUIET })
}

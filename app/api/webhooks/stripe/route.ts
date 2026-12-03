import { NextResponse } from "next/server"
import Stripe from "stripe"
import { createSupabaseAdmin } from "@/lib/supabase/admin"

export const runtime = "nodejs"

function getStripe() {
  const key = process.env.STRIPE_SECRET_KEY
  if (!key) throw new Error("STRIPE_SECRET_KEY missing")
  return new Stripe(key, { apiVersion: "2025-02-24.acacia" })
}

export async function POST(request: Request) {
  const stripe = getStripe()
  const body = await request.text()
  const sig = request.headers.get("stripe-signature")
  const secret = process.env.STRIPE_WEBHOOK_SECRET

  if (!sig || !secret) return NextResponse.json({ error: "missing signature or secret" }, { status: 400 })

  let event: Stripe.Event
  try {
    event = stripe.webhooks.constructEvent(body, sig, secret)
  } catch (err) {
    console.error("Stripe webhook signature failed", err)
    return NextResponse.json({ error: "invalid signature" }, { status: 400 })
  }

  if (event.type === "checkout.session.completed" || event.type === "customer.subscription.updated" || event.type === "customer.subscription.deleted") {
    const admin = createSupabaseAdmin()
    if (!admin) return NextResponse.json({ error: "no admin" }, { status: 500 })

    // Minimal recording — extend subscriptions table with stripe_subscription_id if needed
    const session = event.data.object as Stripe.Checkout.Session | Stripe.Subscription
    const subId = "subscription" in session ? (session.subscription as string) : (session as Stripe.Subscription).id
    const userId = session.metadata?.user_id || session.client_reference_id || null
    const planKey = session.metadata?.plan_key || null

    await admin.from("subscriptions").upsert(
      {
        paypal_subscription_id: `stripe_${subId}`, // reuse unique column until migration
        owner_id: userId,
        plan_key: planKey,
        status: event.type === "customer.subscription.deleted" ? "CANCELLED" : "ACTIVE",
        last_event_type: event.type,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "paypal_subscription_id" },
    )
  }

  return NextResponse.json({ received: true })
}

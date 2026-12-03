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

    const obj = event.data.object
    let subId: string | null = null
    let userId: string | null = null
    let planKey: string | null = null

    if (event.type === "checkout.session.completed") {
      const session = obj as Stripe.Checkout.Session
      subId = typeof session.subscription === "string" ? session.subscription : session.subscription?.id ?? null
      userId = session.metadata?.user_id || session.client_reference_id || null
      planKey = session.metadata?.plan_key || null
    } else {
      const subscription = obj as Stripe.Subscription
      subId = subscription.id
      userId = subscription.metadata?.user_id || null
      planKey = subscription.metadata?.plan_key || null
    }

    if (subId) {
      await admin.from("subscriptions").upsert(
        {
          paypal_subscription_id: `stripe_${subId}`,
          owner_id: userId,
          plan_key: planKey,
          status: event.type === "customer.subscription.deleted" ? "CANCELLED" : "ACTIVE",
          last_event_type: event.type,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "paypal_subscription_id" },
      )
    }
  }

  return NextResponse.json({ received: true })
}

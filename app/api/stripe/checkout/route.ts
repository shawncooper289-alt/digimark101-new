import { NextResponse } from "next/server"
import Stripe from "stripe"
import { listPlans } from "@/lib/paypal/plans"
import { currentUser } from "@/lib/supabase/server"

export const runtime = "nodejs"

function getStripe() {
  const key = process.env.STRIPE_SECRET_KEY
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set")
  return new Stripe(key, { apiVersion: "2025-02-24.acacia" })
}

export async function POST(request: Request) {
  try {
    const { planKey } = await request.json()
    if (!planKey || typeof planKey !== "string") {
      return NextResponse.json({ error: "planKey required" }, { status: 400 })
    }

    const plans = listPlans()
    const plan = plans.find((p) => p.key === planKey)
    if (!plan) return NextResponse.json({ error: "unknown plan" }, { status: 400 })

    const { user } = await currentUser()
    const stripe = getStripe()

    const interval = plan.months === 1 ? "month" : plan.months === 3 ? "month" : "month"
    const intervalCount = plan.months

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      payment_method_types: ["card"],
      line_items: [
        {
          price_data: {
            currency: "usd",
            product_data: {
              name: `DigiMark101 ${plan.name}`,
              description: `${plan.name} membership — ${plan.months === 1 ? "monthly" : `every ${plan.months} months`}`,
            },
            unit_amount: Math.round(Number(plan.amount) * 100),
            recurring: {
              interval: "month",
              interval_count: intervalCount,
            },
          },
          quantity: 1,
        },
      ],
      success_url: `${process.env.NEXT_PUBLIC_SITE_URL || "https://www.digimark101.com"}/thank-you?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.NEXT_PUBLIC_SITE_URL || "https://www.digimark101.com"}/cancel`,
      client_reference_id: user?.id || undefined,
      metadata: {
        plan_key: plan.key,
        user_id: user?.id || "",
      },
      subscription_data: {
        metadata: {
          plan_key: plan.key,
          user_id: user?.id || "",
        },
      },
    })

    return NextResponse.json({ url: session.url })
  } catch (err) {
    console.error("Stripe checkout error", err)
    return NextResponse.json({ error: "checkout_failed" }, { status: 500 })
  }
}

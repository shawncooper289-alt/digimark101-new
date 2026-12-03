export type Env = Record<string, string | undefined>

export type ConnectorSpec = {
  id: string
  label: string
  env: readonly string[]
  note: string
}

export type ConnectorView = {
  id: string
  label: string
  connected: boolean
  missing: string[]
  note: string
}

/** Names only. Values are never copied into a view. */
export const CONNECTORS: readonly ConnectorSpec[] = [
  {
    id: "sms",
    label: "SMS carrier",
    env: ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_FROM_NUMBER"],
    note: "Texts stay in the outbox. This app does not call Twilio.",
  },
  {
    id: "email",
    label: "Email delivery",
    env: ["RESEND_API_KEY"],
    note: "Sequence sends stay in the outbox. This app does not call Resend.",
  },
  {
    id: "social",
    label: "Social publishing",
    env: ["SOCIAL_TOKEN_KEY"],
    note: "Scheduling a draft does not publish it. Each network also needs its own app id and secret.",
  },
  {
    id: "youtube",
    label: "YouTube upload",
    env: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "YOUTUBE_API_KEY"],
    note: "A video saved here is not uploaded. Google sign-in for a channel is separate from upload.",
  },
  {
    id: "phone",
    label: "Phone carrier",
    env: ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_VOICE_FROM"],
    note: "Call notes stay here. This app does not place a carrier call.",
  },
  {
    id: "ads_meta",
    label: "Meta ads",
    env: ["META_ADS_ACCESS_TOKEN", "META_AD_ACCOUNT_ID"],
    note: "An ad saved here does not spend money.",
  },
  {
    id: "ads_google",
    label: "Google ads",
    env: ["GOOGLE_ADS_DEVELOPER_TOKEN", "GOOGLE_ADS_CUSTOMER_ID"],
    note: "An ad saved here does not spend money.",
  },
  {
    id: "ads_tiktok",
    label: "TikTok ads",
    env: ["TIKTOK_ADS_ACCESS_TOKEN", "TIKTOK_ADVERTISER_ID"],
    note: "An ad saved here does not spend money.",
  },
  {
    id: "payments",
    label: "Client invoice charge",
    env: ["PAYPAL_CLIENT_ID", "PAYPAL_CLIENT_SECRET"],
    note: "PayPal on the pricing page bills DigiMark101 memberships. This desk does not create a charge.",
  },
  {
    id: "reviews",
    label: "Review sites",
    env: ["GOOGLE_BUSINESS_ACCOUNT_ID"],
    note: "Logged reviews are what someone pasted in. Google and Facebook are not read or written.",
  },
] as const

const byId = new Map(CONNECTORS.map((item) => [item.id, item]))

export function connectorById(id: string) {
  return byId.get(id) ?? null
}

export function connectorView(id: string, env: Env): ConnectorView | null {
  const spec = connectorById(id)
  if (!spec) return null
  const missing = spec.env.filter((name) => !env[name]?.trim())
  return {
    id: spec.id,
    label: spec.label,
    connected: missing.length === 0,
    missing: [...missing],
    note: spec.note,
  }
}

export function adsConnectorId(network: string) {
  if (network === "google") return "ads_google"
  if (network === "tiktok") return "ads_tiktok"
  return "ads_meta"
}

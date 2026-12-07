export type HubProduct = {
  key: string
  name: string
  house: "DigiMark101" | "Ava Skye"
  website: string
  summary: string
  opens: { href: string; label: string }[]
}

/** Add a later product here. Campaigns and records stay separated by key. */
export const HUB_PRODUCTS: HubProduct[] = [
  {
    key: "digimark101",
    name: "DigiMark101",
    house: "DigiMark101",
    website: "https://digimark101.com",
    summary: "The client studio. Campaigns, free social plays, media, and the public site run from this office.",
    opens: [
      { href: "https://digimark101.com", label: "Website" },
      { href: "/campaigns?product=digimark101", label: "Campaigns" },
      { href: "/social", label: "Social" },
      { href: "/media?product=digimark101", label: "Media" },
      { href: "/sequences?product=digimark101", label: "Mail" },
      { href: "/records?product=digimark101", label: "Records" },
      { href: "https://www.digimark101.com/studio", label: "Studio" },
    ],
  },
  {
    key: "survival-bookstore",
    name: "5 Best Survival Products",
    house: "DigiMark101",
    website: "https://5bestsurvivalproducts.com/id=675a8a66d07ca6c3e78e935f",
    summary: "Founder-managed survival bookstore and ClickBank promotion, separate from DigiMark101. Store content, checkout, affiliate attribution and sales have not been verified.",
    opens: [
      { href: "https://5bestsurvivalproducts.com/id=675a8a66d07ca6c3e78e935f", label: "Bookstore" },
      { href: "/campaigns?product=survival-bookstore", label: "Campaigns" },
      { href: "/media?product=survival-bookstore", label: "Media" },
      { href: "/sequences?product=survival-bookstore", label: "Mail" },
      { href: "/records?product=survival-bookstore", label: "Records" },
    ],
  },
]

export function isHubProduct(key: string) {
  return HUB_PRODUCTS.some((product) => product.key === key)
}

export function hubProduct(key: string | null | undefined) {
  return HUB_PRODUCTS.find((product) => product.key === key) ?? HUB_PRODUCTS[0]
}

/** Legacy untagged rows belong only to the original product, never every product. */
export function matchesHubProduct(storedKey: string | null | undefined, selectedKey: string) {
  return (storedKey || "digimark101") === selectedKey
}

export function campaignDraftKey(ownerId: string, productKey: string) {
  return `ava_office_campaign_draft:${ownerId}:${productKey}`
}

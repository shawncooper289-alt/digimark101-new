import type { StudioSeat } from "@/lib/studio/access"
import { seatAllows } from "@/lib/studio/access"

export type { StudioSeat }

export type StudioApp = {
  id: string
  name: string
  icon: string
  route: string
  group: "Today" | "People" | "Marketing" | "Sell" | "Workspace"
  minRole: Exclude<StudioSeat, "guest">
  founderOnly?: boolean
  grid: boolean
  description: string
  guidance: string
  connector?: string
}

export const STUDIO_APPS: StudioApp[] = [
  { id: "today", name: "Today", icon: "sun", route: "/studio", group: "Today", minRole: "member", grid: false, description: "Counts for this workspace and the desks you can open.", guidance: "Ask Ava which desk to open. She can list them and give you the route." },
  { id: "setup", name: "Account setup", icon: "user", route: "/studio/setup", group: "Today", minRole: "member", grid: false, description: "The account form for this login.", guidance: "Ava can walk the setup questions. She does not invent a business name." },
  { id: "contacts", name: "Contacts", icon: "users", route: "/studio/contacts", group: "People", minRole: "member", grid: true, description: "People saved in this workspace.", guidance: "Ava can add or update a contact here. She does not email or text them." },
  { id: "pipeline", name: "Pipelines", icon: "kanban", route: "/studio/pipeline", group: "People", minRole: "member", grid: true, description: "Deals on the sales pipeline.", guidance: "Ava can add a deal or move its stage. Stages are new, qualified, proposal, won, and lost." },
  { id: "inbox", name: "Inbox", icon: "inbox", route: "/studio/inbox", group: "People", minRole: "member", grid: true, description: "Messages logged in this workspace. A queued reply is not delivered.", guidance: "Ava can log a message. Queueing a reply keeps it here." },
  { id: "calendar", name: "Calendars", icon: "calendar", route: "/studio/calendar", group: "People", minRole: "member", grid: true, description: "Calendars and bookings stored here. Google Calendar is not synced.", guidance: "Ava can add a calendar or book a time. She does not text a reminder." },
  { id: "phone", name: "Phone", icon: "phone", route: "/studio/phone", group: "People", minRole: "admin", grid: true, connector: "phone", description: "Call notes and an outbound queue. The carrier is not dialed.", guidance: "Ava can save a call note. She cannot place the call until a carrier is connected, and even then it waits for approval." },
  { id: "email", name: "Email sequences", icon: "mail", route: "/studio/campaigns", group: "Marketing", minRole: "member", grid: true, connector: "email", description: "Campaigns and sequence steps. Queueing does not send mail.", guidance: "Ava can draft a campaign or a step. She will not say it was delivered." },
  { id: "sms", name: "SMS", icon: "message", route: "/studio/sms", group: "Marketing", minRole: "member", grid: true, connector: "sms", description: "Text drafts on the sms channel. Queueing does not text anyone.", guidance: "Ava can write the text. The outbox shows not connected until the carrier keys exist." },
  { id: "websites", name: "Websites", icon: "globe", route: "/studio/websites", group: "Marketing", minRole: "member", grid: true, description: "Site records. They are drafts and are not hosted from this desk.", guidance: "Ava can save a site name, path, and headline. She cannot publish a domain from here." },
  { id: "landing_pages", name: "Landing pages", icon: "panel", route: "/studio/pages", group: "Marketing", minRole: "member", grid: true, description: "Page copy linked to a website id when you have one.", guidance: "Ava can write the page. It is not a live URL." },
  { id: "funnels", name: "Funnels", icon: "filter", route: "/studio/sites", group: "Marketing", minRole: "member", grid: true, description: "Funnel steps saved with the site record. Nothing is published.", guidance: "Ava can save a draft funnel. Publishing a site is a separate step this desk does not take." },
  { id: "forms", name: "Forms and surveys", icon: "form", route: "/studio/forms", group: "Marketing", minRole: "member", grid: true, description: "Forms, surveys, and quizzes, and the answers stored here.", guidance: "Ava can create a form or store an answer. There is no public embed on this desk." },
  { id: "content", name: "Content", icon: "pen", route: "/studio/content", group: "Marketing", minRole: "member", grid: true, description: "Posts, articles, scripts, and captions. Files stay in Media.", guidance: "Ava can save the copy. She does not publish it. Media holds the files." },
  { id: "social", name: "Social planner", icon: "share", route: "/studio/social", group: "Marketing", minRole: "member", grid: true, connector: "social", description: "Drafts and a schedule mark. Marking scheduled does not publish.", guidance: "Ava can draft a post. She does not post it to the network." },
  { id: "youtube", name: "YouTube", icon: "video", route: "/studio/youtube", group: "Marketing", minRole: "member", grid: true, connector: "youtube", description: "Titles, descriptions, and scripts. Queueing does not upload.", guidance: "Ava can write the video page. Upload waits on the YouTube key and an approval, and this app still does not call YouTube." },
  { id: "video", name: "Video maker", icon: "clapper", route: "/studio/video", group: "Marketing", minRole: "member", grid: true, description: "Scripts, scenes, and renders stored for this workspace.", guidance: "Ava can turn a brief into a script. A preview draft is not a finished video." },
  { id: "reputation", name: "Reputation", icon: "star", route: "/studio/reputation", group: "Marketing", minRole: "member", grid: true, connector: "reviews", description: "Reviews someone pasted in, replies, and review requests that stay queued.", guidance: "Ava can log a review or save a reply. She does not post it to Google or Facebook." },
  { id: "ads", name: "Ads", icon: "megaphone", route: "/studio/ads", group: "Marketing", minRole: "admin", grid: true, connector: "ads_meta", description: "Ad plans and creatives. The budget number is not spent.", guidance: "Ava can draft the ad. She cannot open an ad account or spend." },
  { id: "workflows", name: "Workflows", icon: "workflow", route: "/studio/automations", group: "Marketing", minRole: "member", grid: true, description: "Rules that run inside this workspace. A send step is saved, not delivered.", guidance: "Ava can save a rule. Outbound steps are drafts." },
  { id: "affiliates", name: "Affiliates", icon: "link", route: "/studio/affiliates", group: "Marketing", minRole: "member", grid: true, description: "Partner names, codes, and links. Clicks and payouts are not tracked.", guidance: "Ava can save a partner link. She does not invent clicks or commissions." },
  { id: "invoices", name: "Invoices", icon: "receipt", route: "/studio/invoices", group: "Sell", minRole: "member", grid: true, connector: "payments", description: "Invoice drafts. Requesting payment does not charge a card or change PayPal.", guidance: "Ava can draft an invoice. A payment request is a record. Nobody is charged from this desk." },
  { id: "memberships", name: "Memberships", icon: "badge", route: "/studio/memberships", group: "Sell", minRole: "member", grid: true, connector: "payments", description: "Plans and a roster for this workspace. A listed person has not been charged.", guidance: "Ava can save a plan or a roster row. DigiMark101 membership checkout stays on the pricing page." },
  { id: "courses", name: "Courses", icon: "book", route: "/studio/courses", group: "Sell", minRole: "member", grid: true, description: "Courses, lessons, and a roster. No classroom is hosted from here.", guidance: "Ava can write a lesson and list a person. She does not email the roster." },
  { id: "orders", name: "Store orders", icon: "receipt", route: "/studio/orders", group: "Sell", minRole: "member", grid: false, description: "Orders belonging to this account.", guidance: "An order is not paid until the payment provider confirms it." },
  { id: "products", name: "Products", icon: "store", route: "/studio/products", group: "Sell", minRole: "admin", grid: true, description: "Store products for this workspace.", guidance: "Publishing a product does not charge anyone." },
  { id: "offers", name: "Offers", icon: "badge", route: "/studio/offers", group: "Sell", minRole: "admin", grid: true, description: "Offer drafts for this workspace.", guidance: "Publishing an offer does not charge anyone." },
  { id: "reports", name: "Reports", icon: "chart", route: "/studio/reports", group: "Workspace", minRole: "member", grid: true, description: "Counts of rows in this workspace. These are not ad results.", guidance: "Ava can read the counts she is given. She does not invent traffic or revenue." },
  { id: "team", name: "Team", icon: "bot", route: "/studio/team", group: "Workspace", minRole: "owner", founderOnly: true, grid: true, description: "Ava’s brand-aware agents. The desk itself is the Team page from the open team pull request.", guidance: "The Team desk is /studio/team. Ava manages the agents there. Do not invent a second team." },
  { id: "leads", name: "Leads", icon: "target", route: "/studio/leads", group: "Workspace", minRole: "member", grid: false, description: "Lead notes for niches. Private contact details stay out of this list.", guidance: "Ava can note a niche. She does not paste private emails into the lead board." },
  { id: "files", name: "Files", icon: "file", route: "/studio/files", group: "Workspace", minRole: "member", grid: false, description: "Files in this login’s private folder.", guidance: "Ava can talk about a file you already stored. She does not invent an upload." },
  { id: "media", name: "Media", icon: "image", route: "/studio/media", group: "Workspace", minRole: "member", grid: false, description: "Images, video files, and documents for this workspace.", guidance: "Ava can point you at the media library. Content copy lives on the Content desk." },
  { id: "builds", name: "Builds", icon: "layers", route: "/studio/builds", group: "Workspace", minRole: "member", grid: false, description: "Build assets saved for this workspace.", guidance: "Ava can open Builds with you. She uses only files that are already stored." },
  { id: "business", name: "Business setup", icon: "store", route: "/studio/business", group: "Workspace", minRole: "member", grid: false, description: "The business profile for this workspace.", guidance: "Ava uses the business profile you saved. She does not invent a phone number or address." },
  { id: "memory", name: "Memory", icon: "brain", route: "/studio/memory", group: "Workspace", minRole: "member", grid: false, description: "Facts Ava keeps for this workspace.", guidance: "Ava can remember a fact after you confirm it. It is not shared with another login." },
  { id: "knowledge", name: "Ava skills", icon: "spark", route: "/studio/knowledge", group: "Workspace", minRole: "member", grid: false, description: "The skill book Ava is allowed to use.", guidance: "Ava can explain a skill. She still will not invent proof." },
  { id: "apps", name: "Connected apps", icon: "plug", route: "/studio/apps", group: "Workspace", minRole: "member", grid: false, description: "Which outside tools are actually connected, and which are not.", guidance: "If a tool says it is not connected, Ava does not pretend a send went out." },
  { id: "backend", name: "Backend", icon: "server", route: "/studio/backend", group: "Workspace", minRole: "owner", founderOnly: true, grid: false, description: "Managed backend requests. A project is not created when the management keys are missing.", guidance: "Only the founder office opens another workspace’s backend. A request does not invent a project." },
]

const byId = new Map(STUDIO_APPS.map((app) => [app.id, app]))

export function appById(id: string) {
  return byId.get(id) ?? null
}

export function appByRoute(path: string) {
  const clean = path.split("?")[0] || "/"
  return STUDIO_APPS.find((app) => app.route === clean) ?? null
}

export function visibleApps(seat: StudioSeat, founder: boolean) {
  return STUDIO_APPS.filter((app) => {
    if (app.founderOnly && !founder) return false
    if (seat === "guest") return app.minRole === "member"
    return seatAllows(seat, app.minRole)
  })
}

export function navGroups(seat: StudioSeat, founder: boolean) {
  const groups: { label: string; items: { href: string; label: string }[] }[] = []
  for (const app of visibleApps(seat, founder)) {
    const group = groups.find((item) => item.label === app.group)
    const entry = { href: app.route, label: app.name }
    if (group) group.items.push(entry)
    else groups.push({ label: app.group, items: [entry] })
  }
  return groups
}

export function studioAppsBrief() {
  const lines = STUDIO_APPS.map((app) => {
    const gate = app.founderOnly ? " Founder only." : ""
    const connector = app.connector ? " Outside delivery is not called from this desk." : ""
    return `${app.name}: ${app.route}. ${app.description}${gate}${connector}`
  })
  return `Work desks:\n${lines.join("\n")}\nWhen someone asks which apps exist, list the name, the route, and whether delivery leaves the workspace. Do not call a queued row delivered.`
}

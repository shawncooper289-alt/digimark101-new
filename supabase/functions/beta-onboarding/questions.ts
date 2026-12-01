// Interview copy for the beta-onboarding edge function.
// Playbook questions match lib/ava/onboarding-playbook.ts (id, ask, suggestions, fields, when).
// Legacy questions match the deployed beta-onboarding function (version 2).

export type NicheBranch = "local_service" | "professional" | "ecommerce" | "creator" | "other"

export type QuestionKind = "text" | "email" | "website" | "roadblock" | "socials" | "offer"

export type InterviewQuestion = {
  id: string
  ask: string
  suggestions: readonly string[]
  fields: readonly string[]
  required: boolean
  kind: QuestionKind
  when?: readonly NicheBranch[]
}

export type LegacyQuestion = {
  step: number
  field: string
  question: string
  required: boolean
  kind: "text" | "email" | "website"
}

export const PLAYBOOK_QUESTIONS: readonly InterviewQuestion[] = [
  { id: "name", ask: "What should I call you?", suggestions: ["just my first name", "I'd rather not say yet"], fields: ["client_name"], required: true, kind: "text" },
  { id: "business_name", ask: "What's the business called?", suggestions: ["I don't have a name yet", "it's just me for now"], fields: ["business_name"], required: true, kind: "text" },
  { id: "niche", ask: "What do you do? For example, a bakery, a roofer, or a coaching business.", suggestions: ["a bakery", "a roofer", "a coaching business", "I'm not sure yet"], fields: ["niche"], required: false, kind: "text" },
  { id: "service_area", ask: "Where are you, and where are your customers? A city is plenty.", suggestions: ["my city", "online only", "the United States"], fields: ["service_area", "business_address"], required: false, kind: "text", when: ["local_service", "professional", "other"] },
  { id: "ship_area", ask: "Where do you sell or ship?", suggestions: ["the United States", "online only", "my city"], fields: ["service_area"], required: false, kind: "text", when: ["ecommerce"] },
  { id: "offer", ask: "What do you sell, and what does it cost? A rough price is fine.", suggestions: ["I don't know the price yet", "a service", "a product", "a class or a course"], fields: ["offer", "pricing"], required: false, kind: "offer" },
  { id: "buyer", ask: "Who are your customers? A kind of person is perfect, not everyone.", suggestions: ["I'm not sure yet", "local homeowners", "small business owners", "people shopping online"], fields: ["target_customer"], required: false, kind: "text" },
  { id: "goals", ask: "What would you love to see happen first? If you have a time in mind, add it, like this month or this spring.", suggestions: ["more people calling", "a few sales", "a fuller calendar", "I'm not sure yet"], fields: ["goals"], required: false, kind: "text" },
  { id: "roadblock", ask: "What's the biggest thing slowing your business down or holding back growth right now? For example, not enough people hearing about you, or a website that doesn't say what you do. If you don't have one, just say so.", suggestions: ["not enough people know about us", "the website doesn't explain what we do", "I don't have one"], fields: ["main_roadblock"], required: false, kind: "roadblock" },
  { id: "tools", ask: "What do you use to run things today? A website, email, a calendar, a spreadsheet of customer names, or nothing yet.", suggestions: ["nothing yet", "a website", "email", "a calendar"], fields: ["current_tools"], required: false, kind: "text" },
  { id: "website", ask: "Do you have a website? Paste the address, or say you don't have one.", suggestions: ["I don't have one", "I have one, but it's not ready"], fields: ["business_website"], required: true, kind: "website" },
  { id: "socials", ask: "Which social pages should I know about? Instagram, Facebook, Google, or others. Paste a link, name them, or say none.", suggestions: ["none", "Instagram", "Facebook", "Google"], fields: ["social_profiles"], required: false, kind: "socials" },
  { id: "brand", ask: "How should the brand feel? Colors, a logo, or words like warm, simple, or bold.", suggestions: ["no logo yet", "simple and warm", "I'll add a logo later"], fields: ["brand_colors", "logo_note"], required: false, kind: "text" },
  { id: "booking_hours", ask: "When can people book time with you?", suggestions: ["weekdays 9 to 5", "by appointment", "I don't take bookings"], fields: ["booking_hours"], required: false, kind: "text", when: ["local_service", "professional", "creator"] },
  { id: "lead_sources", ask: "Where do customers come from today? For example, friends telling friends, Google, Instagram, or nowhere yet.", suggestions: ["friends and referrals", "Instagram", "Google", "nowhere yet"], fields: ["lead_sources"], required: false, kind: "text" },
  { id: "compliance", ask: "I only email people who have agreed to hear from you. Anything else I should be careful about?", suggestions: ["email only when they agree", "nothing else", "I'm not sure yet"], fields: ["compliance_notes"], required: false, kind: "text" },
  { id: "email", ask: "What email should this DigiMark101 account use?", suggestions: [], fields: ["personal_email"], required: true, kind: "email" },
]

/** Original optional contact questions the playbook folds into other answers or does not ask. */
export const CONTACT_QUESTIONS: readonly InterviewQuestion[] = [
  { id: "business_email", ask: "What is your business email?", suggestions: ["I don't have one"], fields: ["business_email"], required: false, kind: "text" },
  { id: "personal_phone", ask: "What is your personal cellphone number?", suggestions: ["I don't have one"], fields: ["personal_phone"], required: false, kind: "text" },
  { id: "business_phone", ask: "What is your business phone number?", suggestions: ["I don't have one"], fields: ["business_phone"], required: false, kind: "text" },
]

export const LEGACY_QUESTIONS: readonly LegacyQuestion[] = [
  { step: 1, field: "client_name", question: "What is your full name?", required: true, kind: "text" },
  { step: 2, field: "personal_email", question: "What is your personal email?", required: true, kind: "email" },
  { step: 3, field: "business_email", question: "What is your business email?", required: false, kind: "text" },
  { step: 4, field: "business_name", question: "What is your business or product name?", required: true, kind: "text" },
  { step: 5, field: "personal_phone", question: "What is your personal cellphone number?", required: false, kind: "text" },
  { step: 6, field: "business_phone", question: "What is your business phone number?", required: false, kind: "text" },
  { step: 7, field: "business_address", question: "What is your business address?", required: false, kind: "text" },
  { step: 8, field: "business_website", question: "What is your business website?", required: true, kind: "website" },
  { step: 9, field: "facebook_url", question: "Please paste your Facebook page URL.", required: false, kind: "text" },
  { step: 10, field: "instagram_url", question: "If you have Instagram, paste the URL.", required: false, kind: "text" },
  { step: 11, field: "google_business_url", question: "If you have a Google Business Profile, paste the link.", required: false, kind: "text" },
]

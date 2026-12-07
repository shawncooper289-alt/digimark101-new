import fs from "node:fs"
import path from "node:path"
import type { MetadataRoute } from "next"
import { headers } from "next/headers"
import { agencyPages } from "@/lib/agency-pages"
import { pageLastModified } from "@/lib/seo/sitemap-dates"
import { caseStudies, posts, services, site } from "@/lib/site"
import { LEAD_NICHE_KEYS } from "@/lib/store/catalog"
import { bareHost, surfaceForHost } from "@/lib/store/hosts"

function mtime(file: string) {
  try {
    return fs.statSync(path.join(/* turbopackIgnore: true */ process.cwd(), file)).mtime
  } catch {
    return null
  }
}

function dated(urlPath: string, contentDate?: string | null): Date | undefined {
  return pageLastModified({ path: urlPath, contentDate, mtime })
}

export const dynamic = "force-dynamic"

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const host = bareHost((await headers()).get("x-forwarded-host") || (await headers()).get("host"))
  const surface = surfaceForHost(host)
  const last = new Date("2026-11-19T00:00:00Z")
  if (surface?.id === "store") {
    return [{ url: `${surface.origin}/`, lastModified: last, changeFrequency: "weekly" as const, priority: 1 }]
  }
  if (surface?.id === "leads") {
    return [
      { url: `${surface.origin}/`, lastModified: last, changeFrequency: "weekly" as const, priority: 1 },
      ...LEAD_NICHE_KEYS.map((key) => ({ url: `${surface.origin}/${key}`, lastModified: last, changeFrequency: "weekly" as const, priority: 0.8 })),
    ]
  }
  if (surface?.id === "offers") {
    return [{ url: `${surface.origin}/`, lastModified: last, changeFrequency: "weekly" as const, priority: 1 }]
  }
  const staticPaths = [
    "",
    "/agency",
    "/services",
    "/work",
    "/pricing",
    "/about",
    "/contact",
    "/blog",
    "/ava",
    "/beta",
    "/marketplace",
    "/store",
    "/leads",
    "/offers",
    "/start",
    "/privacy",
    "/terms",
  ]

  return [
    ...staticPaths.map((urlPath) => ({
      url: `${site.url}${urlPath || "/"}`,
      lastModified: dated(urlPath),
      changeFrequency: urlPath === "" || urlPath === "/blog" ? ("weekly" as const) : ("monthly" as const),
      priority: urlPath === "" ? 1 : urlPath === "/agency" || urlPath === "/services" ? 0.9 : 0.7,
    })),
    ...agencyPages.map((page) => ({
      url: `${site.url}${page.path}`,
      lastModified: dated(page.path),
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
    ...services.map((service) => ({
      url: `${site.url}/services/${service.slug}`,
      lastModified: dated(`/services/${service.slug}`),
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
    ...caseStudies.map((study) => ({
      url: `${site.url}/work/${study.slug}`,
      lastModified: dated(`/work/${study.slug}`),
      changeFrequency: "monthly" as const,
      priority: 0.5,
    })),
    ...posts.map((post) => ({
      url: `${site.url}/blog/${post.slug}`,
      lastModified: new Date(`${post.date}T00:00:00Z`),
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
  ]
}

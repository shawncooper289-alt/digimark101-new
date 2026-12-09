import { createServerClient } from "@supabase/ssr"
import { NextResponse, type NextRequest } from "next/server"
import { surfaceRewritePath } from "@/lib/store/hosts"
import { supabasePublicConfig } from "@/lib/supabase/config"

function requestHost(request: NextRequest) {
  const forwarded = request.headers.get("x-forwarded-host") || request.headers.get("host") || ""
  return forwarded.split(",")[0]?.trim().split(":")[0]?.toLowerCase() || ""
}

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname
  const privatePaths = ["/studio/team", "/studio/backend", "/studio/admin", "/studio/office", "/admin", "/office", "/api/office", "/api/studio/team", "/api/agents", "/api/connectors/muse", "/api/studio/lead-prices"]
  if (privatePaths.some(path => pathname === path || pathname.startsWith(`${path}/`))) {
    return new NextResponse(null, { status: 404 })
  }
  if (requestHost(request) === "digimark101.com") {
    const url = request.nextUrl.clone()
    url.protocol = "https:"
    url.host = "www.digimark101.com"
    return NextResponse.redirect(url, 308)
  }

  const rewritten = surfaceRewritePath(requestHost(request), request.nextUrl.pathname)
  const rewriteUrl = request.nextUrl.clone()
  if (rewritten) rewriteUrl.pathname = rewritten
  const pass = () => (rewritten ? NextResponse.rewrite(rewriteUrl) : NextResponse.next({ request }))

  let response = pass()
  const config = supabasePublicConfig()
  if (!config) return response

  const supabase = createServerClient(config.url, config.key, {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
        response = pass()
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
      },
    },
  })

  await supabase.auth.getUser()
  return response
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
}

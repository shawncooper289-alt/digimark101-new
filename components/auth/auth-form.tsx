"use client"

import Link from "next/link"
import { useState } from "react"
import { useAvaForm } from "@/components/ava/use-ava-form"
import { DigiMarkLogo } from "@/components/branding/digimark-logo"
import { TurnstileField } from "@/components/security/turnstile-field"
import { authCallbackUrl } from "@/lib/auth/site-url"
import { EMAIL_PATTERN, emailFieldError, PASSWORD_RULE, signupPasswordError } from "@/lib/auth/password"
import { createSupabaseBrowser } from "@/lib/supabase/browser"

export function AuthForm({
  mode,
  nextPath = "/studio",
  initialEmail = "",
}: {
  mode: "login" | "signup"
  nextPath?: string
  initialEmail?: string
}) {
  const [email, setEmail] = useState(() => (EMAIL_PATTERN.test(initialEmail.trim()) ? initialEmail.trim() : ""))
  const [password, setPassword] = useState("")
  const [emailError, setEmailError] = useState("")
  const [passwordError, setPasswordError] = useState("")
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")
  const [pending, setPending] = useState(false)
  const [turnstileToken, setTurnstileToken] = useState("")
  const [turnstileReset, setTurnstileReset] = useState(0)
  const supabase = createSupabaseBrowser()
  useAvaForm((fills) => {
    if (fills.email) setEmail(fills.email)
  })

  async function sendSignInLink() {
    if (pending) return
    setError("")
    setMessage("")
    const nextEmailError = emailFieldError(email)
    setEmailError(nextEmailError)
    if (nextEmailError) return
    setPending(true)
    try {
      const response = await fetch("/api/auth/magic", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
        signal: AbortSignal.timeout(15000),
      })
      const data = (await response.json()) as { error?: string; message?: string }
      if (!response.ok) {
        setError(data.error || "Could not send the sign-in link. Try again in a minute.")
        return
      }
      setMessage(data.message || "If this email already has an account, a sign-in link is on the way.")
    } catch {
      setError("Could not send the sign-in link. Try again in a minute.")
    } finally {
      setPending(false)
    }
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (pending) return
    setError("")
    setMessage("")
    const nextEmailError = emailFieldError(email)
    const nextPasswordError = mode === "signup" ? signupPasswordError(password) : password ? "" : "Enter your password."
    setEmailError(nextEmailError)
    setPasswordError(nextPasswordError)
    if (nextEmailError || nextPasswordError) return
    if (!supabase) {
      setError("Sign-in is not available yet. You can still open the preview studio.")
      return
    }
    setPending(true)
    const expireTurnstile = () => {
      setTurnstileToken("")
      setTurnstileReset((value) => value + 1)
    }
    try {
      const guard = await fetch("/api/auth/guard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: mode, turnstileToken }),
      })
      if (!guard.ok) {
        const payload = (await guard.json().catch(() => null)) as { error?: string } | null
        setError(payload?.error || "Too many tries. Wait a minute and try again.")
        expireTurnstile()
        return
      }
      const result = mode === "login"
        ? await supabase.auth.signInWithPassword({ email: email.trim(), password })
        : await supabase.auth.signUp({
            email: email.trim(),
            password,
            options: { emailRedirectTo: authCallbackUrl() },
          })
      if (result.error) {
        setError(mode === "login"
          ? "Sign-in did not go through. Check your email and password, or try again in a minute."
          : "Could not create your account right now. Please try again in a minute. If it keeps happening, write to the studio.")
        expireTurnstile()
        return
      }
      if (mode === "signup" && !result.data.session) {
        setMessage(`We sent a confirmation email to ${email.trim()}. Open it to confirm your account. If you don't see it, check spam.`)
        expireTurnstile()
        return
      }
      const destination = nextPath.startsWith("/start") || nextPath.startsWith("/studio") || nextPath.startsWith("/store") || nextPath.startsWith("/leads") || nextPath.startsWith("/offers") ? nextPath : "/studio"
      window.location.assign(destination)
    } catch {
      setError("Could not reach the sign-in service. Please try again in a minute.")
        expireTurnstile()
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-5 py-16">
      <Link href="/" aria-label="DigiMark101 home">
        <DigiMarkLogo variant="paper" />
      </Link>
      <h1 className="display mt-8 text-4xl">{mode === "login" ? "Sign in" : "Create your workspace"}</h1>
      <p className="mt-3 text-sm text-ink-soft">
        Each login is one client, and your workspace stays private to you. Signing in does not buy a lead list or start a membership charge.
      </p>
      {supabase ? null : (
        <p className="mt-4 rounded-2xl bg-mist px-3 py-3 text-sm">
          Sign-in is not configured yet. You can still open the <Link className="underline" href="/studio">preview studio</Link>. It stays in this browser.
        </p>
      )}
      <form onSubmit={onSubmit} noValidate className="mt-6 grid gap-3">
        <label className="grid gap-1 text-sm" htmlFor="auth-email">
          Email
          <input
            id="auth-email"
            data-ava-field="email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            aria-invalid={emailError ? true : undefined}
            aria-describedby={emailError ? "auth-email-error" : undefined}
            className="min-h-11 rounded-2xl border border-ink/15 bg-mist px-3 text-ink"
          />
        </label>
        {emailError ? (
          <p id="auth-email-error" className="text-sm text-signal" role="alert">
            {emailError}
          </p>
        ) : null}
        <label className="grid gap-1 text-sm" htmlFor="auth-password">
          Password
          <input
            id="auth-password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            aria-invalid={passwordError ? true : undefined}
            aria-describedby={mode === "signup" ? "auth-password-rule" : passwordError ? "auth-password-error" : undefined}
            className="min-h-11 rounded-2xl border border-ink/15 bg-mist px-3 text-ink"
          />
        </label>
        {mode === "signup" ? (
          <p id="auth-password-rule" className="text-sm text-ink-soft">
            {PASSWORD_RULE}
          </p>
        ) : null}
        {passwordError ? (
          <p id="auth-password-error" className="text-sm text-signal" role="alert">
            {passwordError}
          </p>
        ) : null}
        {mode === "login" ? (
          <div className="grid gap-2 text-sm">
            <p>
              <Link href="/forgot-password" className="underline">
                Forgot password?
              </Link>
            </p>
            <p className="text-ink-soft">
              The password for this email is the DigiMark101 account password. A beta welcome is still the email link from the beta page. Already signed in from that link? <Link href="/reset-password" className="underline">Choose a password</Link>.
            </p>
            <button
              type="button"
              className="w-fit underline"
              disabled={pending || Boolean(emailFieldError(email))}
              onClick={() => void sendSignInLink()}
            >
              Email me a sign-in link
            </button>
          </div>
        ) : null}
        <TurnstileField onToken={setTurnstileToken} resetKey={turnstileReset} />
        {error ? <p className="text-sm text-signal" role="alert">{error}</p> : null}
        {message ? <p className="text-sm">{message}</p> : null}
        <button type="submit" disabled={pending} className="btn btn-signal">
          {pending ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}
        </button>
      </form>
      <p className="mt-4 text-sm">
        {mode === "login" ? <Link href={nextPath.startsWith("/start") ? `/signup?next=${encodeURIComponent(nextPath)}` : "/signup"} className="underline">Create an account</Link> : <Link href={nextPath.startsWith("/start") ? `/login?next=${encodeURIComponent(nextPath)}` : "/login"} className="underline">Already have an account</Link>}
      </p>
    </div>
  )
}

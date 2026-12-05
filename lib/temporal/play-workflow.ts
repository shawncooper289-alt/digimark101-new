/**
 * Temporal PlayWorkflow skeleton for Ava Skye.
 * Ava starts this workflow. Specialist calls are Activities that use Vercel AI Gateway.
 * Temporal guarantees the play runs to completion (retries, audit, human-in-loop).
 *
 * Worker note: Run a Temporal worker that registers this workflow and the activities.
 * Recommended: Temporal Cloud + a small Node worker (Vercel Functions or separate service).
 */

export type PlayInput = {
  ownerId: string
  playId: string
  brief: string
  specialistIds: string[] // subset of the 7 (excluding ava)
  context?: string
}

export type Assignment = {
  id: string
  specialistId: string
  brief: string
  status: "pending" | "running" | "done" | "failed" | "blocked"
  result?: string
}

/**
 * Workflow definition (pseudo — implement with @temporalio/workflow).
 * In real code this lives in a worker package that imports Temporal SDK.
 */
export async function PlayWorkflow(input: PlayInput): Promise<{ closed: boolean; assignments: Assignment[] }> {
  // 1. Persist play start in Supabase (Activity)
  // 2. For each specialist: run SpecialistActivity (calls AI Gateway)
  // 3. Ava reviews via QA / review Activity
  // 4. On fail: re-assign or rewrite
  // 5. Mark done or blocked with named reason
  // 6. Return final status so Ava can report to the user

  // Placeholder implementation until the Temporal worker is fully wired.
  const assignments: Assignment[] = input.specialistIds.map((id, i) => ({
    id: `${input.playId}-${i}`,
    specialistId: id,
    brief: input.brief,
    status: "pending" as const,
  }))

  return {
    closed: false,
    assignments,
  }
}

/**
 * Activity: call one specialist through Vercel AI Gateway.
 * This runs outside the workflow (non-deterministic).
 */
export async function SpecialistActivity(input: {
  specialistId: string
  brief: string
  systemPrompt: string
  gatewayModel: string
}): Promise<{ text: string; ok: boolean }> {
  // In the real worker: import { callModel } from "../ai/gateway"
  // const result = await callModel({ modelId: input.gatewayModel, system: input.systemPrompt, prompt: input.brief })
  // return { text: result.text, ok: result.ok }

  return { text: `[placeholder for ${input.specialistId}]`, ok: true }
}

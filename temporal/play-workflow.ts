/**
 * Temporal PlayWorkflow for Ava Skye seven-model crew.
 * Uses @temporalio/vercel-ai-sdk so model calls are durable Activities.
 */

import { proxyActivities } from "@temporalio/workflow"

export type PlayInput = {
  ownerId: string
  playId: string
  brief: string
  specialistIds: string[]
  context?: string
}

export type Assignment = {
  id: string
  specialistId: string
  brief: string
  status: "pending" | "running" | "done" | "failed" | "blocked"
  result?: string
}

const { runSpecialist } = proxyActivities<{
  runSpecialist: (input: {
    specialistId: string
    brief: string
    systemPrompt: string
    gatewayModel: string
  }) => Promise<{ text: string; ok: boolean }>
}>({
  startToCloseTimeout: "2 minutes",
})

export async function PlayWorkflow(input: PlayInput): Promise<{
  closed: boolean
  assignments: Assignment[]
}> {
  const assignments: Assignment[] = []

  for (const specialistId of input.specialistIds) {
    const result = await runSpecialist({
      specialistId,
      brief: input.brief,
      systemPrompt: `You are the ${specialistId} specialist. Report only facts from the brief. Do not invent results.`,
      gatewayModel: "openai/gpt-4o-mini",
    })

    assignments.push({
      id: `${input.playId}-${specialistId}`,
      specialistId,
      brief: input.brief,
      status: result.ok ? "done" : "failed",
      result: result.text,
    })
  }

  return { closed: true, assignments }
}

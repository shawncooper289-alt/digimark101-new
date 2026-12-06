import { Client, Connection } from "@temporalio/client"
import type { PlayInput } from "../../temporal/play-workflow"

let client: Client | null = null

async function getClient() {
  if (client) return client
  const connection = await Connection.connect({
    address: process.env.TEMPORAL_ADDRESS,
    apiKey: process.env.TEMPORAL_API_KEY,
  })
  client = new Client({
    connection,
    namespace: process.env.TEMPORAL_NAMESPACE || "quickstart-shawncoop-c2b735f9",
  })
  return client
}

export async function startPlayWorkflow(input: PlayInput) {
  const c = await getClient()
  const handle = await c.workflow.start("PlayWorkflow", {
    taskQueue: "digimark101-plays",
    workflowId: `play-${input.playId}-${Date.now()}`,
    args: [input],
  })
  return { workflowId: handle.workflowId, runId: handle.firstExecutionRunId }
}

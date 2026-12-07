import "server-only"
import { createHash } from "node:crypto"
import { Client, Connection, WorkflowExecutionAlreadyStartedError, WorkflowIdReusePolicy } from "@temporalio/client"

const taskQueue = "digimark101-plays-v2"
let pending: Promise<{ client: Client; connection: Connection }> | null = null

async function temporal() {
  const address = process.env.TEMPORAL_ADDRESS?.trim()
  const namespace = process.env.TEMPORAL_NAMESPACE?.trim()
  const apiKey = process.env.TEMPORAL_API_KEY?.trim()
  if (!address || !namespace || !apiKey) throw new Error("Temporal is not configured")
  if (!pending) {
    pending = Connection.connect({ address, tls: true, apiKey, connectTimeout: "5 seconds" })
      .then(connection => ({ connection, client: new Client({ connection, namespace }) }))
      .catch(error => { pending = null; throw error })
  }
  return pending
}

function workflowId(ownerId: string, requestId: string) {
  return `owner-${ownerId}-${createHash("sha256").update(requestId).digest("hex").slice(0, 32)}`
}

export async function startOwnerPlay(ownerId: string, requestId: string, brief: string) {
  const { client, connection } = await temporal()
  const id = workflowId(ownerId, requestId)
  return connection.withDeadline(Date.now() + 8000, async () => {
    try {
      const existing = await client.workflow.getHandle(id).describe()
      return { workflowId: id, status: existing.status.name, existing: true }
    } catch (error) {
      if (!(error instanceof Error) || error.name !== "WorkflowNotFoundError") throw error
    }
    const queue = await client.workflowService.describeTaskQueue({
      namespace: process.env.TEMPORAL_NAMESPACE!.trim(), taskQueue: { name: taskQueue }, taskQueueType: 1,
    })
    const recent = queue.pollers?.some(poller => {
      const time = Number(poller.lastAccessTime?.seconds ?? 0) * 1000
      return time > Date.now() - 120_000
    })
    if (!recent) throw new Error("Temporal worker is not polling; no workflow started")
    try {
      await client.workflow.start("PlayWorkflow", {
        taskQueue, workflowId: id, workflowIdReusePolicy: WorkflowIdReusePolicy.REJECT_DUPLICATE,
        workflowExecutionTimeout: "45 minutes",
        args: [{ ownerId, brief, specialistIds: ["research", "copy", "pages", "email", "social", "qa"] }],
      })
    } catch (error) {
      if (!(error instanceof WorkflowExecutionAlreadyStartedError)) throw error
    }
    return { workflowId: id, status: "RUNNING", existing: false }
  })
}

export async function ownerPlayStatus(ownerId: string, id: string) {
  if (!id.startsWith(`owner-${ownerId}-`) || !/^owner-[a-zA-Z0-9-]+$/.test(id)) throw new Error("Invalid workflow id")
  const { client, connection } = await temporal()
  return connection.withDeadline(Date.now() + 8000, async () => {
    const handle = client.workflow.getHandle(id)
    const info = await handle.describe()
    return { workflowId: id, status: info.status.name, result: info.status.name === "COMPLETED" ? await handle.result() : null }
  })
}

export type OutboxStatus = "pending_approval" | "not_connected" | "approved_held" | "rejected"

export type OutboxDecision = {
  status: OutboxStatus
  summary: string
}

const HELD = "Approved and held in this workspace. The provider was not called, so this was not delivered, published, charged, or dialed."

export function queueOutbox(connected: boolean): OutboxDecision {
  if (!connected) {
    return {
      status: "not_connected",
      summary: "Not connected. Nothing was sent, published, charged, or called.",
    }
  }
  return {
    status: "pending_approval",
    summary: "Waiting for the workspace owner to approve. Nothing has left this workspace.",
  }
}

export function decideOutbox(decision: "approve" | "reject", connected: boolean): OutboxDecision {
  if (decision === "reject") {
    return { status: "rejected", summary: "Rejected. Nothing was sent, published, charged, or called." }
  }
  if (!connected) {
    return {
      status: "not_connected",
      summary: "Not connected. Approval cannot deliver this. Nothing left the workspace.",
    }
  }
  return { status: "approved_held", summary: HELD }
}

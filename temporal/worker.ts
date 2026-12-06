/**
 * Temporal Worker for DigiMark101 seven-model plays.
 * Run with: npx tsx temporal/worker.ts
 * Requires TEMPORAL_ADDRESS, TEMPORAL_NAMESPACE, TEMPORAL_API_KEY
 * and AI_GATEWAY_API_KEY (or OPENAI_API_KEY for BYOK).
 */

import { NativeConnection, Worker } from "@temporalio/worker"
import { AiSdkPlugin } from "@temporalio/vercel-ai-sdk"
import { gateway } from "ai"
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)

async function run() {
  const connection = await NativeConnection.connect({
    address: process.env.TEMPORAL_ADDRESS || "quickstart-shawncoop-c2b735f9.nixxq.tmprl.cloud:7233",
    apiKey: process.env.TEMPORAL_API_KEY,
  })

  const worker = await Worker.create({
    connection,
    namespace: process.env.TEMPORAL_NAMESPACE || "quickstart-shawncoop-c2b735f9",
    taskQueue: "digimark101-plays",
    workflowsPath: require.resolve("./play-workflow"),
    activities: {
      // SpecialistActivity is defined in play-workflow.ts for now;
      // move to a dedicated activities file when expanding.
    },
    plugins: [
      new AiSdkPlugin({
        modelProvider: gateway, // routes through Vercel AI Gateway
      }),
    ],
  })

  await worker.run()
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})

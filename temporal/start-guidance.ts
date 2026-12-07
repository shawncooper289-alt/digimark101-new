/**
 * Client helper to start an Ava guidance workflow.
 * Run from a server environment that has Temporal connection details.
 *
 * Example:
 *   TEMPORAL_ADDRESS=... TEMPORAL_NAMESPACE=... npx tsx start-guidance.ts <userId>
 */
import { Connection, Client } from '@temporalio/client';

async function main() {
  const userId = process.argv[2];
  if (!userId) {
    console.error('Usage: tsx start-guidance.ts <userId>');
    process.exit(1);
  }

  const address = process.env.TEMPORAL_ADDRESS || 'localhost:7233';
  const namespace = process.env.TEMPORAL_NAMESPACE || 'default';
  const taskQueue = process.env.TEMPORAL_TASK_QUEUE || 'digimark101-ava';

  const connection = await Connection.connect({ address });
  const client = new Client({ connection, namespace });

  const handle = await client.workflow.start('avaGuidanceWorkflow', {
    taskQueue,
    workflowId: `ava-guidance-${userId}-${Date.now()}`,
    args: [{ userId, currentStage: 1 }],
  });

  console.log(`Started workflow ${handle.workflowId}`);
  console.log(`Run ID: ${handle.firstExecutionRunId}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

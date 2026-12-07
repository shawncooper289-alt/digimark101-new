const { NativeConnection, Worker } = require('@temporalio/worker')
const { createActivities } = require('./activities.cjs')

async function run() {
  for (const key of ['TEMPORAL_ADDRESS', 'TEMPORAL_NAMESPACE', 'TEMPORAL_API_KEY', 'OPENAI_API_KEY']) {
    if (!process.env[key]?.trim()) throw new Error(`Missing ${key}`)
  }
  const connection = await NativeConnection.connect({
    address: process.env.TEMPORAL_ADDRESS.trim(),
    tls: true,
    apiKey: process.env.TEMPORAL_API_KEY.trim(),
  })
  try {
    const worker = await Worker.create({
      connection,
      namespace: process.env.TEMPORAL_NAMESPACE.trim(),
      taskQueue: 'digimark101-plays-v2',
      workflowsPath: require.resolve('./workflows.cjs'),
      activities: createActivities(),
      maxConcurrentActivityTaskExecutions: 2,
      shutdownGraceTime: '20 seconds',
      shutdownForceTime: '25 seconds',
    })
    console.info('Temporal worker ready: digimark101-plays-v2')
    await worker.run()
  } finally {
    await connection.close()
  }
}
run().catch(() => { console.error('Temporal worker stopped; verify connection settings and worker logs.'); process.exitCode = 1 })

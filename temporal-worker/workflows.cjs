const { proxyActivities } = require('@temporalio/workflow')
const { runSpecialist } = proxyActivities({
  startToCloseTimeout: '90 seconds',
  scheduleToCloseTimeout: '6 minutes',
  retry: { initialInterval: '2 seconds', maximumInterval: '20 seconds', maximumAttempts: 3 },
})

async function PlayWorkflow(input) {
  const allowed = ['research', 'copy', 'pages', 'email', 'social', 'qa']
  if (!input || typeof input.ownerId !== 'string' || !input.ownerId || typeof input.brief !== 'string' || !input.brief.trim() || input.brief.length > 4000 || !Array.isArray(input.specialistIds) || input.specialistIds.length < 1 || input.specialistIds.length > 6 || input.specialistIds.some(id => !allowed.includes(id))) {
    throw new Error('Invalid play input')
  }
  const assignments = []
  for (const specialistId of [...new Set(input.specialistIds)]) {
    const context = specialistId === 'qa' ? assignments.map(item => `${item.specialistId}: ${item.result}`).join('\n').slice(0, 8000) : ''
    const result = await runSpecialist({ specialistId, brief: input.brief, context })
    assignments.push({ specialistId, status: 'done', result: result.text })
  }
  return { closed: true, draftOnly: true, assignments }
}
exports.PlayWorkflow = PlayWorkflow

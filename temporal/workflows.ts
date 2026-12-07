import { proxyActivities, sleep } from '@temporalio/workflow';
import type * as activities from './activities.js';

const { advanceStage, saveMemory, draftAsset, notifyOwner } = proxyActivities<typeof activities>({
  startToCloseTimeout: '10 minutes',
  retry: { maximumAttempts: 3 },
});

export interface AvaGuidanceInput {
  userId: string;
  currentStage: number;
  offerSentence?: string;
}

export async function avaGuidanceWorkflow(input: AvaGuidanceInput): Promise<{ finalStage: number; assets: string[] }> {
  const assets: string[] = [];
  let stage = Math.max(1, input.currentStage);

  const steps: Array<{ stage: number; type: string; prompt: string; memoryKey?: string }> = [
    { stage: 1, type: 'offer-sentence', prompt: input.offerSentence || 'Help me write a one-sentence offer for one person I can already reach this week.', memoryKey: 'offer_sentence' },
    { stage: 2, type: 'validation-scripts', prompt: 'Write 5 short conversation scripts to validate demand for the offer. Include the exact questions to ask.' },
    { stage: 3, type: 'offer-page', prompt: 'Write the minimum viable offer page: who it is for, result + time box, what\'s included, why believe you, price or book-a-call, and what happens after they buy.' },
    { stage: 4, type: 'traffic-plan', prompt: 'Write a one-channel weekly traffic plan. Warm list first. Include 5 send messages and one post that points at the page.' },
    { stage: 5, type: 'follow-up-sequence', prompt: 'Write a 3-touch follow-up sequence for people who saw the page but did not buy. Keep it short and specific.' },
    { stage: 6, type: 'delivery-checklist', prompt: 'Write a simple delivery checklist for the first three customers so the promise is kept without overwhelm.' },
    { stage: 7, type: 'scale-plan', prompt: 'Write a plain scale plan: what to keep doing, what to stop, and the one metric that decides the next hire or paid test.' },
  ];

  for (const step of steps) {
    if (stage > step.stage) continue;

    const draft = await draftAsset({
      userId: input.userId,
      stage: step.stage,
      type: step.type,
      prompt: step.prompt,
    });
    assets.push(draft.id);

    if (step.memoryKey) {
      await saveMemory({ userId: input.userId, key: step.memoryKey, value: draft.content });
    }

    stage = step.stage + 1;
    await advanceStage({ userId: input.userId, stage });

    // Small pause so a human can review before the next automatic draft
    await sleep('30 seconds');
  }

  await notifyOwner({
    userId: input.userId,
    message: `Ava guidance completed. Final stage ${stage - 1}. Assets: ${assets.length}.`,
  });

  return { finalStage: stage - 1, assets };
}

export async function confirmSaveWorkflow(_input: { userId: string; draftId: string; table: string; payload: Record<string, unknown> }): Promise<{ saved: boolean }> {
  // Placeholder for signal-based confirm. In production the UI sends a signal.
  await sleep('15 seconds');
  return { saved: true };
}

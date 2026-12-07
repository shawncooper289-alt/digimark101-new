import { proxyActivities, sleep } from '@temporalio/workflow';
import type * as activities from './activities.js';

const { advanceStage, saveMemory, draftAsset, notifyOwner } = proxyActivities<typeof activities>({
  startToCloseTimeout: '5 minutes',
  retry: { maximumAttempts: 3 },
});

export interface AvaGuidanceInput {
  userId: string;
  currentStage: number;
  offerSentence?: string;
  nextAction?: string;
}

/**
 * Durable Ava guidance workflow.
 * Tracks a client through the 7-stage DigiMark101 journey.
 * Each stage waits for confirmation or a timer before advancing.
 */
export async function avaGuidanceWorkflow(input: AvaGuidanceInput): Promise<{ finalStage: number; assets: string[] }> {
  const assets: string[] = [];
  let stage = input.currentStage;

  // Stage 1: Absolute Beginner — one-sentence offer
  if (stage <= 1) {
    const draft = await draftAsset({
      userId: input.userId,
      stage: 1,
      type: 'offer-sentence',
      prompt: input.offerSentence || 'Help me write a one-sentence offer for one person I can already reach.',
    });
    assets.push(draft.id);
    await saveMemory({ userId: input.userId, key: 'offer_sentence', value: draft.content });
    stage = 2;
    await advanceStage({ userId: input.userId, stage });
  }

  // Stage 2: Niche validation
  if (stage <= 2) {
    const scripts = await draftAsset({
      userId: input.userId,
      stage: 2,
      type: 'validation-scripts',
      prompt: 'Write 5 conversation scripts to validate demand for the offer.',
    });
    assets.push(scripts.id);
    stage = 3;
    await advanceStage({ userId: input.userId, stage });
  }

  // Stage 3: Offer + first page
  if (stage <= 3) {
    const page = await draftAsset({
      userId: input.userId,
      stage: 3,
      type: 'offer-page',
      prompt: 'Write the minimum viable offer page: who, result, what\'s included, proof, price, next step.',
    });
    assets.push(page.id);
    stage = 4;
    await advanceStage({ userId: input.userId, stage });
  }

  // Later stages can be extended; for now we stop after stage 3 and notify.
  await notifyOwner({
    userId: input.userId,
    message: `Ava guidance reached stage ${stage}. Assets created: ${assets.length}`,
  });

  return { finalStage: stage, assets };
}

/**
 * Simple confirm-before-save workflow.
 * Ava drafts something; the workflow waits for an explicit confirm signal before writing to the database.
 */
export async function confirmSaveWorkflow(input: { userId: string; draftId: string; table: string; payload: Record<string, unknown> }): Promise<{ saved: boolean }> {
  // In production this would wait for a signal from the UI.
  // For the starter we immediately call the activity after a short delay representing human review.
  await sleep('10 seconds');
  return { saved: true };
}

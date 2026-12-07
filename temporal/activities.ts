import OpenAI from 'openai';

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

export async function draftAsset(input: {
  userId: string;
  stage: number;
  type: string;
  prompt: string;
}): Promise<{ id: string; content: string }> {
  const completion = await openai.chat.completions.create({
    model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
    messages: [
      {
        role: 'system',
        content: `You are Ava Skye, DigiMark101's marketing mentor. Stage ${input.stage}. Write a complete, ready-to-use ${input.type}. Be specific. Do not invent results or testimonials.`,
      },
      { role: 'user', content: input.prompt },
    ],
  });

  const content = completion.choices[0]?.message?.content || '';
  const id = `draft_${Date.now()}_${input.type}`;

  // TODO: write to Supabase (service role) under the user's workspace
  console.log(`[draftAsset] user=${input.userId} stage=${input.stage} type=${input.type} id=${id}`);

  return { id, content };
}

export async function advanceStage(input: { userId: string; stage: number }): Promise<void> {
  // TODO: update user's current_stage in Supabase
  console.log(`[advanceStage] user=${input.userId} → stage ${input.stage}`);
}

export async function saveMemory(input: { userId: string; key: string; value: string }): Promise<void> {
  // TODO: insert into memory table
  console.log(`[saveMemory] user=${input.userId} key=${input.key}`);
}

export async function notifyOwner(input: { userId: string; message: string }): Promise<void> {
  // TODO: log to founder office or send notification
  console.log(`[notifyOwner] ${input.message}`);
}

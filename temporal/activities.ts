import OpenAI from 'openai';
import { createClient } from '@supabase/supabase-js';

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

function getSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.warn('Supabase service role not configured; activities will log only');
    return null;
  }
  return createClient(url, key, { auth: { persistSession: false } });
}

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
  const memoryKey = `draft_${input.type}`;

  const supabase = getSupabase();
  if (supabase) {
    await supabase.from('client_memory').upsert(
      {
        owner_id: input.userId,
        memory_key: memoryKey,
        memory_value: content,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'owner_id,memory_key' }
    );
  }

  console.log(`[draftAsset] user=${input.userId} stage=${input.stage} type=${input.type} id=${id} saved=${!!supabase}`);
  return { id, content };
}

export async function advanceStage(input: { userId: string; stage: number }): Promise<void> {
  const supabase = getSupabase();
  if (supabase) {
    await supabase.from('client_memory').upsert(
      {
        owner_id: input.userId,
        memory_key: 'current_stage',
        memory_value: String(input.stage),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'owner_id,memory_key' }
    );
  }
  console.log(`[advanceStage] user=${input.userId} → stage ${input.stage} saved=${!!supabase}`);
}

export async function saveMemory(input: { userId: string; key: string; value: string }): Promise<void> {
  const supabase = getSupabase();
  if (supabase) {
    await supabase.from('client_memory').upsert(
      {
        owner_id: input.userId,
        memory_key: input.key,
        memory_value: input.value,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'owner_id,memory_key' }
    );
  }
  console.log(`[saveMemory] user=${input.userId} key=${input.key} saved=${!!supabase}`);
}

export async function notifyOwner(input: { userId: string; message: string }): Promise<void> {
  const supabase = getSupabase();
  if (supabase) {
    // Store as a special memory entry visible to the owner (service role can read all)
    await supabase.from('client_memory').upsert(
      {
        owner_id: input.userId,
        memory_key: `notify_${Date.now()}`,
        memory_value: input.message,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'owner_id,memory_key' }
    );
  }
  console.log(`[notifyOwner] ${input.message} saved=${!!supabase}`);
}

import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const ELEVENLABS_API_KEY = Deno.env.get("ELEVENLABS_API_KEY");
const ELEVENLABS_VOICE_ID = Deno.env.get("ELEVENLABS_VOICE_ID");

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
      },
    });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "POST required" }), {
      status: 405,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (!ELEVENLABS_API_KEY || !ELEVENLABS_VOICE_ID) {
    return new Response(JSON.stringify({ error: "ElevenLabs secrets not configured" }), {
      status: 503,
      headers: { "Content-Type": "application/json" },
    });
  }

  let body: { text?: string; output_format?: string; model_id?: string };
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const text = body.text?.trim();
  if (!text) {
    return new Response(JSON.stringify({ error: "text is required" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const model_id = body.model_id ?? "eleven_flash_v2_5";
  const output_format = body.output_format ?? "ulaw_8000";

  const elevenUrl = `https://api.elevenlabs.io/v1/text-to-speech/${ELEVENLABS_VOICE_ID}/stream?output_format=${encodeURIComponent(output_format)}`;

  const elevenResp = await fetch(elevenUrl, {
    method: "POST",
    headers: {
      "xi-api-key": ELEVENLABS_API_KEY,
      "Content-Type": "application/json",
      Accept: output_format.startsWith("ulaw") ? "audio/basic" : "audio/mpeg",
    },
    body: JSON.stringify({
      text,
      model_id,
      voice_settings: {
        stability: 0.5,
        similarity_boost: 0.75,
        style: 0.0,
        use_speaker_boost: true,
        speed: 1.0,
      },
    }),
  });

  if (!elevenResp.ok) {
    const errText = await elevenResp.text();
    return new Response(JSON.stringify({ error: "ElevenLabs error", details: errText }), {
      status: elevenResp.status,
      headers: { "Content-Type": "application/json" },
    });
  }

  return new Response(elevenResp.body, {
    status: 200,
    headers: {
      "Content-Type": output_format.startsWith("ulaw") ? "audio/basic" : "audio/mpeg",
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "no-store",
    },
  });
});

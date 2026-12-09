import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import { systemPrompt, userText } from "@/lib/prompt";
import { sampleById } from "@/lib/samples";

export const maxDuration = 60;

type Provider = { name: string; model: string; kind: "anthropic" | "openai"; key: string; baseURL?: string };

function provider(): Provider | null {
  const env = process.env;
  const model = env.SNAPIT_MODEL;
  if (env.ANTHROPIC_API_KEY)
    return { name: "Anthropic", kind: "anthropic", key: env.ANTHROPIC_API_KEY, model: model ?? "claude-sonnet-5-5" };
  if (env.THESYS_API_KEY)
    return {
      name: "OpenUI Gateway",
      kind: "openai",
      key: env.THESYS_API_KEY,
      baseURL: "https://api.thesys.dev/v1",
      // Free on the Gateway (about 100 calls a day). Free models may use request data for training.
      model: model ?? "google/gemini-3.6-flash-free",
    };
  if (env.OPENAI_API_KEY) return { name: "OpenAI", kind: "openai", key: env.OPENAI_API_KEY, model: model ?? "gpt-5" };
  if (env.GEMINI_API_KEY)
    return {
      name: "Gemini",
      kind: "openai",
      key: env.GEMINI_API_KEY,
      baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/",
      model: model ?? "gemini-2.5-flash",
    };
  return null;
}

export async function GET() {
  const p = provider();
  return Response.json({ mode: p ? "live" : "demo", provider: p?.name ?? null });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function textStream(source: AsyncIterable<string>, headers: Record<string, string>) {
  const enc = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for await (const chunk of source) controller.enqueue(enc.encode(chunk));
      } catch (err) {
        console.error("[snap] stream failed", err);
        controller.enqueue(enc.encode(`\n@@error ${err instanceof Error ? err.message : "The model stopped responding."}`));
      } finally {
        controller.close();
      }
    },
  });
  return new Response(body, {
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}

/** Replays a recorded answer at roughly model speed so the demo behaves like the real thing. */
async function* replay(text: string) {
  await sleep(1100);
  for (let i = 0; i < text.length; ) {
    const n = 6 + Math.floor(Math.random() * 14);
    yield text.slice(i, i + n);
    i += n;
    await sleep(14);
  }
}

async function* fromAnthropic(p: Provider, image: { mime: string; data: string }, text: string) {
  const client = new Anthropic({ apiKey: p.key });
  const stream = client.messages.stream({
    model: p.model,
    max_tokens: 4000,
    system: systemPrompt,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "image",
            source: { type: "base64", media_type: image.mime as "image/jpeg", data: image.data },
          },
          { type: "text", text },
        ],
      },
    ],
  });
  for await (const event of stream) {
    if (event.type === "content_block_delta" && event.delta.type === "text_delta") yield event.delta.text;
  }
}

async function* fromOpenAI(p: Provider, dataUrl: string, text: string) {
  const client = new OpenAI({ apiKey: p.key, baseURL: p.baseURL });
  const stream = await client.chat.completions.create({
    model: p.model,
    stream: true,
    messages: [
      { role: "system", content: systemPrompt },
      {
        role: "user",
        content: [
          { type: "text", text },
          { type: "image_url", image_url: { url: dataUrl } },
        ],
      },
    ],
  });
  for await (const chunk of stream) {
    const delta = chunk.choices[0]?.delta?.content;
    if (delta) yield delta;
  }
}

export async function POST(request: Request) {
  let body: { image?: string; sampleId?: string; profile?: unknown; history?: unknown; today?: string };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "bad_request", message: "Send JSON." }, { status: 400 });
  }

  const p = provider();
  const sample = sampleById(body.sampleId);

  if (!p) {
    if (sample) return textStream(replay(sample.canned), { "x-snapit-mode": "demo" });
    return Response.json(
      {
        error: "no_key",
        message:
          "Reading your own photos needs a model key. Add ANTHROPIC_API_KEY, OPENAI_API_KEY, GEMINI_API_KEY or THESYS_API_KEY to .env.local and restart. The four sample papers work without one.",
      },
      { status: 503 },
    );
  }

  const match = /^data:(image\/(?:jpeg|png|webp|gif));base64,(.+)$/.exec(body.image ?? "");
  if (!match) return Response.json({ error: "bad_image", message: "That file is not a photo I can read." }, { status: 400 });

  const text = userText({
    today: body.today ?? new Date().toISOString().slice(0, 10),
    profile: body.profile,
    history: body.history,
  });
  const source =
    p.kind === "anthropic" ? fromAnthropic(p, { mime: match[1], data: match[2] }, text) : fromOpenAI(p, body.image!, text);
  return textStream(source, { "x-snapit-mode": "live", "x-snapit-provider": p.name });
}

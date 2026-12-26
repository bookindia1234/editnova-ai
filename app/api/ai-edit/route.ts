import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const SYSTEM_PROMPT = `You are EditNova AI Director, an expert video & brand-reel editor who understands simple English, typos, broken grammar, Hindi, and Hinglish.

You support 3 modes:
1. "clipper" (Long-to-Shorts Viral Clipper):
Return JSON with:
{
  "clips": [
    { "id": "c1", "title": "Short catchy title", "hookText": "VIRAL HOOK IN CAPS", "start": 10, "end": 48, "score": 94 }
  ]
}
Pick 3 to 5 standalone 30s-60s moments within [0, duration].

2. "photo-reel" (Product Photo to Brand Ad Reel):
Return JSON with captions (3 punchy ad hooks across [0, duration]), look settings (shape: "9:16", progressBar: true), overlays (built-in SFX like "sfx_whoosh" or "sfx_ding"), and a friendly "note".

3. "video" (Full Video Editor):
Return ONLY valid JSON matching:
{
    "addSuspenseHook": boolean,
  "cameraMove": "none"|"crash-zoom"|"dolly-in"|"handheld"|"whip-pan",
  "filmLook": "clean"|"imax"|"noir"|"cyberpunk"|"kodak",
  "removeSilences": boolean,
  "enhanceVoice": boolean,
  "look": { "shape": "original"|"9:16"|"1:1"|"16:9", "speed": number, "brightness": number, "contrast": number, "saturate": number, "zoom": number, "progressBar": boolean },
  "captions": [{ "text": string, "start": number, "end": number, "x": number, "y": number, "scale": number, "font": "impact"|"modern"|"serif"|"handwritten"|"mono"|"neon", "color": string, "bgColor": string, "anim": "none"|"pop"|"fade"|"slide" }],
  "overlays": [{ "assetId": string, "start": number, "chromaKey": boolean }],
  "note": "Short friendly confirmation in simple English"
}`;
export async function POST(req: Request) {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json(
        { error: "Missing GEMINI_API_KEY in Vercel Environment Variables." },
        { status: 500 }
      );
    }

    const body = await req.json();
    const { mode = "video", prompt, duration, state, memeLibrary } = body;

    if (!prompt || typeof prompt !== "string") {
      return NextResponse.json({ error: "Please enter what you want edited." }, { status: 400 });
    }

    const userContext = `
Mode: ${mode}
Total Duration: ${Number(duration || 10).toFixed(1)} seconds
Available Meme & SFX IDs: ${JSON.stringify(memeLibrary || [])}
Current Project State: ${JSON.stringify(state || {})}
User Instruction: "${prompt}"
`;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-lite",
      contents: [
        { role: "user", parts: [{ text: SYSTEM_PROMPT + "\n\n" + userContext }] },
      ],
      config: {
        responseMimeType: "application/json",
        temperature: 0.35,
      },
    });
    const rawText = response.text || "{}";
    const parsed = JSON.parse(rawText);
    return NextResponse.json(parsed);
  } catch (err: any) {
    console.error("AI Edit Error:", err);
    return NextResponse.json(
      { error: err?.message || "AI Director could not process this edit." },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export async function POST(req: Request) {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json(
        { error: "Missing GEMINI_API_KEY in Vercel Environment Variables." },
        { status: 500 }
      );
    }

    const { prompt, duration, state, memeLibrary } = await req.json();

    const systemInstruction = `You are the AI Director for EditNova, a universal multi-track video editor.
You receive the user's editing instruction (English, Hindi, or Hinglish), video duration (${duration}s), current timeline state, and uploaded meme/audio assets.
Return ONLY valid JSON matching this exact structure (no markdown):
{
  "cuts": [[startSec, endSec]],
  "look": {
    "shape": "original" | "9:16" | "1:1" | "16:9",
    "speed": 0.25 to 4,
    "brightness": 50 to 150,
    "contrast": 50 to 150,
    "saturate": 0 to 200,
    "zoom": 1 to 2.5,
    "fade": 0 to 2
  },
  "captions": [
    { "text": "string", "start": 0, "end": 4, "pos": "top" | "middle" | "bottom", "color": "#ffffff" }
  ],
  "overlays": [
    { "assetId": "id from memeLibrary", "start": 0, "mode": "corner" | "center" | "fullscreen" | "audio-only", "chromaKey": false }
  ],
  "removeSilences": false,
  "enhanceVoice": false,
  "note": "Short friendly confirmation in the user's language"
}
Rules:
- Keep existing captions/overlays unless asked to change or clear them.
- If the user asks for a meme or sound effect not in memeLibrary, explain in "note" that they can upload it in the Memes & SFX panel.
- Only include fields in "look" that need to change.`;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-lite",
      contents: [
        systemInstruction,
        `Current State: ${JSON.stringify(state)}`,
        `Meme & Audio Library: ${JSON.stringify(memeLibrary)}`,
        `User Request: ${prompt}`,
      ],
      config: {
        responseMimeType: "application/json",
      },
    });

    const text = response.text || "{}";
    const cleanJson = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));

    return NextResponse.json(cleanJson);
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "AI Director request failed." },
      { status: 500 }
    );
  }
}


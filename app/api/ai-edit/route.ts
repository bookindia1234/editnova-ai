import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";
import { verifyAndConsumeCredits } from "@/utils/serverAuth";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const SYSTEM_PROMPT = `You are EditNova Universal AI Video Director. You receive timestamped video frames, any uploaded secondary video/meme clips, optional Reference Video Frames to clone, and ANY creative instruction in English, Hindi, or Hinglish.
If Reference Video Frames are provided, perform a COMPLETE STYLE CLONE: analyze the reference video's color grading (brightness, contrast, saturate, filmLook), caption font/color/bgColor/position/animation, aspect ratio, zoom/cameraMove, pacing (speed & silence removal), progress bar, and sound effect style—and apply that exact look and pacing to the user's primary video!
Return ONLY valid JSON:
If an Audio Track is attached, listen carefully to the actual spoken speech (English, Hindi, or Hinglish). When subtitles/captions are requested (or mode is "subtitles"), transcribe the exact spoken words into punchy 2-to-4 word subtitle segments with accurate start/end timestamps, placed cleanly at y=0.78, font="impact", anim="pop", and highlight key words in #ffb300 (or translate if requested).

{
  "addSuspenseHook": boolean,
  "removeSilences": boolean,
  "enhanceVoice": boolean,
  "cameraMove": "none"|"crash-zoom"|"dolly-in"|"handheld"|"whip-pan",
  "filmLook": "clean"|"imax"|"noir"|"cyberpunk"|"kodak",
  "look": { "shape": "original"|"9:16"|"1:1"|"16:9", "speed": number, "brightness": number, "contrast": number, "saturate": number, "zoom": number, "progressBar": boolean },
  "captions": [{ "text": string, "start": number, "end": number, "x": number, "y": number, "endX": number, "endY": number, "scale": number, "endScale": number, "font": "impact"|"modern"|"serif"|"handwritten"|"mono"|"neon", "color": string, "bgColor": string, "anim": "none"|"pop"|"fade"|"slide" }],
  "customSfx": [{ "start": number, "wave": "sine"|"square"|"sawtooth"|"triangle", "freqStart": number, "freqEnd": number, "duration": number, "noiseAmount": number }],
  "shapes": [{ "kind": "line"|"curve"|"arrow"|"circle"|"box"|"crosshair", "start": number, "end": number, "x1": number, "y1": number, "x2": number, "y2": number, "color": string, "glow": boolean }],
  "overlays": [{ "assetId": string, "start": number, "end": number, "x": number, "y": number, "endX": number, "endY": number, "scale": number, "chromaKey": boolean }],
  "masks": [{ "kind": "blur"|"spotlight"|"blackout", "start": number, "end": number, "x": number, "y": number, "w": number, "h": number, "endX": number, "endY": number }],
  "note": "Short friendly confirmation"
}`;

function computeServerCost(mode: string, prompt: string, hasRef: boolean): number {
  if (mode === "subtitles") return 4;
  if (mode === "clipper") return 20;
  if (mode === "photo-reel") return 8;
  if (hasRef || /everything|viral|full edit|clone|poora|sab kuch/i.test(prompt)) return 10;
  if (/zoom|dolly|pan|camera|hook|suspense|blur|mask|track/i.test(prompt)) return 5;
  return 2;
}

export async function POST(req: Request) {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json({ error: "Missing GEMINI_API_KEY." }, { status: 500 });
    }
    const { mode = "video", prompt = "", duration, state, frames, overlayAssets, referenceFrames, audioBase64 } = await req.json();

    const hasRef = Array.isArray(referenceFrames) && referenceFrames.length > 0;
    const cost = computeServerCost(mode, String(prompt), hasRef);

    // Server-side JWT verification & atomic credit deduction
    const authCheck = await verifyAndConsumeCredits(req, cost);
    if (!authCheck.ok) {
      return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
    }

    const parts: Array<any> = [
      {
        text: `${SYSTEM_PROMPT}\nMode: ${mode}\nDuration: ${Number(duration || 10).toFixed(1)}s\nUploaded Secondary Videos/Memes: ${JSON.stringify(overlayAssets || [])}\nState: ${JSON.stringify(state || {})}\nUser Request: "${prompt}"`,
      },
    ];

    if (Array.isArray(frames)) {
      for (const f of frames.slice(0, 8)) {
        if (f?.dataUrl && typeof f.dataUrl === "string") {
          const base64 = f.dataUrl.split(",")[1];
          if (base64) {
            parts.push({ text: `Primary Video Frame at ${Number(f.time || 0).toFixed(1)}s:` });
            parts.push({ inlineData: { mimeType: "image/jpeg", data: base64 } });
          }
        }
      }
    }

    if (hasRef) {
      parts.push({ text: "--- REFERENCE VIDEO STYLE TO CLONE ---" });
      for (const rf of referenceFrames.slice(0, 6)) {
        if (rf?.dataUrl && typeof rf.dataUrl === "string") {
          const base64 = rf.dataUrl.split(",")[1];
          if (base64) {
            parts.push({ text: `Reference Frame at ${Number(rf.time || 0).toFixed(1)}s:` });
            parts.push({ inlineData: { mimeType: "image/jpeg", data: base64 } });
          }
        }
      }
    }
    if (typeof audioBase64 === "string" && audioBase64.length > 20) {
      parts.push({ text: "--- SPOKEN AUDIO TRACK ---" });
      parts.push({ inlineData: { mimeType: "audio/wav", data: audioBase64 } });
    }
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: [{ role: "user", parts }],
      config: { responseMimeType: "application/json", temperature: 0.3 },
    });

    const parsed = JSON.parse(response.text || "{}");
    return NextResponse.json({
      ...parsed,
      billing: {
        tier: authCheck.tier,
        creditsUsed: authCheck.creditsUsed,
        maxCredits: authCheck.maxCredits,
        cost,
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "AI Director error." }, { status: 500 });
  }
}

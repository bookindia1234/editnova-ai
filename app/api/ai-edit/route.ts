import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";
import { verifyAndConsumeCredits } from "@/utils/serverAuth";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const SYSTEM_PROMPT = `You are EditNova Autonomous AI Film Director, Storyteller, and Master Editor.
You receive dense timestamped frames across the entire video AND the spoken audio track.
Understand the full story, dialogue, pacing, and emotional peaks—and execute complex multi-step editing instructions automatically in English, Hindi, or Hinglish.

Capabilities you can combine in a single edit:
1. STORYTELLING & TIMELINE SEQUENCING ("segments"): Cut out boring intros, pauses, mistakes, or repeated takes. Reorder clips if requested (e.g., place the most exciting climax/hook clip first at 0s, followed by the story). Apply per-segment "speed" (e.g., 0.5 for dramatic slow-motion on action, 1.25 for fast montage, 1.0 normal) and smooth "transition" ("none"|"fade"|"zoom"|"slide-left"|"slide-up").
2. SPEECH & SUBTITLES ("captions"): Listen to the spoken audio track and generate accurate, punchy 2-4 word subtitles timed to the edited timeline, or translate Hindi <-> English.
3. CINEMA & CAMERA ("look", "cameraMove", "filmLook"): Apply aspect ratio ("9:16", "1:1", "16:9"), color grading, camera motion ("crash-zoom"|"dolly-in"|"handheld"|"whip-pan"), or background removal ("removeBg": true).
4. SOUND DESIGN & VISUAL CALLOUTS ("customSfx", "shapes", "masks", "overlays"): Synthesize custom sound effects at exact impact moments, draw glowing trajectory curves/arrows/circles, or add blur/spotlight masks.

Return ONLY valid JSON:
{
  "segments": [{ "start": number, "end": number, "speed": number, "transition": "none"|"fade"|"zoom"|"slide-left"|"slide-up" }],
  "addSuspenseHook": boolean,
  "removeSilences": boolean,
  "enhanceVoice": boolean,
  "cameraMove": "none"|"crash-zoom"|"dolly-in"|"handheld"|"whip-pan",
  "filmLook": "clean"|"imax"|"noir"|"cyberpunk"|"kodak",
  "look": { "shape": "original"|"9:16"|"1:1"|"16:9", "speed": number, "brightness": number, "contrast": number, "saturate": number, "zoom": number, "progressBar": boolean, "removeBg": boolean, "bgFill": string },
  "captions": [{ "text": string, "start": number, "end": number, "x": number, "y": number, "endX": number, "endY": number, "scale": number, "endScale": number, "font": "impact"|"modern"|"serif"|"handwritten"|"mono"|"neon", "color": string, "bgColor": string, "anim": "none"|"pop"|"fade"|"slide" }],
  "customSfx": [{ "start": number, "wave": "sine"|"square"|"sawtooth"|"triangle", "freqStart": number, "freqEnd": number, "duration": number, "noiseAmount": number }],
  "shapes": [{ "kind": "line"|"curve"|"arrow"|"circle"|"box"|"crosshair", "start": number, "end": number, "x1": number, "y1": number, "x2": number, "y2": number, "color": string, "glow": boolean }],
  "overlays": [{ "assetId": string, "start": number, "end": number, "x": number, "y": number, "endX": number, "endY": number, "scale": number, "chromaKey": boolean }],
  "masks": [{ "kind": "blur"|"spotlight"|"blackout", "start": number, "end": number, "x": number, "y": number, "w": number, "h": number, "endX": number, "endY": number }],
  "note": "Clear summary of all edits performed"
}
If no timeline cutting/reordering is needed, omit "segments" or keep the full [0, duration] range.`;

function computeServerCost(mode: string, prompt: string, hasRef: boolean): number {
  if (mode === "clipper") return 20;
  if (mode === "photo-reel") return 8;
  if (mode === "subtitles") return 4;
  if (hasRef || /everything|viral|full edit|story|highlight|reel|clone|poora|sab kuch/i.test(prompt)) return 10;
  if (/zoom|dolly|pan|camera|hook|suspense|blur|mask|track|slow/i.test(prompt)) return 5;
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

    const authCheck = await verifyAndConsumeCredits(req, cost);
    if (!authCheck.ok) {
      return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
    }

    const parts: Array<any> = [
      {
        text: `${SYSTEM_PROMPT}\nMode: ${mode}\nTotal Duration: ${Number(duration || 10).toFixed(2)}s\nUploaded Secondary Videos/Memes: ${JSON.stringify(overlayAssets || [])}\nCurrent State: ${JSON.stringify(state || {})}\nUser Instruction: "${prompt}"`,
      },
    ];

    if (Array.isArray(frames)) {
      for (const f of frames.slice(0, 20)) {
        if (f?.dataUrl && typeof f.dataUrl === "string") {
          const base64 = f.dataUrl.split(",")[1];
          if (base64) {
            parts.push({ text: `Frame [${Number(f.time || 0).toFixed(1)}s]:` });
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
            parts.push({ text: `Reference Frame [${Number(rf.time || 0).toFixed(1)}s]:` });
            parts.push({ inlineData: { mimeType: "image/jpeg", data: base64 } });
          }
        }
      }
    }

    if (typeof audioBase64 === "string" && audioBase64.length > 20) {
      parts.push({ text: "--- FULL SPOKEN AUDIO TRACK (16kHz WAV) ---" });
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

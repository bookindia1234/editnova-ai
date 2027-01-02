"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { getUserUsage, recordVideoExport, applyServerBilling } from "@/utils/projectStore";
import { getAuthHeaders } from "@/utils/supabase";
import { extractCompressedWavBase64 } from "@/utils/audioExtractor";
import { detectBeatTimestamps } from "@/utils/beatDetector";
import { detectSceneCuts } from "@/utils/sceneDetector";

type Clip = { id: number; u: string; file?: File; name: string; a: number; b: number; d: number; sp: number };
type AudioClip = { id: number; tr: number; u: string; name: string; s: number; a: number; b: number; len: number };
type TextClip = {
  id: number;
  tr: number;
  t: string;
  s: number;
  a: number;
  b: number;
  x: number;
  y: number;
  size: number;
  f: keyof typeof FONTS;
  st: keyof typeof STYLES;
  col: string;
};

type ChatMessage = {
  id: string;
  role: "user" | "nova";
  text: string;
  attachment?: {
    title: string;
    durationSec: number;
    thumb?: string;
    isEditedResult?: boolean;
  };
  appliedBadges?: Array<string>;
  showManualCta?: boolean;
};

const FONTS = {
  Sans: "'Inter', sans-serif",
  Serif: "'Playfair Display', serif",
  Bold: "'Bebas Neue', sans-serif",
  Script: "'Pacifico', cursive",
  Mono: "'Space Mono', monospace",
  Marker: "'Permanent Marker', cursive",
};

const STYLES: Record<string, React.CSSProperties> = {
  Shadow: { textShadow: "0 2px 8px #000" },
  Plain: {},
  Outline: { WebkitTextStroke: "3px #000", paintOrder: "stroke fill" },
  Box: { background: "rgba(0,0,0,0.75)", padding: "2px 8px", borderRadius: 6 },
  Label: { background: "#fff", color: "#111", padding: "2px 8px", borderRadius: 6 },
  Neon: { textShadow: "0 0 8px #8b7cff, 0 0 22px #8b7cff" },
};

const FILTERS: Array<[string, string]> = [
  ["None", ""],
  ["Mono", "grayscale(1)"],
  ["Noir", "grayscale(1) contrast(1.4)"],
  ["Warm", "sepia(.35) saturate(1.3)"],
  ["Cool", "hue-rotate(15deg) saturate(.9)"],
  ["Vivid", "saturate(1.7)"],
  ["Punch", "contrast(1.3) saturate(1.3)"],
  ["Fade", "contrast(.8) brightness(1.1) saturate(.8)"],
  ["Vintage", "sepia(.5) contrast(.9) brightness(1.05)"],
  ["Cinema", "contrast(1.2) saturate(.8) brightness(.9)"],
];
export default function EditNovaStudioPage() {
  const vidRef = useRef<HTMLVideoElement | null>(null);
  const tlRef = useRef<HTMLDivElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const audioElsRef = useRef<Record<number, HTMLAudioElement>>({});
  const thumbsCacheRef = useRef<Record<string, Array<string>>>({});
  const nextIdRef = useRef(1);
  const rafRef = useRef<number>(0);

  const [usage, setUsage] = useState(getUserUsage());
  const [mode, setMode] = useState<"chat" | "manual">("chat");
  const [playerOpen, setPlayerOpen] = useState(false);

  // Shared Editable Project State (connected to both Nova Chat & Manual Timeline)
  const [clips, setClips] = useState<Array<Clip>>([]);
  const [music, setMusic] = useState<Array<AudioClip>>([]);
  const [texts, setTexts] = useState<Array<TextClip>>([]);
  const [bright, setBright] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [filter, setFilter] = useState("");
  const [ratio, setRatio] = useState("auto");
  const [muted, setMuted] = useState(false);

  // Chat State
  const [messages, setMessages] = useState<Array<ChatMessage>>([
    {
      id: "welcome",
      role: "nova",
      text: "Hi, I'm Nova. Upload a video clip using + below and tell me how you want it edited—captions, cuts, slow-mo, music sync, or cinema color grading.",
    },
  ]);
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiBusy, setAiBusy] = useState(false);

  // Manual Timeline & Player Controls
  const [tab, setTab] = useState<"Edit" | "Music" | "Text" | "Adjust" | "Filter" | "Frame">("Edit");
  const [textSubTab, setTextSubTab] = useState<"Font" | "Style" | "Colour" | "Size">("Font");
  const [T, setT] = useState(0);
  const [zoom, setZoom] = useState(40);
  const [selectedClipIdx, setSelectedClipIdx] = useState(0);
  const [selectedItemId, setSelectedItemId] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exportUrl, setExportUrl] = useState<string | null>(null);

  const [past, setPast] = useState<Array<string>>([]);
  const [future, setFuture] = useState<Array<string>>([]);

  useEffect(() => {
    setUsage(getUserUsage());
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, aiBusy]);

  const clipLen = (c: { a: number; b: number; sp?: number }) => (c.b - c.a) / (c.sp || 1);
  const totalDur = clips.reduce((sum, c) => sum + clipLen(c), 0);
  const startOf = (idx: number) => clips.slice(0, idx).reduce((sum, c) => sum + clipLen(c), 0);

  const clipIndexAt = (t: number) => {
    let i = 0;
    while (i < clips.length - 1 && t >= startOf(i + 1)) i++;
    return i;
  };
  const snapState = () => JSON.stringify({ clips, music, texts, bright, contrast, filter, ratio });

  const commitChange = (fn: () => void) => {
    stopPlayback();
    setPast((p) => [...p.slice(-25), snapState()]);
    setFuture([]);
    fn();
  };

  const undo = () => {
    if (!past.length) return;
    stopPlayback();
    setFuture((f) => [snapState(), ...f]);
    const prev = JSON.parse(past[past.length - 1]);
    setPast((p) => p.slice(0, -1));
    setClips(prev.clips);
    setMusic(prev.music);
    setTexts(prev.texts);
    setBright(prev.bright);
    setContrast(prev.contrast);
    setFilter(prev.filter);
    setRatio(prev.ratio);
  };

  const redo = () => {
    if (!future.length) return;
    stopPlayback();
    setPast((p) => [...p, snapState()]);
    const next = JSON.parse(future[0]);
    setFuture((f) => f.slice(1));
    setClips(next.clips);
    setMusic(next.music);
    setTexts(next.texts);
    setBright(next.bright);
    setContrast(next.contrast);
    setFilter(next.filter);
    setRatio(next.ratio);
  };

  const seekVideoTo = (timeVal: number) => {
    const v = vidRef.current;
    if (!v || !clips.length) return;
    const i = clipIndexAt(timeVal);
    const c = clips[i];
    if (!c) return;
    const targetSrcTime = c.a + Math.min(clipLen(c), Math.max(0, timeVal - startOf(i))) * c.sp;
    if (v.dataset.u !== c.u) {
      v.dataset.u = c.u;
      v.src = c.u;
      v.onloadedmetadata = () => {
        v.currentTime = targetSrcTime;
      };
    } else if (Math.abs(v.currentTime - targetSrcTime) > 0.04) {
      v.currentTime = targetSrcTime;
    }
    v.playbackRate = c.sp;
  };

  useEffect(() => {
    if (!isPlaying && (mode === "manual" || playerOpen)) {
      seekVideoTo(T);
      if (tlRef.current && Math.abs(tlRef.current.scrollLeft - T * zoom) > 3) {
        tlRef.current.scrollLeft = T * zoom;
      }
    }
  }, [T, clips, zoom, mode, playerOpen]);

  const stopPlayback = () => {
    cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;
    vidRef.current?.pause();
    Object.values(audioElsRef.current).forEach((a) => a.pause());
    setIsPlaying(false);
  };

  const togglePlay = async () => {
    if (isPlaying) return stopPlayback();
    if (!clips.length) return setStatusMsg("Upload a video first");
    let curT = T >= totalDur - 0.1 ? 0 : T;
    setT(curT);
    seekVideoTo(curT);
    const v = vidRef.current;
    if (!v) return;
    try {
      await v.play();
      setIsPlaying(true);
    } catch {
      setStatusMsg("Tap Play again");
      return;
    }

    let idx = clipIndexAt(curT);
    const loop = () => {
      const c = clips[idx];
      if (!c) return stopPlayback();
      if (!v.seeking) {
        v.playbackRate = c.sp;
        curT = startOf(idx) + Math.max(0, v.currentTime - c.a) / c.sp;
        if (v.currentTime >= c.b - 0.05 || v.ended) {
          idx++;
          if (idx >= clips.length) {
            setT(totalDur);
            stopPlayback();
            return;
          }
          curT = startOf(idx);
          const nextClip = clips[idx];
          if (v.dataset.u !== nextClip.u) {
            v.dataset.u = nextClip.u;
            v.src = nextClip.u;
          }
          v.currentTime = nextClip.a;
          v.play().catch(() => stopPlayback());
        }
      }
      music.forEach((m) => {
        const a = audioElsRef.current[m.id] || (audioElsRef.current[m.id] = new Audio(m.u));
        if (curT >= m.s && curT < m.s + clipLen(m)) {
          const targetA = m.a + (curT - m.s);
          if (a.paused || Math.abs(a.currentTime - targetA) > 0.35) {
            a.currentTime = targetA;
            a.play().catch(() => {});
          }
        } else {
          a.pause();
        }
      });
      setT(curT);
      if (tlRef.current) tlRef.current.scrollLeft = curT * zoom;
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
  };
  const extractThumbs = (url: string): Promise<{ d: number; list: Array<string> }> =>
    new Promise((resolve) => {
      const v = document.createElement("video");
      const cv = document.createElement("canvas");
      const out: Array<string> = [];
      v.muted = true;
      v.preload = "auto";
      v.src = url;
      v.onerror = () => resolve({ d: 0, list: [] });
      v.onloadedmetadata = () => {
        const d = v.duration;
        const n = Math.min(20, Math.max(4, Math.ceil(d)));
        cv.width = 160;
        cv.height = 224;
        v.onseeked = () => {
          cv.getContext("2d")?.drawImage(v, 0, 0, 160, 224);
          out.push(cv.toDataURL("image/jpeg", 0.72));
          if (out.length < n) {
            v.currentTime = ((out.length + 0.5) * d) / n;
          } else {
            resolve({ d, list: out });
          }
        };
        v.currentTime = (0.5 * d) / n;
      };
    });

  const handleVideoFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    for (const f of files) {
      setStatusMsg("Processing attachment…");
      const u = URL.createObjectURL(f);
      const { d, list } = await extractThumbs(u);
      if (!d) {
        setStatusMsg("Could not read video");
        continue;
      }
      thumbsCacheRef.current[u] = list;
      commitChange(() => {
        const newClip: Clip = { id: nextIdRef.current++, u, file: f, name: f.name, a: 0, b: d, d, sp: 1 };
        setClips((prev) => [...prev, newClip]);
        setSelectedClipIdx(clips.length);
        setT(0);
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `u_${Date.now()}_${Math.random()}`,
          role: "user",
          text: clips.length ? `Added clip: ${f.name}` : "Uploaded video for editing",
          attachment: {
            title: f.name,
            durationSec: d,
            thumb: list[0],
          },
        },
        {
          id: `n_${Date.now()}_${Math.random()}`,
          role: "nova",
          text: `Got "${f.name}" (${d.toFixed(1)}s). Tell me what to do—for example: "Add bold Hindi/English subtitles, cut pauses, and give it a warm cinema look"—or open Edit Manually anytime.`,
          showManualCta: true,
        },
      ]);
      setStatusMsg("");
    }
  };

  const handleAudioFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f || !clips.length) return setStatusMsg("Upload a video first");
    const u = URL.createObjectURL(f);
    const a = new Audio(u);
    a.onloadedmetadata = () => {
      const startPos = T > totalDur - 0.5 ? 0 : T;
      const newId = nextIdRef.current++;
      commitChange(() => {
        setMusic((prev) => [
          ...prev,
          { id: newId, tr: newId, u, name: f.name, s: startPos, a: 0, b: Math.min(a.duration, totalDur - startPos), len: a.duration },
        ]);
        setSelectedItemId(newId);
      });
      setMessages((prev) => [
        ...prev,
        { id: `au_${Date.now()}`, role: "nova", text: `Added background audio "${f.name}" to your timeline.`, showManualCta: true },
      ]);
    };
  };

  const addTextOverlay = (presetText = "Your text") => {
    if (!clips.length) return setStatusMsg("Add a video first");
    const startPos = T > totalDur - 0.5 ? 0 : T;
    const newId = nextIdRef.current++;
    commitChange(() => {
      setTexts((prev) => [
        ...prev,
        { id: newId, tr: newId, t: presetText, s: startPos, a: 0, b: Math.min(3.5, Math.max(1, totalDur - startPos)), x: 50, y: 50, size: 28, f: "Sans", st: "Shadow", col: "#ffffff" },
      ]);
      setSelectedItemId(newId);
      setTab("Text");
    });
  };

  const splitAtPlayhead = () => {
    const selMusic = music.find((m) => m.id === selectedItemId);
    if (selMusic) {
      const cut = selMusic.a + (T - selMusic.s);
      if (cut < selMusic.a + 0.2 || cut > selMusic.b - 0.2) return setStatusMsg("Move white line inside audio");
      const newId = nextIdRef.current++;
      return commitChange(() => {
        setMusic((prev) => prev.flatMap((m) => (m.id === selMusic.id ? [{ ...m, b: cut }, { ...m, id: newId, s: T, a: cut }] : [m])));
        setSelectedItemId(newId);
      });
    }
    const selTxt = texts.find((x) => x.id === selectedItemId);
    if (selTxt) {
      const cut = selTxt.a + (T - selTxt.s);
      if (cut < selTxt.a + 0.2 || cut > selTxt.b - 0.2) return setStatusMsg("Move white line inside text");
      const newId = nextIdRef.current++;
      return commitChange(() => {
        setTexts((prev) => prev.flatMap((x) => (x.id === selTxt.id ? [{ ...x, b: cut }, { ...x, id: newId, s: T, a: cut }] : [x])));
        setSelectedItemId(newId);
      });
    }
    if (!clips.length) return setStatusMsg("Add a video first");
    const i = clipIndexAt(T);
    const c = clips[i];
    const cut = c.a + (T - startOf(i)) * c.sp;
    if (cut < c.a + 0.2 || cut > c.b - 0.2) return setStatusMsg("Move white line inside clip");
    commitChange(() => {
      const nextClips = [...clips];
      nextClips.splice(i, 1, { ...c, b: cut }, { ...c, id: nextIdRef.current++, a: cut });
      setClips(nextClips);
      setSelectedClipIdx(i + 1);
    });
  };

  const deleteSelected = () => {
    if (music.some((m) => m.id === selectedItemId)) {
      return commitChange(() => {
        setMusic((prev) => prev.filter((m) => m.id !== selectedItemId));
        setSelectedItemId(0);
      });
    }
    if (texts.some((x) => x.id === selectedItemId)) {
      return commitChange(() => {
        setTexts((prev) => prev.filter((x) => x.id !== selectedItemId));
        setSelectedItemId(0);
      });
    }
    if (clips[selectedClipIdx]) {
      commitChange(() => {
        const nextClips = clips.filter((_, idx) => idx !== selectedClipIdx);
        setClips(nextClips);
        setSelectedClipIdx(0);
        if (!nextClips.length) {
          setMusic([]);
          setTexts([]);
        }
      });
    }
  };
  const sendChatInstruction = async (customPrompt?: string) => {
    const q = (customPrompt || aiPrompt).trim();
    if (!q) return;
    if (!customPrompt) setAiPrompt("");

    setMessages((prev) => [...prev, { id: `u_${Date.now()}`, role: "user", text: q }]);

    if (!clips.length) {
      setMessages((prev) => [
        ...prev,
        { id: `n_${Date.now()}`, role: "nova", text: "Please tap the + button below to attach a video clip first, then I'll edit it right away." },
      ]);
      return;
    }

    setAiBusy(true);
    try {
      const primaryClip = clips[0];
      const frames = (thumbsCacheRef.current[primaryClip.u] || []).slice(0, 14).map((dataUrl, i, arr) => ({
        time: ((i + 0.5) * totalDur) / Math.max(1, arr.length),
        dataUrl,
      }));
      const audioBase64 = primaryClip.file ? await extractCompressedWavBase64(primaryClip.file, 90) : null;

      const res = await fetch("/api/ai-edit", {
        method: "POST",
        headers: await getAuthHeaders(),
        body: JSON.stringify({ mode: "video", prompt: q, duration: totalDur, frames, audioBase64 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "AI error");
      applyServerBilling(data.billing);
      setUsage(getUserUsage());

      const badges: Array<string> = [];
      let updatedDur = totalDur;

      commitChange(() => {
        if (Array.isArray(data.segments) && data.segments.length > 0) {
          const base = clips[0];
          const aiClips = data.segments
            .map((s: any) => ({
              id: nextIdRef.current++,
              u: base.u,
              file: base.file,
              name: base.name,
              a: Math.max(0, Math.min(base.d - 0.1, Number(s.start || 0))),
              b: Math.max(0.2, Math.min(base.d, Number(s.end || base.d))),
              d: base.d,
              sp: Number(s.speed || 1),
            }))
            .filter((c: Clip) => c.b - c.a > 0.15);
          if (aiClips.length) {
            setClips(aiClips);
            updatedDur = aiClips.reduce((sum: number, c: Clip) => sum + (c.b - c.a) / c.sp, 0);
            badges.push(`${aiClips.length} Smart Cuts`);
          }
        }
        if (data.look?.brightness && data.look.brightness !== 100) {
          setBright(data.look.brightness);
          badges.push(`Brightness ${data.look.brightness}%`);
        }
        if (data.look?.contrast && data.look.contrast !== 100) {
          setContrast(data.look.contrast);
          badges.push(`Contrast ${data.look.contrast}%`);
        }
        if (data.filmLook && data.filmLook !== "clean") {
          const map: Record<string, string> = {
            noir: "grayscale(1) contrast(1.4)",
            imax: "contrast(1.2) saturate(.85) brightness(.95)",
            kodak: "sepia(.35) saturate(1.3)",
            cyberpunk: "hue-rotate(15deg) saturate(1.6)",
          };
          if (map[data.filmLook]) {
            setFilter(map[data.filmLook]);
            badges.push(`${data.filmLook.toUpperCase()} Grade`);
          }
        }
        if (data.look?.shape && data.look.shape !== "original") {
          setRatio(data.look.shape.replace(":", "/"));
          badges.push(`${data.look.shape} Frame`);
        }
        if (Array.isArray(data.captions) && data.captions.length) {
          const aiTexts: Array<TextClip> = data.captions.map((c: any) => {
            const nid = nextIdRef.current++;
            const st = Number(c.start || 0);
            const en = Math.max(st + 0.8, Number(c.end || st + 2.5));
            return {
              id: nid,
              tr: nid,
              t: String(c.text || ""),
              s: st,
              a: 0,
              b: en - st,
              x: Math.round((c.x ?? 0.5) * 100),
              y: Math.round((c.y ?? 0.82) * 100),
              size: 28,
              f: "Bold",
              st: "Outline",
              col: c.color || "#ffffff",
            };
          });
          setTexts((prev) => [...prev, ...aiTexts]);
          badges.push(`+${aiTexts.length} Captions`);
        }
      });

      setT(0);
      setMessages((prev) => [
        ...prev,
        {
          id: `n_${Date.now()}`,
          role: "nova",
          text: data.note || "Done! I updated your video timeline with those edits. Tap the preview card to watch full-screen or open Edit Manually to fine-tune every cut.",
          attachment: {
            title: `Edited — ${primaryClip.name}`,
            durationSec: updatedDur,
            thumb: thumbsCacheRef.current[primaryClip.u]?.[0],
            isEditedResult: true,
          },
          appliedBadges: badges.length ? badges : ["AI Edit Applied"],
          showManualCta: true,
        },
      ]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        { id: `err_${Date.now()}`, role: "nova", text: err.message || "Could not complete that AI edit." },
      ]);
    } finally {
      setAiBusy(false);
    }
  };

  const runAutoScenes = async () => {
    const c = clips[selectedClipIdx];
    if (!c?.file) return setStatusMsg("Select a video clip first");
    setStatusMsg("Detecting scenes…");
    const cuts = await detectSceneCuts(c.file, c.d);
    if (!cuts.length) return setStatusMsg("No scene cuts found");
    commitChange(() => {
      const pts = [c.a, ...cuts.filter((x) => x > c.a + 0.3 && x < c.b - 0.3), c.b];
      const splitClips = pts.slice(0, -1).map((st, idx) => ({
        ...c,
        id: nextIdRef.current++,
        a: st,
        b: pts[idx + 1],
      }));
      const next = [...clips];
      next.splice(selectedClipIdx, 1, ...splitClips);
      setClips(next);
    });
    setStatusMsg(`Split into ${cuts.length + 1} scenes`);
  };

  const runBeatSync = async () => {
    const src: File | string | undefined = music[0]?.u || clips[0]?.file;
    if (!src || !clips.length) return setStatusMsg("Add video or music first");
    setStatusMsg("Syncing to beats…");
    const beats = await detectBeatTimestamps(src, totalDur);
    const major = beats.filter((b, i) => b > 0.6 && b < totalDur - 0.6 && (i === 0 || b - beats[i - 1] >= 1.1));
    if (!major.length) return setStatusMsg("No strong beats found");
    commitChange(() => {
      setClips((prev) => prev.map((c, idx) => ({ ...c, sp: idx % 2 === 1 ? 1.25 : 1 })));
    });
    setStatusMsg(`Beat synced (${major.length} beats)`);
  };

  const handleExport = async () => {
    const v = vidRef.current;
    if (!v || !clips.length || exporting) return setStatusMsg("Add a video first");
    if (!usage.canExport) {
      window.location.href = "/pricing";
      return;
    }
    stopPlayback();
    setExporting(true);
    setExportUrl(null);
    setStatusMsg("Exporting video…");

    const canvas = document.createElement("canvas");
    canvas.width = ratio === "16/9" ? 1280 : 720;
    canvas.height = ratio === "1/1" ? 720 : ratio === "16/9" ? 720 : 1280;
    const ctx = canvas.getContext("2d");

    const mime = ["video/mp4", "video/webm"].find((t) => MediaRecorder.isTypeSupported(t)) || "";
    const stream = canvas.captureStream(30);
    const chunks: Array<BlobPart> = [];
    const rec = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: 7_500_000 });
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      const url = URL.createObjectURL(new Blob(chunks, { type: rec.mimeType }));
      setExportUrl(url);
      setExporting(false);
      recordVideoExport();
      setUsage(getUserUsage());
      setStatusMsg("Export ready!");
      setMessages((prev) => [
        ...prev,
        { id: `exp_${Date.now()}`, role: "nova", text: "Your rendered video is ready to download below." },
      ]);
    };

    rec.start();
    let idx = 0;
    v.src = clips[0].u;
    v.currentTime = clips[0].a;
    await v.play();

    const drawExport = () => {
      if (!rec || rec.state === "inactive") return;
      const c = clips[idx];
      if (!c) {
        rec.stop();
        return;
      }
      const curTime = startOf(idx) + Math.max(0, v.currentTime - c.a) / c.sp;
      if (ctx && v.videoWidth) {
        ctx.fillStyle = "#000000";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.filter = `brightness(${bright}%) contrast(${contrast}%) ${filter}`;
        const scale = Math.min(canvas.width / v.videoWidth, canvas.height / v.videoHeight);
        const dw = v.videoWidth * scale;
        const dh = v.videoHeight * scale;
        ctx.drawImage(v, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh);
        ctx.filter = "none";

        texts.forEach((tx) => {
          if (curTime >= tx.s && curTime <= tx.s + clipLen(tx)) {
            ctx.font = `700 ${Math.round(tx.size * 1.6)}px ${FONTS[tx.f]}`;
            ctx.fillStyle = tx.col;
            ctx.textAlign = "center";
            ctx.fillText(tx.t, (tx.x / 100) * canvas.width, (tx.y / 100) * canvas.height);
          }
        });
      }
      if (v.currentTime >= c.b - 0.05 || v.ended) {
        idx++;
        if (idx >= clips.length) {
          v.pause();
          rec.stop();
          return;
        }
        v.src = clips[idx].u;
        v.currentTime = clips[idx].a;
        v.play().catch(() => rec.stop());
      }
      requestAnimationFrame(drawExport);
    };
    requestAnimationFrame(drawExport);
  };
  const activeText = texts.find((x) => x.id === selectedItemId);

  return (
    <div style={{ background: "#000000", color: "#ffffff", minHeight: "100dvh", display: "flex", flexDirection: "column", fontFamily: "'Inter', system-ui, sans-serif" }}>
      {/* Minimal Top Bar */}
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 14px", borderBottom: "1px solid rgba(255,255,255,0.08)", background: "#000000", position: "sticky", top: 0, zIndex: 20 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Link href="/dashboard" style={{ color: "#a1a1aa", textDecoration: "none", fontSize: 13, padding: "4px 8px", borderRadius: 8, background: "#111116", border: "1px solid rgba(255,255,255,0.08)" }}>
            ←
          </Link>
          <span style={{ fontWeight: 700, fontSize: 15, letterSpacing: "-0.02em" }}>Nova</span>
          <span style={{ fontSize: 11, color: "#8b7cff", background: "rgba(139,124,255,0.14)", padding: "2px 8px", borderRadius: 999, fontWeight: 600 }}>
            AI Editor
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          {clips.length > 0 && (
            <button
              onClick={() => {
                stopPlayback();
                setMode(mode === "chat" ? "manual" : "chat");
              }}
              style={{
                background: mode === "manual" ? "#8b7cff" : "#111116",
                color: mode === "manual" ? "#000000" : "#ffffff",
                border: "1px solid rgba(139,124,255,0.45)",
                borderRadius: 999,
                padding: "5px 12px",
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              {mode === "manual" ? "← Back to Chat" : "Edit Manually"}
            </button>
          )}
          <button
            onClick={handleExport}
            disabled={exporting || !clips.length}
            style={{
              background: clips.length ? "#8b7cff" : "#18181f",
              color: clips.length ? "#000000" : "#666",
              border: 0,
              borderRadius: 999,
              padding: "5px 14px",
              fontSize: 12,
              fontWeight: 700,
              cursor: clips.length ? "pointer" : "not-allowed",
            }}
          >
            {exporting ? "Exporting…" : "Export"}
          </button>
        </div>
      </header>

      {/* Hidden Shared Video Element when both Player & Timeline are closed */}
      {mode === "chat" && !playerOpen && (
        <video ref={vidRef} muted={muted} playsInline style={{ display: "none" }} />
      )}

      {/* VIEW 1: FULL-SCREEN CONVERSATIONAL CHAT INTERFACE */}
      {mode === "chat" && (
        <>
          <div style={{ flex: 1, overflowY: "auto", padding: "16px 14px 24px", maxWidth: 680, width: "100%", margin: "0 auto", display: "flex", flexDirection: "column", gap: 16 }}>
            {messages.map((m) => (
              <div
                key={m.id}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: m.role === "user" ? "flex-end" : "flex-start",
                  gap: 8,
                }}
              >
                {/* ChatGPT-Style Video Attachment Card */}
                {m.attachment && (
                  <div
                    onClick={() => {
                      setT(0);
                      setPlayerOpen(true);
                    }}
                    style={{
                      width: "100%",
                      maxWidth: 300,
                      background: "#111116",
                      border: m.attachment.isEditedResult ? "1px solid #8b7cff" : "1px solid rgba(255,255,255,0.12)",
                      borderRadius: 16,
                      overflow: "hidden",
                      cursor: "pointer",
                    }}
                  >
                    <div style={{ position: "relative", height: 156, background: "#09090d", display: "grid", placeItems: "center" }}>
                      {m.attachment.thumb ? (
                        <img
                          src={m.attachment.thumb}
                          alt={m.attachment.title}
                          style={{ width: "100%", height: "100%", objectFit: "contain" }}
                        />
                      ) : (
                        <span style={{ color: "#8b7cff", fontSize: 13 }}>Video Clip</span>
                      )}
                      <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.28)", display: "grid", placeItems: "center" }}>
                        <div style={{ width: 42, height: 42, borderRadius: "50%", background: "rgba(139,124,255,0.92)", color: "#000", display: "grid", placeItems: "center", fontWeight: 700, fontSize: 15 }}>
                          ▶
                        </div>
                      </div>
                      <span style={{ position: "absolute", right: 8, bottom: 8, background: "rgba(0,0,0,0.8)", color: "#fff", fontSize: 11, padding: "2px 7px", borderRadius: 6, fontVariantNumeric: "tabular-nums" }}>
                        {m.attachment.durationSec.toFixed(1)}s
                      </span>
                    </div>
                    <div style={{ padding: "8px 12px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ fontSize: 12, fontWeight: 600, color: "#f4f4f5", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {m.attachment.title}
                      </span>
                      <span style={{ fontSize: 11, color: "#8b7cff", fontWeight: 600, flex: "none", marginLeft: 8 }}>
                        Full Screen
                      </span>
                    </div>
                  </div>
                )}

                {/* Message Bubble */}
                <div
                  style={{
                    maxWidth: "86%",
                    padding: "11px 15px",
                    borderRadius: m.role === "user" ? "18px 18px 4px 18px" : "18px 18px 18px 4px",
                    background: m.role === "user" ? "#1e1b2e" : "#111116",
                    border: m.role === "user" ? "1px solid rgba(139,124,255,0.35)" : "1px solid rgba(255,255,255,0.08)",
                    color: "#ffffff",
                    fontSize: 14,
                    lineHeight: 1.5,
                  }}
                >
                  <div>{m.text}</div>

                  {m.appliedBadges && m.appliedBadges.length > 0 && (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
                      {m.appliedBadges.map((b) => (
                        <span key={b} style={{ fontSize: 11, background: "rgba(139,124,255,0.16)", color: "#c4b5fd", padding: "3px 9px", borderRadius: 999, fontWeight: 600 }}>
                          ✓ {b}
                        </span>
                      ))}
                    </div>
                  )}

                  {m.showManualCta && clips.length > 0 && (
                    <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
                      <button
                        onClick={() => {
                          stopPlayback();
                          setMode("manual");
                        }}
                        style={{
                          background: "#8b7cff",
                          color: "#000000",
                          border: 0,
                          borderRadius: 10,
                          padding: "7px 14px",
                          fontSize: 12,
                          fontWeight: 700,
                          cursor: "pointer",
                        }}
                      >
                        Edit Manually
                      </button>
                      <button
                        onClick={() => {
                          setT(0);
                          setPlayerOpen(true);
                        }}
                        style={{
                          background: "#1c1c24",
                          color: "#ffffff",
                          border: "1px solid rgba(255,255,255,0.14)",
                          borderRadius: 10,
                          padding: "7px 14px",
                          fontSize: 12,
                          fontWeight: 600,
                          cursor: "pointer",
                        }}
                      >
                        Watch Full Size
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {aiBusy && (
              <div style={{ alignSelf: "flex-start", background: "#111116", border: "1px solid rgba(139,124,255,0.3)", borderRadius: 16, padding: "10px 14px", fontSize: 13, color: "#c4b5fd" }}>
                Nova is analyzing your footage and applying edits…
              </div>
            )}

            {exportUrl && (
              <div style={{ alignSelf: "flex-start", background: "#111116", border: "1px solid #8b7cff", borderRadius: 16, padding: 14, display: "flex", alignItems: "center", gap: 12 }}>
                <span style={{ fontSize: 13, fontWeight: 600 }}>Export Ready</span>
                <a
                  href={exportUrl}
                  download={`editnova_${Date.now()}.webm`}
                  style={{ background: "#8b7cff", color: "#000", padding: "7px 14px", borderRadius: 10, fontSize: 12, fontWeight: 700, textDecoration: "none" }}
                >
                  Download Video
                </a>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {/* ChatGPT-Style Bottom Input Bar */}
          <div style={{ background: "#000000", borderTop: "1px solid rgba(255,255,255,0.08)", padding: "10px 12px calc(12px + env(safe-area-inset-bottom, 0px))", position: "sticky", bottom: 0 }}>
            <div style={{ maxWidth: 680, margin: "0 auto", display: "flex", flexDirection: "column", gap: 8 }}>
              {clips.length > 0 && (
                <div style={{ display: "flex", gap: 6, overflowX: "auto", scrollbarWidth: "none" }}>
                  {[
                    "Add bold subtitles",
                    "Make it viral 9:16",
                    "Warm cinema look",
                    "Cut boring parts",
                  ].map((chip) => (
                    <button
                      key={chip}
                      onClick={() => sendChatInstruction(chip)}
                      disabled={aiBusy}
                      style={{
                        background: "#111116",
                        color: "#d4d4d8",
                        border: "1px solid rgba(255,255,255,0.1)",
                        borderRadius: 999,
                        padding: "5px 12px",
                        fontSize: 11,
                        whiteSpace: "nowrap",
                        cursor: "pointer",
                      }}
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              )}

              <div style={{ display: "flex", alignItems: "center", gap: 8, background: "#111116", border: "1px solid rgba(255,255,255,0.14)", borderRadius: 24, padding: "6px 8px" }}>
                <label
                  title="Attach video"
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: "50%",
                    background: "#1e1b2e",
                    color: "#8b7cff",
                    display: "grid",
                    placeItems: "center",
                    fontSize: 20,
                    fontWeight: 700,
                    cursor: "pointer",
                    flex: "none",
                  }}
                >
                  +
                  <input type="file" accept="video/*" multiple onChange={handleVideoFiles} style={{ display: "none" }} />
                </label>

                <input
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && sendChatInstruction()}
                  placeholder={clips.length ? "Message Nova to edit your video…" : "Tap + to upload a video, or ask Nova…"}
                  style={{
                    flex: 1,
                    background: "transparent",
                    border: 0,
                    color: "#ffffff",
                    fontSize: 14,
                    outline: "none",
                    minWidth: 0,
                  }}
                />

                <button
                  onClick={() => sendChatInstruction()}
                  disabled={aiBusy || !aiPrompt.trim()}
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: "50%",
                    background: aiPrompt.trim() ? "#8b7cff" : "#22222a",
                    color: aiPrompt.trim() ? "#000000" : "#666",
                    border: 0,
                    fontWeight: 700,
                    fontSize: 15,
                    cursor: aiPrompt.trim() ? "pointer" : "default",
                    flex: "none",
                  }}
                >
                  ↑
                </button>
              </div>
            </div>
          </div>

          {/* FULL-SIZE ZERO-CROP LIGHTBOX VIDEO PLAYER */}
          {playerOpen && clips.length > 0 && (
            <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.96)", zIndex: 50, display: "flex", flexDirection: "column" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 16px" }}>
                <span style={{ fontSize: 13, color: "#a1a1aa", fontVariantNumeric: "tabular-nums" }}>
                  {T.toFixed(1)}s / {totalDur.toFixed(1)}s
                </span>
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    onClick={() => {
                      stopPlayback();
                      setPlayerOpen(false);
                      setMode("manual");
                    }}
                    style={{ background: "#8b7cff", color: "#000", border: 0, borderRadius: 999, padding: "6px 14px", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
                  >
                    Edit Manually
                  </button>
                  <button
                    onClick={() => {
                      stopPlayback();
                      setPlayerOpen(false);
                    }}
                    style={{ background: "#18181f", color: "#fff", border: "1px solid rgba(255,255,255,0.15)", borderRadius: 999, padding: "6px 14px", fontSize: 12, cursor: "pointer" }}
                  >
                    Close ✕
                  </button>
                </div>
              </div>

              <div style={{ flex: 1, display: "grid", placeItems: "center", padding: 12, overflow: "hidden" }}>
                <div style={{ position: "relative", width: "100%", height: "100%", maxWidth: 720, aspectRatio: ratio, display: "grid", placeItems: "center" }}>
                  <video
                    ref={vidRef}
                    muted={muted}
                    playsInline
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: "contain",
                      filter: `brightness(${bright}%) contrast(${contrast}%) ${filter}`,
                    }}
                  />
                  {texts.map((c) => {
                    if (T < c.s || T > c.s + clipLen(c)) return null;
                    return (
                      <div
                        key={c.id}
                        style={{
                          position: "absolute",
                          left: `${c.x}%`,
                          top: `${c.y}%`,
                          transform: "translate(-50%, -50%)",
                          fontSize: `${c.size}px`,
                          fontFamily: FONTS[c.f],
                          color: c.col,
                          fontWeight: 700,
                          whiteSpace: "nowrap",
                          pointerEvents: "none",
                          ...STYLES[c.st],
                        }}
                      >
                        {c.t}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div style={{ padding: "12px 16px 24px", display: "flex", flexDirection: "column", gap: 10, maxWidth: 680, width: "100%", margin: "0 auto" }}>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0.1, totalDur)}
                  step={0.05}
                  value={T}
                  onChange={(e) => {
                    stopPlayback();
                    setT(Number(e.target.value));
                  }}
                  style={{ width: "100%", accentColor: "#8b7cff" }}
                />
                <div style={{ display: "flex", justifyContent: "center" }}>
                  <button
                    onClick={togglePlay}
                    style={{ background: "#8b7cff", color: "#000", border: 0, borderRadius: 999, padding: "8px 26px", fontSize: 13, fontWeight: 700, cursor: "pointer" }}
                  >
                    {isPlaying ? "❚❚ Pause" : "▶ Play"}
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
      {/* VIEW 2: CONNECTED MANUAL MULTI-TRACK TIMELINE EDITOR */}
      {mode === "manual" && (
        <div style={{ maxWidth: 480, width: "100%", margin: "0 auto", flex: 1, display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 14px", color: "#a1a1aa" }}>
            <div style={{ display: "flex", gap: 6 }}>
              <button onClick={undo} disabled={!past.length} className="en-btn" style={{ minHeight: 30, padding: "2px 10px" }}>↶ Undo</button>
              <button onClick={redo} disabled={!future.length} className="en-btn" style={{ minHeight: 30, padding: "2px 10px" }}>↷ Redo</button>
            </div>
            <span style={{ fontSize: 11, color: "#8b7cff" }}>{statusMsg}</span>
          </div>

          <div style={{ position: "relative", margin: "0 8px", borderRadius: 16, height: "42vh", minHeight: 240, display: "grid", placeItems: "center", overflow: "hidden", background: "#09090d" }}>
            <div
              ref={frameRef}
              style={{
                position: "relative",
                height: "100%",
                width: ratio === "auto" ? "100%" : "auto",
                aspectRatio: ratio,
                display: "grid",
                placeItems: "center",
                overflow: "hidden",
              }}
            >
              <video
                ref={vidRef}
                muted={muted}
                playsInline
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "contain",
                  filter: `brightness(${bright}%) contrast(${contrast}%) ${filter}`,
                }}
              />

              {texts.map((c) => {
                if (T < c.s || T > c.s + clipLen(c)) return null;
                const isSel = c.id === selectedItemId;
                return (
                  <div
                    key={c.id}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      stopPlayback();
                      setSelectedItemId(c.id);
                      setTab("Text");
                      const rect = frameRef.current?.getBoundingClientRect();
                      if (!rect) return;
                      e.currentTarget.setPointerCapture(e.pointerId);
                      e.currentTarget.onpointermove = (ev) => {
                        const nx = Math.min(100, Math.max(0, ((ev.clientX - rect.left) / rect.width) * 100));
                        const ny = Math.min(100, Math.max(0, ((ev.clientY - rect.top) / rect.height) * 100));
                        setTexts((prev) => prev.map((item) => (item.id === c.id ? { ...item, x: nx, y: ny } : item)));
                      };
                      e.currentTarget.onpointerup = () => {
                        e.currentTarget.onpointermove = null;
                      };
                    }}
                    style={{
                      position: "absolute",
                      left: `${c.x}%`,
                      top: `${c.y}%`,
                      transform: "translate(-50%, -50%)",
                      fontSize: `${c.size}px`,
                      fontFamily: FONTS[c.f],
                      color: c.col,
                      fontWeight: 700,
                      whiteSpace: "nowrap",
                      padding: 6,
                      borderRadius: 8,
                      border: isSel ? "1px dashed #8b7cff" : "none",
                      touchAction: "none",
                      cursor: "move",
                      ...STYLES[c.st],
                    }}
                  >
                    {c.t}
                  </div>
                );
              })}
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 14px", color: "#a1a1aa", fontVariantNumeric: "tabular-nums" }}>
            <span>{T.toFixed(1)} / {totalDur.toFixed(1)}s</span>
            <button onClick={togglePlay} style={{ background: "#8b7cff", color: "#000", border: 0, borderRadius: 999, padding: "5px 18px", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
              {isPlaying ? "❚❚ Pause" : "▶ Play"}
            </button>
            <div style={{ display: "flex", gap: 4 }}>
              <button onClick={() => setZoom((z) => Math.max(12, z / 1.4))} className="en-btn" style={{ minHeight: 28, padding: "2px 10px" }}>−</button>
              <button onClick={() => setZoom((z) => Math.min(120, z * 1.4))} className="en-btn" style={{ minHeight: 28, padding: "2px 10px" }}>+</button>
            </div>
          </div>

          {/* Scrollable Filmstrip Timeline */}
          <div style={{ position: "relative", background: "#111116", borderRadius: "16px 16px 0 0", borderTop: "1px solid rgba(255,255,255,0.08)" }}>
            <label style={{ position: "absolute", top: 4, left: "50%", transform: "translateX(-50%)", width: 32, height: 32, borderRadius: "50%", background: "#8b7cff", color: "#000", fontSize: 20, fontWeight: 700, display: "grid", placeItems: "center", cursor: "pointer", zIndex: 4 }}>
              +
              <input type="file" accept="video/*" multiple onChange={handleVideoFiles} style={{ display: "none" }} />
            </label>
            <div style={{ position: "absolute", left: "50%", top: 36, bottom: 0, width: 2, background: "#fff", pointerEvents: "none", zIndex: 3 }} />

            <div
              ref={tlRef}
              onScroll={(e) => {
                if (isPlaying) return;
                setT(Math.min(totalDur, Math.max(0, e.currentTarget.scrollLeft / zoom)));
              }}
              style={{ overflowX: "auto", scrollbarWidth: "none", padding: "40px 0 8px", maxHeight: 155, overflowY: "auto" }}
            >
              <div style={{ width: "max-content", minWidth: "100%", padding: "0 50%" }}>
                <div style={{ display: "flex", height: 48, gap: 2 }}>
                  {clips.map((c, idx) => {
                    const w = Math.max(24, clipLen(c) * zoom);
                    const th = thumbsCacheRef.current[c.u] || [];
                    const isSel = idx === selectedClipIdx && !selectedItemId;
                    return (
                      <div
                        key={c.id}
                        onClick={() => { setSelectedClipIdx(idx); setSelectedItemId(0); setTab("Edit"); }}
                        style={{ position: "relative", flex: "none", width: w, height: 48, display: "flex", overflow: "hidden", borderRadius: 8, border: isSel ? "2px solid #8b7cff" : "1px solid rgba(255,255,255,0.12)", background: "#1e1b2e" }}
                      >
                        {th.map((src, ti) => (
                          <img key={ti} src={src} alt="" style={{ width: 36, height: "100%", objectFit: "cover", flex: "none", pointerEvents: "none" }} />
                        ))}
                        {c.sp !== 1 && (
                          <span style={{ position: "absolute", right: 4, bottom: 2, background: "rgba(0,0,0,0.8)", borderRadius: 4, padding: "0 4px", fontSize: 10 }}>
                            {c.sp}×
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>

                {texts.map((tx) => (
                  <div key={tx.id} style={{ position: "relative", height: 26, marginTop: 4 }}>
                    <div
                      onClick={() => { setSelectedItemId(tx.id); setTab("Text"); }}
                      style={{ position: "absolute", left: tx.s * zoom, width: Math.max(28, clipLen(tx) * zoom), height: 26, background: "#1f6f8b", borderRadius: 6, padding: "3px 10px", fontSize: 11, overflow: "hidden", whiteSpace: "nowrap", border: tx.id === selectedItemId ? "2px solid #fff" : "none" }}
                    >
                      T {tx.t}
                    </div>
                  </div>
                ))}

                {music.map((m) => (
                  <div key={m.id} style={{ position: "relative", height: 26, marginTop: 4 }}>
                    <div
                      onClick={() => { setSelectedItemId(m.id); setTab("Music"); }}
                      style={{ position: "absolute", left: m.s * zoom, width: Math.max(28, clipLen(m) * zoom), height: 26, background: "#3b3468", borderRadius: 6, padding: "3px 10px", fontSize: 11, overflow: "hidden", whiteSpace: "nowrap", border: m.id === selectedItemId ? "2px solid #fff" : "none" }}
                    >
                      ♪ {m.name}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
          {/* Manual Tool Controls */}
          <div style={{ background: "#111116", padding: "8px 10px", display: "flex", flexDirection: "column", gap: 6, borderTop: "1px solid rgba(255,255,255,0.08)" }}>
            {tab === "Edit" && (
              <div style={{ display: "flex", gap: 6, overflowX: "auto" }}>
                <button onClick={splitAtPlayhead} className="en-btn">Split</button>
                <button onClick={deleteSelected} className="en-btn">Delete</button>
                <button
                  onClick={() => {
                    const c = clips[selectedClipIdx];
                    if (!c) return;
                    const cycle: Record<number, number> = { 0.5: 1, 1: 1.5, 1.5: 2, 2: 0.5 };
                    commitChange(() => {
                      setClips((prev) => prev.map((item, i) => (i === selectedClipIdx ? { ...item, sp: cycle[item.sp] || 1 } : item)));
                    });
                  }}
                  className="en-btn"
                >
                  Speed {clips[selectedClipIdx]?.sp || 1}×
                </button>
                <button
                  onClick={() => {
                    if (selectedClipIdx <= 0) return;
                    commitChange(() => {
                      const next = [...clips];
                      [next[selectedClipIdx - 1], next[selectedClipIdx]] = [next[selectedClipIdx], next[selectedClipIdx - 1]];
                      setClips(next);
                      setSelectedClipIdx(selectedClipIdx - 1);
                    });
                  }}
                  className="en-btn"
                >
                  Move ←
                </button>
                <button onClick={() => setMuted((m) => !m)} className="en-btn">{muted ? "Unmute" : "Mute"}</button>
                <button onClick={runAutoScenes} className="en-btn en-btn-primary">Auto Scenes</button>
              </div>
            )}

            {tab === "Music" && (
              <div style={{ display: "flex", gap: 6, overflowX: "auto" }}>
                <label className="en-btn">
                  Add Audio
                  <input type="file" accept="audio/*" onChange={handleAudioFile} style={{ display: "none" }} />
                </label>
                <button onClick={splitAtPlayhead} className="en-btn">Split</button>
                <button onClick={deleteSelected} className="en-btn">Delete</button>
                <button onClick={runBeatSync} className="en-btn en-btn-primary">Beat Sync</button>
              </div>
            )}

            {tab === "Text" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <div style={{ display: "flex", gap: 6 }}>
                  <button onClick={() => addTextOverlay()} className="en-btn">Add Text</button>
                  {activeText && (
                    <>
                      <input
                        value={activeText.t}
                        onChange={(e) => setTexts((prev) => prev.map((x) => (x.id === activeText.id ? { ...x, t: e.target.value } : x)))}
                        className="en-input"
                        style={{ flex: 1, minWidth: 0 }}
                      />
                      <button onClick={deleteSelected} className="en-btn">Del</button>
                    </>
                  )}
                </div>

                {activeText && (
                  <>
                    <div style={{ display: "flex", gap: 6 }}>
                      {(["Font", "Style", "Colour", "Size"] as const).map((st) => (
                        <button key={st} onClick={() => setTextSubTab(st)} className={`en-btn ${textSubTab === st ? "en-btn-active" : ""}`}>
                          {st}
                        </button>
                      ))}
                    </div>

                    <div style={{ display: "flex", gap: 6, overflowX: "auto", alignItems: "center" }}>
                      {textSubTab === "Font" &&
                        (Object.keys(FONTS) as Array<keyof typeof FONTS>).map((fn) => (
                          <button
                            key={fn}
                            onClick={() => setTexts((prev) => prev.map((x) => (x.id === activeText.id ? { ...x, f: fn } : x)))}
                            className={`en-btn ${activeText.f === fn ? "en-btn-active" : ""}`}
                            style={{ fontFamily: FONTS[fn] }}
                          >
                            {fn}
                          </button>
                        ))}

                      {textSubTab === "Style" &&
                        (Object.keys(STYLES) as Array<keyof typeof STYLES>).map((st) => (
                          <button
                            key={st}
                            onClick={() => setTexts((prev) => prev.map((x) => (x.id === activeText.id ? { ...x, st } : x)))}
                            className={`en-btn ${activeText.st === st ? "en-btn-active" : ""}`}
                          >
                            {st}
                          </button>
                        ))}

                      {textSubTab === "Colour" &&
                        ["#ffffff", "#000000", "#8b7cff", "#ffd166", "#4ade80", "#f472b6"].map((col) => (
                          <button
                            key={col}
                            onClick={() => setTexts((prev) => prev.map((x) => (x.id === activeText.id ? { ...x, col } : x)))}
                            style={{ width: 26, height: 26, borderRadius: "50%", background: col, border: activeText.col === col ? "2px solid #8b7cff" : "1px solid #444", cursor: "pointer" }}
                          />
                        ))}

                      {textSubTab === "Size" && (
                        <input
                          type="range"
                          min={14}
                          max={72}
                          value={activeText.size}
                          onChange={(e) => setTexts((prev) => prev.map((x) => (x.id === activeText.id ? { ...x, size: Number(e.target.value) } : x)))}
                          style={{ flex: 1, accentColor: "#8b7cff" }}
                        />
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            {tab === "Adjust" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
                  Bright <input type="range" min={40} max={180} value={bright} onChange={(e) => setBright(Number(e.target.value))} style={{ flex: 1, accentColor: "#8b7cff" }} />
                </label>
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
                  Contrast <input type="range" min={40} max={180} value={contrast} onChange={(e) => setContrast(Number(e.target.value))} style={{ flex: 1, accentColor: "#8b7cff" }} />
                </label>
              </div>
            )}

            {tab === "Filter" && (
              <div style={{ display: "flex", gap: 6, overflowX: "auto" }}>
                {FILTERS.map(([name, val]) => (
                  <button key={name} onClick={() => setFilter(val)} className={`en-btn ${filter === val ? "en-btn-active" : ""}`}>
                    {name}
                  </button>
                ))}
              </div>
            )}

            {tab === "Frame" && (
              <div style={{ display: "flex", gap: 6, overflowX: "auto" }}>
                {["auto", "9/16", "1/1", "16/9"].map((r) => (
                  <button key={r} onClick={() => setRatio(r)} className={`en-btn ${ratio === r ? "en-btn-active" : ""}`}>
                    {r === "auto" ? "Original" : r.replace("/", ":")}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Bottom Tab Bar */}
          <nav style={{ display: "flex", background: "#000000", borderTop: "1px solid rgba(255,255,255,0.08)", padding: "4px 0" }}>
            {(["Edit", "Music", "Text", "Adjust", "Filter", "Frame"] as const).map((item) => (
              <button
                key={item}
                onClick={() => setTab(item)}
                style={{ flex: 1, background: "none", border: 0, padding: "6px 0", fontSize: 11, fontWeight: tab === item ? 700 : 500, color: tab === item ? "#8b7cff" : "#71717a", cursor: "pointer" }}
              >
                {item}
              </button>
            ))}
          </nav>
        </div>
      )}
    </div>
  );
}

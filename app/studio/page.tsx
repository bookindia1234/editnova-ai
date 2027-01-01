"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { getUserUsage, recordVideoExport, applyServerBilling } from "@/utils/projectStore";
import { getAuthHeaders } from "@/utils/supabase";
import { extractCompressedWavBase64 } from "@/utils/audioExtractor";
import { detectBeatTimestamps } from "@/utils/beatDetector";
import { detectSceneCuts } from "@/utils/sceneDetector";

type Clip = { id: number; u: string; file?: File; a: number; b: number; d: number; sp: number };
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
  Box: { background: "rgba(0,0,0,0.72)", padding: "2px 8px", borderRadius: 6 },
  Label: { background: "#fff", color: "#111", padding: "2px 8px", borderRadius: 6 },
  Neon: { textShadow: "0 0 8px #3df, 0 0 24px #3df" },
};

const FILTERS: Array<[string, string]> = [
  ["None", ""],
  ["Mono", "grayscale(1)"],
  ["Noir", "grayscale(1) contrast(1.4)"],
  ["Silver", "grayscale(1) brightness(1.15)"],
  ["Sepia", "sepia(.9)"],
  ["Warm", "sepia(.35) saturate(1.3)"],
  ["Cool", "hue-rotate(15deg) saturate(.9)"],
  ["Vivid", "saturate(1.7)"],
  ["Punch", "contrast(1.3) saturate(1.3)"],
  ["Fade", "contrast(.8) brightness(1.1) saturate(.8)"],
  ["Vintage", "sepia(.5) contrast(.9) brightness(1.05)"],
  ["Cinema", "contrast(1.2) saturate(.8) brightness(.9)"],
  ["Sunset", "sepia(.3) hue-rotate(-20deg) saturate(1.6)"],
  ["Teal", "sepia(.4) hue-rotate(130deg)"],
];
export default function EditNovaStudioPage() {
  const vidRef = useRef<HTMLVideoElement | null>(null);
  const tlRef = useRef<HTMLDivElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const audioElsRef = useRef<Record<number, HTMLAudioElement>>({});
  const thumbsCacheRef = useRef<Record<string, Array<string>>>({});
  const nextIdRef = useRef(1);
  const rafRef = useRef<number>(0);

  const [usage, setUsage] = useState(getUserUsage());
  const [clips, setClips] = useState<Array<Clip>>([]);
  const [music, setMusic] = useState<Array<AudioClip>>([]);
  const [texts, setTexts] = useState<Array<TextClip>>([]);
  const [bright, setBright] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [filter, setFilter] = useState("");
  const [ratio, setRatio] = useState("auto");
  const [muted, setMuted] = useState(false);

  const [tab, setTab] = useState<"Edit" | "Music" | "Text" | "Adjust" | "Filter" | "Frame" | "AI">("Edit");
  const [textSubTab, setTextSubTab] = useState<"Font" | "Style" | "Colour" | "Size">("Font");
  const [T, setT] = useState(0);
  const [zoom, setZoom] = useState(40);
  const [selectedClipIdx, setSelectedClipIdx] = useState(0);
  const [selectedItemId, setSelectedItemId] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [msg, setMsg] = useState("");
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportUrl, setExportUrl] = useState<string | null>(null);

  const [past, setPast] = useState<Array<string>>([]);
  const [future, setFuture] = useState<Array<string>>([]);

  useEffect(() => {
    setUsage(getUserUsage());
  }, []);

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
    if (!isPlaying) {
      seekVideoTo(T);
      if (tlRef.current && Math.abs(tlRef.current.scrollLeft - T * zoom) > 3) {
        tlRef.current.scrollLeft = T * zoom;
      }
    }
  }, [T, clips, zoom]);

  const stopPlayback = () => {
    cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;
    vidRef.current?.pause();
    Object.values(audioElsRef.current).forEach((a) => a.pause());
    setIsPlaying(false);
  };

  const togglePlay = async () => {
    if (isPlaying) return stopPlayback();
    if (!clips.length) return setMsg("Add a video with +");
    let curT = T >= totalDur - 0.1 ? 0 : T;
    setT(curT);
    seekVideoTo(curT);
    const v = vidRef.current;
    if (!v) return;
    try {
      await v.play();
      setIsPlaying(true);
    } catch {
      setMsg("Tap Play again");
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
        cv.width = 80;
        cv.height = 112;
        v.onseeked = () => {
          cv.getContext("2d")?.drawImage(v, 0, 0, 80, 112);
          out.push(cv.toDataURL("image/jpeg", 0.6));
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
      setMsg("Loading video…");
      const u = URL.createObjectURL(f);
      const { d, list } = await extractThumbs(u);
      if (!d) {
        setMsg("Could not read video");
        continue;
      }
      thumbsCacheRef.current[u] = list;
      commitChange(() => {
        const newClip: Clip = { id: nextIdRef.current++, u, file: f, a: 0, b: d, d, sp: 1 };
        setClips((prev) => [...prev, newClip]);
        setSelectedClipIdx(clips.length);
        setT(totalDur + d);
      });
      setMsg("");
    }
  };

  const handleAudioFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f || !clips.length) return;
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
        setTab("Music");
      });
    };
  };

  const addTextOverlay = (presetText = "Your text") => {
    if (!clips.length) return setMsg("Add a video first");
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
      if (cut < selMusic.a + 0.2 || cut > selMusic.b - 0.2) return setMsg("Move white line inside audio");
      const newId = nextIdRef.current++;
      return commitChange(() => {
        setMusic((prev) =>
          prev.flatMap((m) => (m.id === selMusic.id ? [{ ...m, b: cut }, { ...m, id: newId, s: T, a: cut }] : [m]))
        );
        setSelectedItemId(newId);
      });
    }
    const selTxt = texts.find((x) => x.id === selectedItemId);
    if (selTxt) {
      const cut = selTxt.a + (T - selTxt.s);
      if (cut < selTxt.a + 0.2 || cut > selTxt.b - 0.2) return setMsg("Move white line inside text");
      const newId = nextIdRef.current++;
      return commitChange(() => {
        setTexts((prev) =>
          prev.flatMap((x) => (x.id === selTxt.id ? [{ ...x, b: cut }, { ...x, id: newId, s: T, a: cut }] : [x]))
        );
        setSelectedItemId(newId);
      });
    }
    if (!clips.length) return setMsg("Add a video first");
    const i = clipIndexAt(T);
    const c = clips[i];
    const cut = c.a + (T - startOf(i)) * c.sp;
    if (cut < c.a + 0.2 || cut > c.b - 0.2) return setMsg("Move white line inside clip");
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
  const runAiCommand = async (customPrompt?: string) => {
    const q = (customPrompt || aiPrompt).trim();
    if (!q || !clips.length) return setMsg("Add a video & enter prompt");
    setAiBusy(true);
    setMsg("AI editing…");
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

      commitChange(() => {
        if (data.look?.brightness) setBright(data.look.brightness);
        if (data.look?.contrast) setContrast(data.look.contrast);
        if (data.look?.shape && data.look.shape !== "original") {
          setRatio(data.look.shape.replace(":", "/"));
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
              col: c.color || "#ffd166",
            };
          });
          setTexts((prev) => [...prev, ...aiTexts]);
        }
      });
      setMsg(data.note || "AI edit applied");
    } catch (err: any) {
      setMsg(err.message || "AI error");
    } finally {
      setAiBusy(false);
    }
  };

  const runAutoScenes = async () => {
    const c = clips[selectedClipIdx];
    if (!c?.file) return setMsg("Select a video clip first");
    setMsg("Detecting scenes…");
    const cuts = await detectSceneCuts(c.file, c.d);
    if (!cuts.length) return setMsg("No scene cuts found");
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
    setMsg(`Split into ${cuts.length + 1} scenes`);
  };

  const runBeatSync = async () => {
    const src: File | string | undefined = music[0]?.u || clips[0]?.file;
    if (!src || !clips.length) return setMsg("Add video or music first");
    setMsg("Syncing to beats…");
    const beats = await detectBeatTimestamps(src, totalDur);
    const major = beats.filter((b, i) => b > 0.6 && b < totalDur - 0.6 && (i === 0 || b - beats[i - 1] >= 1.1));
    if (!major.length) return setMsg("No strong beats found");
    commitChange(() => {
      setClips((prev) => prev.map((c, idx) => ({ ...c, sp: idx % 2 === 1 ? 1.25 : 1 })));
    });
    setMsg(`Beat synced (${major.length} beats)`);
  };

  const handleExport = async () => {
    const v = vidRef.current;
    if (!v || !clips.length || exporting) return setMsg("Add a video first");
    if (!usage.canExport) {
      window.location.href = "/pricing";
      return;
    }
    stopPlayback();
    setExporting(true);
    setExportUrl(null);
    setMsg("Exporting video…");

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
      setExportUrl(URL.createObjectURL(new Blob(chunks, { type: rec.mimeType })));
      setExporting(false);
      recordVideoExport();
      setUsage(getUserUsage());
      setMsg("Export ready!");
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
        ctx.fillStyle = "#0b0c0e";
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
  const activeAmberUrl = clips.length ? thumbsCacheRef.current[clips[clipIndexAt(T)]?.u]?.[0] : undefined;

  return (
    <div style={{ maxWidth: 460, minHeight: "100dvh", margin: "0 auto", display: "flex", flexDirection: "column", color: "#ececee", fontFamily: "'Inter', system-ui, sans-serif" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 14px", color: "#9a9ca5" }}>
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <Link href="/dashboard" className="en-btn" style={{ padding: "4px 10px", minHeight: 32 }}>←</Link>
          <button onClick={undo} disabled={!past.length} className="en-btn" style={{ padding: "4px 10px", minHeight: 32 }}>↶ Undo</button>
          <button onClick={redo} disabled={!future.length} className="en-btn" style={{ padding: "4px 10px", minHeight: 32 }}>↷</button>
        </div>
        <span style={{ fontSize: 11, color: "#aab0ff" }}>{msg}</span>
        <button onClick={handleExport} disabled={exporting} className="en-btn en-btn-primary" style={{ minHeight: 32, padding: "4px 14px" }}>
          {exporting ? "…" : "Export"}
        </button>
      </div>

      <div
        style={{
          position: "relative",
          isolation: "isolate",
          margin: "0 8px",
          borderRadius: 20,
          height: "46vh",
          minHeight: 280,
          display: "grid",
          placeItems: "center",
          overflow: "hidden",
          background: "#07070c",
        }}
      >
        {activeAmberUrl && (
          <div
            style={{
              position: "absolute",
              inset: "8px 20px",
              background: `url(${activeAmberUrl}) center/cover`,
              filter: "blur(36px) saturate(1.6)",
              opacity: 0.45,
              zIndex: -1,
            }}
          />
        )}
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
              borderRadius: 8,
              filter: `brightness(${bright}%) contrast(${contrast}%) ${filter}`,
            }}
          />

          {texts.map((c) => {
            const visible = T >= c.s && T <= c.s + clipLen(c);
            if (!visible) return null;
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
                  border: isSel ? "1px dashed #fff" : "none",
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

        {exportUrl && (
          <a href={exportUrl} download={`editnova_${Date.now()}.webm`} className="en-btn en-btn-pill" style={{ position: "absolute", bottom: 12, zIndex: 10 }}>
            Download Video
          </a>
        )}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 14px", color: "#9a9ca5", fontVariantNumeric: "tabular-nums" }}>
        <span>{T.toFixed(1)} / {totalDur.toFixed(1)}s</span>
        <button onClick={togglePlay} className="en-btn en-btn-pill" style={{ minHeight: 32, padding: "4px 18px" }}>
          {isPlaying ? "❚❚ Pause" : "▶ Play"}
        </button>
        <div style={{ display: "flex", gap: 4 }}>
          <button onClick={() => setZoom((z) => Math.max(12, z / 1.4))} className="en-btn" style={{ minHeight: 30, padding: "2px 10px" }}>−</button>
          <button onClick={() => setZoom((z) => Math.min(120, z * 1.4))} className="en-btn" style={{ minHeight: 30, padding: "2px 10px" }}>+</button>
        </div>
      </div>

      <div style={{ position: "relative", background: "#141724", borderRadius: "18px 18px 0 0", boxShadow: "inset 0 1px rgba(255,255,255,0.09), 0 -12px 28px rgba(0,0,0,0.4)" }}>
        <label
          style={{
            position: "absolute",
            top: 4,
            left: "50%",
            transform: "translateX(-50%)",
            width: 34,
            height: 34,
            borderRadius: "50%",
            background: "linear-gradient(160deg, #8b93ff, #4b55e8)",
            boxShadow: "0 6px 18px rgba(91,101,240,0.55)",
            color: "#fff",
            fontSize: 22,
            display: "grid",
            placeItems: "center",
            cursor: "pointer",
            zIndex: 4,
          }}
        >
          +
          <input type="file" accept="video/*" multiple onChange={handleVideoFiles} style={{ display: "none" }} />
        </label>

        <div style={{ position: "absolute", left: "50%", top: 38, bottom: 0, width: 2, background: "#fff", boxShadow: "0 0 8px rgba(255,255,255,0.6)", pointerEvents: "none", zIndex: 3 }} />

        <div
          ref={tlRef}
          onScroll={(e) => {
            if (isPlaying) return;
            const newT = Math.min(totalDur, Math.max(0, e.currentTarget.scrollLeft / zoom));
            setT(newT);
          }}
          style={{ overflowX: "auto", scrollbarWidth: "none", padding: "42px 0 8px", maxHeight: 170, overflowY: "auto" }}
        >
          <div style={{ width: "max-content", minWidth: "100%", padding: "0 50%" }}>
            <div style={{ display: "flex", height: 50, gap: 2 }}>
              {clips.map((c, idx) => {
                const w = Math.max(24, clipLen(c) * zoom);
                const th = thumbsCacheRef.current[c.u] || [];
                const isSel = idx === selectedClipIdx && !selectedItemId;
                return (
                  <div
                    key={c.id}
                    onClick={() => { setSelectedClipIdx(idx); setSelectedItemId(0); setTab("Edit"); }}
                    style={{
                      position: "relative",
                      flex: "none",
                      width: w,
                      height: 50,
                      display: "flex",
                      overflow: "hidden",
                      borderRadius: 8,
                      border: isSel ? "2px solid #fff" : "1px solid rgba(255,255,255,0.12)",
                      background: "#2b2850",
                    }}
                  >
                    {th.map((src, ti) => (
                      <img key={ti} src={src} alt="" style={{ width: 38, height: "100%", objectFit: "cover", flex: "none", pointerEvents: "none" }} />
                    ))}
                    {c.sp !== 1 && (
                      <span style={{ position: "absolute", right: 6, bottom: 3, background: "rgba(0,0,0,0.75)", borderRadius: 4, padding: "0 4px", fontSize: 10 }}>
                        {c.sp}×
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            {texts.map((tx) => (
              <div key={tx.id} style={{ position: "relative", height: 28, marginTop: 4 }}>
                <div
                  onClick={() => { setSelectedItemId(tx.id); setTab("Text"); }}
                  style={{
                    position: "absolute",
                    left: tx.s * zoom,
                    width: Math.max(28, clipLen(tx) * zoom),
                    height: 28,
                    background: "#1f6f8b",
                    borderRadius: 8,
                    padding: "4px 12px",
                    fontSize: 11,
                    overflow: "hidden",
                    whiteSpace: "nowrap",
                    border: tx.id === selectedItemId ? "2px solid #fff" : "none",
                  }}
                >
                  T {tx.t}
                </div>
              </div>
            ))}

            {music.map((m) => (
              <div key={m.id} style={{ position: "relative", height: 28, marginTop: 4 }}>
                <div
                  onClick={() => { setSelectedItemId(m.id); setTab("Music"); }}
                  style={{
                    position: "absolute",
                    left: m.s * zoom,
                    width: Math.max(28, clipLen(m) * zoom),
                    height: 28,
                    background: "#3b3468",
                    borderRadius: 8,
                    padding: "4px 12px",
                    fontSize: 11,
                    overflow: "hidden",
                    whiteSpace: "nowrap",
                    border: m.id === selectedItemId ? "2px solid #fff" : "none",
                  }}
                >
                  ♪ {m.name}
                </div>
              </div>
            ))}

            <div style={{ display: "flex", gap: 14, marginTop: 6 }}>
              <button onClick={() => addTextOverlay()} style={{ color: "#8b93ff", fontSize: 12, fontWeight: 600, background: "none", border: 0, cursor: "pointer" }}>
                + Text
              </button>
              <label style={{ color: "#8b93ff", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
                + Music
                <input type="file" accept="audio/*" onChange={handleAudioFile} style={{ display: "none" }} />
              </label>
            </div>
          </div>
        </div>
      </div>
      <div style={{ background: "#141724", padding: "8px 10px", display: "flex", flexDirection: "column", gap: 8, borderTop: "1px solid rgba(255,255,255,0.06)" }}>
        {tab === "Edit" && (
          <div style={{ display: "flex", gap: 6, overflowX: "auto" }}>
            <button onClick={splitAtPlayhead} className="en-btn">Split</button>
            <button onClick={deleteSelected} className="en-btn">Delete</button>
            <button
              onClick={() => {
                const c = clips[selectedClipIdx];
                if (!c) return setMsg("Select a clip first");
                const cycle: Record<number, number> = { 0.5: 1, 1: 1.5, 1.5: 2, 2: 0.5 };
                commitChange(() => {
                  setClips((prev) => prev.map((item, i) => (i === selectedClipIdx ? { ...item, sp: cycle[item.sp] || 1 } : item)));
                });
              }}
              className="en-btn"
            >
              Speed {clips[selectedClipIdx]?.sp || 1}×
            </button>
            <button onClick={() => setMuted((m) => !m)} className="en-btn">{muted ? "Unmute" : "Mute"}</button>
            <button onClick={runAutoScenes} className="en-btn en-btn-primary">Auto Scenes</button>
          </div>
        )}

        {tab === "Music" && (
          <div style={{ display: "flex", gap: 6, overflowX: "auto" }}>
            <label className="en-btn">
              Add music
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
              <button onClick={() => addTextOverlay()} className="en-btn">Add text</button>
              <button onClick={() => runAiCommand("Transcribe the spoken audio into timed bold subtitles")} className="en-btn en-btn-primary">
                Auto Subs
              </button>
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
                    ["#ffffff", "#111111", "#ff5a5f", "#ffd166", "#4ade80", "#60a5fa", "#f472b6"].map((col) => (
                      <button
                        key={col}
                        onClick={() => setTexts((prev) => prev.map((x) => (x.id === activeText.id ? { ...x, col } : x)))}
                        style={{ width: 28, height: 28, borderRadius: "50%", background: col, border: activeText.col === col ? "2px solid #8b93ff" : "1px solid #444", cursor: "pointer" }}
                      />
                    ))}
                  {textSubTab === "Size" && (
                    <input
                      type="range"
                      min={14}
                      max={72}
                      value={activeText.size}
                      onChange={(e) => setTexts((prev) => prev.map((x) => (x.id === activeText.id ? { ...x, size: Number(e.target.value) } : x)))}
                      style={{ flex: 1, accentColor: "#6e7bff" }}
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
              Bright <input type="range" min={40} max={180} value={bright} onChange={(e) => setBright(Number(e.target.value))} style={{ flex: 1, accentColor: "#6e7bff" }} />
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
              Contrast <input type="range" min={40} max={180} value={contrast} onChange={(e) => setContrast(Number(e.target.value))} style={{ flex: 1, accentColor: "#6e7bff" }} />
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

        {tab === "AI" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={{ display: "flex", gap: 6, overflowX: "auto" }}>
              <button onClick={() => runAiCommand("Make this viral with punchy captions and cinema look")} className="en-btn en-btn-primary">
                Full Viral
              </button>
              <button onClick={() => runAiCommand("Transcribe spoken words into bold yellow subtitles")} className="en-btn">
                Auto Subs
              </button>
              <button onClick={runAutoScenes} className="en-btn">
                Auto Scenes
              </button>
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              <input
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="Ask AI anything…"
                className="en-input"
                style={{ flex: 1 }}
              />
              <button onClick={() => runAiCommand()} disabled={aiBusy} className="en-btn en-btn-primary">
                {aiBusy ? "…" : "Go"}
              </button>
            </div>
          </div>
        )}
      </div>

      <nav style={{ display: "flex", background: "#10121c", borderTop: "1px solid rgba(255,255,255,0.08)", padding: "4px 0" }}>
        {(["Edit", "Music", "Text", "Adjust", "Filter", "Frame", "AI"] as const).map((item) => (
          <button
            key={item}
            onClick={() => setTab(item)}
            style={{
              flex: 1,
              background: "none",
              border: 0,
              padding: "6px 0",
              fontSize: 11,
              fontWeight: tab === item ? 700 : 500,
              color: tab === item ? "#aab0ff" : "#83858f",
              cursor: "pointer",
            }}
          >
            {item}
          </button>
        ))}
      </nav>
    </div>
  );
}

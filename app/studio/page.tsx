"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Scissors, Music, Type, Sliders, Sparkles, Maximize2, Palette,
  Play, Pause, Undo2, Redo2, Upload
} from "lucide-react";
import { FontStyle, LookState, MemeAsset, ProjectState, TransitionType } from "@/app/types";
import PreviewStage from "@/components/PreviewStage";
import MultiTrackTimeline from "@/components/MultiTrackTimeline";
import { BUILTIN_SFX, playBuiltinSfx, playCustomSynthSfx } from "@/utils/sfxEngine";
import { getUserUsage, recordVideoExport, applyServerBilling } from "@/utils/projectStore";
import { getAuthHeaders } from "@/utils/supabase";
import { extractCompressedWavBase64 } from "@/utils/audioExtractor";
import { detectBeatTimestamps } from "@/utils/beatDetector";
import { detectSceneCuts } from "@/utils/sceneDetector";
import { trackSubjectInVideo } from "@/utils/subjectTracker";

const DEFAULT_LOOK: LookState = {
  shape: "original",
  speed: 1,
  voiceVol: 1,
  musicVol: 0.25,
  brightness: 100,
  contrast: 100,
  saturate: 100,
  zoom: 1,
  progressBar: false,
  enhanceVoice: false,
};

const TRANSITIONS: Array<TransitionType> = ["none", "fade", "slide-left", "slide-up", "zoom", "zoom-out", "circle"];
const QUALITIES: Array<"480p" | "720p" | "1080p"> = ["480p", "720p", "1080p"];

const FILTERS = [
  { name: "None", bg: "#333", b: 100, c: 100, s: 100 },
  { name: "Fresh", bg: "#14639e", b: 106, c: 105, s: 118 },
  { name: "Clear", bg: "#0f559a", b: 110, c: 112, s: 105 },
  { name: "Warm", bg: "#7a4a2a", b: 104, c: 108, s: 122 },
  { name: "Film", bg: "#46606e", b: 96, c: 118, s: 88 },
  { name: "Mood", bg: "#4a4636", b: 90, c: 122, s: 75 },
];

export default function NativeStudioPage() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const musicRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayElsRef = useRef<Record<string, HTMLVideoElement | HTMLAudioElement>>({});
  const recorderRef = useRef<MediaRecorder | null>(null);

  const acRef = useRef<AudioContext | null>(null);
  const destRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const voiceGainRef = useRef<GainNode | null>(null);
  const musicGainRef = useRef<GainNode | null>(null);
  const compressorRef = useRef<DynamicsCompressorNode | null>(null);
  const playedSfxRef = useRef<Set<string>>(new Set());

  const [usage, setUsage] = useState(getUserUsage());
  const [qualityIdx, setQualityIdx] = useState(1);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [thumbs, setThumbs] = useState<Array<string>>([]);
  const [selectedSegId, setSelectedSegId] = useState<string | null>(null);
  const [selectedLayer, setSelectedLayer] = useState<{ type: "caption" | "overlay"; id: string } | null>(null);
  const [tab, setTab] = useState<"Trim" | "Music" | "Text" | "Adjust" | "Filter" | "Frame" | "AI">("Trim");
  const [status, setStatus] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exportUrl, setExportUrl] = useState<string | null>(null);

  const [project, setProject] = useState<ProjectState>({
    mode: "video",
    look: { ...DEFAULT_LOOK },
    segs: [],
    captions: [],
    overlays: [],
    music: [],
  });
  const [past, setPast] = useState<Array<string>>([]);
  const [future, setFuture] = useState<Array<string>>([]);

  const [memeLib, setMemeLib] = useState<Array<MemeAsset>>(
    BUILTIN_SFX.map((s) => ({ id: s.id, name: s.name, kind: "builtin-sfx", url: "" }))
  );
  const [selectedMemeId, setSelectedMemeId] = useState(BUILTIN_SFX[0].id);

  const [capText, setCapText] = useState("");
  const [capColor, setCapColor] = useState("#ffffff");
  const [capFont, setCapFont] = useState<FontStyle>("impact");

  const [adjustKey, setAdjustKey] = useState<"brightness" | "contrast" | "saturate" | "zoom">("brightness");
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
const [refFrames, setRefFrames] = useState<Array<{ time: number; dataUrl: string }>>([]);
  
  useEffect(() => {
    setUsage(getUserUsage());
  }, []);

  const fmt = (s: number) =>
    `${Math.floor(s / 60).toString().padStart(2, "0")}:${Math.floor(s % 60).toString().padStart(2, "0")}`;
  const pushHistory = (curr: ProjectState) => {
    setPast((p) => [...p.slice(-20), JSON.stringify(curr)]);
    setFuture([]);
  };

  const undo = () => {
    if (!past.length) return;
    const prev = JSON.parse(past[past.length - 1]);
    setFuture((f) => [JSON.stringify(project), ...f]);
    setPast((p) => p.slice(0, -1));
    setProject(prev);
  };

  const redo = () => {
    if (!future.length) return;
    const next = JSON.parse(future[0]);
    setPast((p) => [...p, JSON.stringify(project)]);
    setFuture((f) => f.slice(1));
    setProject(next);
  };
    const initAudio = () => {
    try {
      if (!acRef.current && videoRef.current && musicRef.current) {
        const ac = new AudioContext();
        const dest = ac.createMediaStreamDestination();
        const vSrc = ac.createMediaElementSource(videoRef.current);
        const comp = ac.createDynamicsCompressor();
        comp.threshold.value = -24;
        comp.ratio.value = 12;
        const vGain = ac.createGain();
        vSrc.connect(comp);
        comp.connect(vGain);
        vGain.connect(ac.destination);
        vGain.connect(dest);

        const mSrc = ac.createMediaElementSource(musicRef.current);
        const mGain = ac.createGain();
        mSrc.connect(mGain);
        mGain.connect(ac.destination);
        mGain.connect(dest);

        acRef.current = ac;
        destRef.current = dest;
        voiceGainRef.current = vGain;
        musicGainRef.current = mGain;
        compressorRef.current = comp;
      }
      if (acRef.current?.state === "suspended") acRef.current.resume();
    } catch {}
  };
  
  useEffect(() => {
    if (voiceGainRef.current) voiceGainRef.current.gain.value = project.look.voiceVol;
    if (musicGainRef.current) musicGainRef.current.gain.value = project.look.musicVol;
    if (compressorRef.current) compressorRef.current.ratio.value = project.look.enhanceVoice ? 12 : 1;
    if (videoRef.current) videoRef.current.playbackRate = project.look.speed;
  }, [project.look]);

  useEffect(() => {
    if (!isPlaying || !acRef.current) {
      playedSfxRef.current.clear();
      return;
    }
    for (const ov of project.overlays) {
      if (ov.assetId.startsWith("sfx_") && Math.abs(currentTime - ov.start) < 0.16 && !playedSfxRef.current.has(ov.id)) {
        playedSfxRef.current.add(ov.id);
        playBuiltinSfx(ov.assetId, acRef.current, destRef.current);
      }
    }
        for (const sfx of project.customSfx || []) {
      if (Math.abs(currentTime - sfx.start) < 0.18 && !playedSfxRef.current.has(sfx.id)) {
        playedSfxRef.current.add(sfx.id);
        playCustomSynthSfx(sfx, acRef.current, destRef.current);
      }
    }
    }, [currentTime, isPlaying, project.overlays, project.customSfx]);

  const stopPlayback = () => {
    videoRef.current?.pause();
    musicRef.current?.pause();
    Object.values(overlayElsRef.current).forEach((el) => el.pause());
    setIsPlaying(false);
    if (recorderRef.current && recorderRef.current.state !== "inactive") recorderRef.current.stop();
  };

  const togglePlay = async () => {
    const v = videoRef.current;
    if (!v || !duration) return setStatus("Tap + Video to upload");
    if (!v.paused) return stopPlayback();
    initAudio();
    if (v.currentTime >= duration - 0.15) v.currentTime = project.segs[0]?.start || 0;
    if (project.music.length > 0 && musicRef.current) {
      musicRef.current.src = project.music[0].url;
      musicRef.current.play().catch(() => {});
    }
    try {
      await v.play();
      setIsPlaying(true);
    } catch {
      setStatus("Tap Play again");
    }
  };
  const handleVideoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    const v = videoRef.current;
    if (!f || !v) return;
    stopPlayback();
    setVideoFile(f);
    setExportUrl(null);
    v.src = URL.createObjectURL(f);
    v.load();
  };

  const onVideoLoaded = async () => {
    const v = videoRef.current;
    if (!v) return;
    const d = isFinite(v.duration) ? v.duration : 0;
    if (d > usage.limits.maxDurationSec) {
      setStatus(`Max ${Math.round(usage.limits.maxDurationSec / 60)}m on ${usage.limits.name}`);
      return;
    }
    setDuration(d);
    setProject({
      mode: "video",
      look: { ...DEFAULT_LOOK },
      segs: [{ id: `seg_${Date.now()}`, start: 0, end: d, transition: "none" }],
      captions: [],
      overlays: [],
      music: [],
    });
    try {
      const c = document.createElement("canvas");
      c.width = 110;
      c.height = 62;
      const ctx = c.getContext("2d");
      const list: Array<string> = [];
      for (let i = 0; i < 18; i++) {
        v.currentTime = Math.min(d - 0.05, (i + 0.5) * (d / 6));
        await new Promise<void>((res) => {
          v.addEventListener("seeked", () => res(), { once: true });
          setTimeout(res, 300);
        });
        ctx?.drawImage(v, 0, 0, c.width, c.height);
        list.push(c.toDataURL("image/jpeg", 0.6));
      }
      setThumbs(list);
    } catch {}
    v.pause();
    v.currentTime = 0;
    setIsPlaying(false);
    setStatus("");
  };

  const splitAtPlayhead = () => {
    const idx = project.segs.findIndex((s) => currentTime > s.start + 0.15 && currentTime < s.end - 0.15);
    if (idx < 0) return setStatus("Move playhead inside clip");
    pushHistory(project);
    const target = project.segs[idx];
    const next = [...project.segs];
    next.splice(idx, 1, { ...target, end: currentTime }, { id: `seg_${Date.now()}`, start: currentTime, end: target.end, transition: "none" });
    setProject({ ...project, segs: next });
  };

  const deleteSelectedClip = () => {
    if (!selectedSegId || project.segs.length < 2) return setStatus("Select a split clip");
    pushHistory(project);
    setProject({ ...project, segs: project.segs.filter((s) => s.id !== selectedSegId) });
    setSelectedSegId(null);
  };

  const removeSilences = async () => {
    if (!videoFile) return setStatus("Upload a video first");
    setStatus("Cutting pauses...");
    try {
      const ac = new AudioContext();
      const buf = await ac.decodeAudioData(await videoFile.arrayBuffer());
      const data = buf.getChannelData(0);
      const step = Math.round(buf.sampleRate * 0.05);
      const rms: Array<number> = [];
      await ac.close();
      for (let i = 0; i < data.length; i += step) {
        let sum = 0;
        let j = i;
        for (; j < i + step && j < data.length; j++) sum += data[j] * data[j];
        rms.push(Math.sqrt(sum / (j - i)));
      }
      const peak = rms.reduce((m, v) => Math.max(m, v), 0);
      const thresh = Math.max(0.008, peak * 0.08);
      const gaps: Array<[number, number]> = [];
      let st: number | null = null;
      [...rms, 1].forEach((val, idx) => {
        if (val < thresh) {
          if (st === null) st = idx;
        } else if (st !== null) {
          if ((idx - st) * 0.05 > 0.6) gaps.push([st * 0.05 + 0.12, idx * 0.05 - 0.12]);
          st = null;
        }
      });
      if (!gaps.length) return setStatus("No pauses found");
      pushHistory(project);
      let segs = [...project.segs];
      gaps.forEach(([a, b]) => {
        segs = segs.flatMap((s) =>
          b <= s.start || a >= s.end
            ? [s]
            : [{ ...s, end: a }, { id: `seg_${Date.now()}_${Math.random()}`, start: b, end: s.end, transition: "none" as TransitionType }].filter((x) => x.end - x.start > 0.08)
        );
      });
      setProject({ ...project, segs });
      setStatus(`Cut ${gaps.length} pauses`);
    } catch {
      setStatus("Could not scan audio");
    }
  };

  const runAiEdit = async (customPrompt?: string) => {
    const q = (customPrompt || aiPrompt).trim();
    if (!q || !duration) return setStatus("Upload video & type edit");
        setAiLoading(true);
    setStatus("AI editing...");
    try {
      const frames = thumbs.map((dataUrl, i) => ({
        time: ((i + 0.5) * duration) / Math.max(1, thumbs.length),
        dataUrl,
      }));
      const overlayAssets = memeLib.filter((m) => m.kind === "video").map((m) => ({ id: m.id, name: m.name }));
      const audioBase64 = videoFile ? await extractCompressedWavBase64(videoFile, 120) : null;
      const res = await fetch("/api/ai-edit", {
        method: "POST",
        headers: await getAuthHeaders(),
        body: JSON.stringify({ mode: "video", prompt: q, duration, state: project, frames, overlayAssets, referenceFrames: refFrames, audioBase64 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "AI failed");
      applyServerBilling(data.billing);
      setUsage(getUserUsage());
      pushHistory(project);
      const nextCaps = Array.isArray(data.captions) && data.captions.length
        ? data.captions.map((c: any, idx: number) => ({
            id: `ai_${Date.now()}_${idx}`,
            text: String(c.text || ""),
            start: Number(c.start || 0),
            end: Number(c.end || Math.min(duration, 4)),
            x: 0.5,
            y: 0.8,
            scale: 1,
            rotation: 0,
            font: "impact" as FontStyle,
            color: c.color || "#ffe27a",
            bgColor: "#000000",
            anim: "pop" as const,
          }))
        : project.captions;
            const nextSfx = Array.isArray(data.customSfx)
        ? data.customSfx.map((s: any, idx: number) => ({
            id: `csfx_${Date.now()}_${idx}`,
            start: Number(s.start || 0),
            wave: s.wave || "sawtooth",
            freqStart: Number(s.freqStart || 400),
            freqEnd: Number(s.freqEnd || 80),
            duration: Number(s.duration || 0.4),
            noiseAmount: Number(s.noiseAmount || 0.5),
          }))
        : project.customSfx || [];
      const nextShapes = Array.isArray(data.shapes)
        ? data.shapes.map((sh: any, idx: number) => ({
            id: `sh_${Date.now()}_${idx}`,
            kind: sh.kind || "curve",
            start: Number(sh.start || 0),
            end: Number(sh.end || Math.min(duration, 4)),
            x1: Number(sh.x1 ?? 0.5),
            y1: Number(sh.y1 ?? 0.7),
            x2: Number(sh.x2 ?? 0.75),
            y2: Number(sh.y2 ?? 0.25),
            color: sh.color || "#ffb300",
            glow: sh.glow !== false,
          }))
        : project.shapes || [];
      const nextOverlays = Array.isArray(data.overlays) && data.overlays.length
        ? [
            ...project.overlays,
            ...data.overlays.map((ov: any, idx: number) => ({
              id: `aiov_${Date.now()}_${idx}`,
              assetId: String(ov.assetId || overlayAssets[0]?.id || ""),
              start: Number(ov.start || 0),
              end: Number(ov.end || Math.min(duration, 4)),
              x: Number(ov.x ?? 0.5),
              y: Number(ov.y ?? 0.5),
              scale: Number(ov.scale ?? 1.5),
              rotation: 0,
              mode: "visual" as const,
              chromaKey: Boolean(ov.chromaKey),
            })),
          ]
        : project.overlays;
            const nextSegs =
        Array.isArray(data.segments) && data.segments.length > 0
          ? data.segments
              .map((s: any, idx: number) => ({
                id: `aiseg_${Date.now()}_${idx}`,
                start: Math.max(0, Math.min(duration - 0.1, Number(s.start || 0))),
                end: Math.max(0.1, Math.min(duration, Number(s.end || duration))),
                transition: (s.transition || "none") as TransitionType,
                speed: Number(s.speed || 1),
              }))
              .filter((s: any) => s.end - s.start > 0.15)
          : project.segs;
      setProject({
        ...project,
        segs: nextSegs,
        look: { ...project.look, ...(data.look || {}), enhanceVoice: data.enhanceVoice ?? project.look.enhanceVoice },
        captions: nextCaps,
        customSfx: nextSfx,
        shapes: nextShapes,
        overlays: nextOverlays,
      });
      setProject({
        ...project,
        look: { ...project.look, ...(data.look || {}), enhanceVoice: data.enhanceVoice ?? project.look.enhanceVoice },
        captions: nextCaps,
        customSfx: nextSfx,
        shapes: nextShapes,
        overlays: nextOverlays,
      });
      if (data.removeSilences) await removeSilences();
      setStatus(data.note || "Done");
    } catch (e: any) {
      setStatus(e.message || "AI error");
    } finally {
      setAiLoading(false);
    }
  };
    const syncVideoToBeats = async () => {
    const source: File | string | null = project.music[0]?.url || videoFile;
    if (!source || !duration) return setStatus("Upload a video or music first");
    setStatus("Detecting music beats...");
    const allBeats = await detectBeatTimestamps(source, duration);
    // Pick strong major beats spaced at least 1.2s apart for clean visual cuts
    const majorBeats: Array<number> = [];
    for (const b of allBeats) {
      if (b > 0.6 && b < duration - 0.6 && (!majorBeats.length || b - majorBeats[majorBeats.length - 1] >= 1.2)) {
        majorBeats.push(b);
      }
    }
    if (!majorBeats.length) return setStatus("No strong beats detected");

    pushHistory(project);
    const points = [0, ...majorBeats, duration];
    const beatSegs = points.slice(0, -1).map((st, idx) => ({
      id: `bseg_${Date.now()}_${idx}`,
      start: st,
      end: points[idx + 1],
      transition: (idx === 0 ? "none" : idx % 2 === 1 ? "zoom" : "fade") as TransitionType,
    }));

    setProject({ ...project, segs: beatSegs });
    setStatus(`Beat Synced! ${majorBeats.length} cuts snapped to beats`);
  };
    const autoSplitScenes = async () => {
    if (!videoFile || !duration) return setStatus("Upload a video first");
    setStatus("Scanning scenes...");
    const cuts = await detectSceneCuts(videoFile, duration);
    if (!cuts.length) return setStatus("Single continuous scene detected");

    pushHistory(project);
    const points = [0, ...cuts, duration];
    const sceneSegs = points.slice(0, -1).map((st, idx) => ({
      id: `scn_${Date.now()}_${idx}`,
      start: st,
      end: points[idx + 1],
      transition: (idx === 0 ? "none" : "fade") as TransitionType,
    }));

    setProject({ ...project, segs: sceneSegs });
    setStatus(`Split into ${sceneSegs.length} scenes!`);
  };
      const trackAndApply = async (mode: "blur" | "crosshair" | "spotlight") => {
    if (!videoFile || !duration) return setStatus("Upload a video first");
    setStatus("Tracking subject path...");
        const tr = await trackSubjectInVideo(videoFile, currentTime, duration - currentTime, 0.5, 0.45);
    pushHistory(project);

    if (mode === "blur" || mode === "spotlight") {
      setProject({
        ...project,
        masks: [
          ...(project.masks || []),
          {
            id: `trmk_${Date.now()}`,
            kind: mode,
            start: tr.start,
            end: tr.end,
            x: tr.x1,
            y: tr.y1,
            endX: tr.x2,
            endY: tr.y2,
            w: mode === "spotlight" ? 0.42 : tr.w,
            h: mode === "spotlight" ? 0.42 : tr.h,
            path: tr.path,
          },
        ],
      });
      setStatus(mode === "spotlight" ? "Spotlight tracked!" : "Subject tracked & blurred!");
    } else {
      setProject({
        ...project,
        shapes: [
          ...(project.shapes || []),
          { id: `trsh_${Date.now()}`, kind: "crosshair", start: tr.start, end: tr.end, x1: tr.x1, y1: tr.y1, x2: tr.x2, y2: tr.y2, color: "#ffb300", glow: true },
        ],
      });
      setStatus("Target tracked across motion!");
    }
  };
    const applyKeyframeMotion = (preset: "fly-up" | "zoom-in" | "slide-right") => {
    if (!selectedLayer) return setStatus("Tap a text or sticker on screen first");
    pushHistory(project);
    const updateMotion = (item: any) => {
      if (preset === "fly-up") return { ...item, y: 0.85, endY: 0.45 };
      if (preset === "zoom-in") return { ...item, scale: 0.8, endScale: 1.35 };
      return { ...item, x: 0.2, endX: 0.8 };
    };
    setProject({
      ...project,
      captions: selectedLayer.type === "caption" ? project.captions.map((c) => (c.id === selectedLayer.id ? updateMotion(c) : c)) : project.captions,
      overlays: selectedLayer.type === "overlay" ? project.overlays.map((o) => (o.id === selectedLayer.id ? updateMotion(o) : o)) : project.overlays,
    });
    setStatus(`Applied ${preset} keyframe motion!`);
  };

  const handleSaveExport = async () => {
    const c = canvasRef.current;
    const v = videoRef.current;
    if (!c || !v || !duration || exporting) return setStatus("Upload a video first");
    if (!usage.canExport) {
      window.location.href = "/pricing";
      return;
    }
    initAudio();
    stopPlayback();
    setExporting(true);
    setExportUrl(null);
    setStatus("Saving video...");
        v.currentTime = project.segs[0]?.start || 0;
    await new Promise<void>((r) => {
      v.addEventListener("seeked", () => r(), { once: true });
      setTimeout(r, 400);
    });

    const mime = ["video/mp4", "video/webm"].find((t) => MediaRecorder.isTypeSupported(t)) || "";
    const stream = new MediaStream([
      ...c.captureStream(30).getTracks(),
      ...(destRef.current ? destRef.current.stream.getTracks() : []),
    ]);
    const chunks: Array<BlobPart> = [];
    const rec = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: 7_500_000 });
    recorderRef.current = rec;
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      recorderRef.current = null;
      setExportUrl(URL.createObjectURL(new Blob(chunks, { type: rec.mimeType })));
      setExporting(false);
      recordVideoExport();
      setUsage(getUserUsage());
      setStatus("Ready to download");
    };
    rec.start();
    await v.play();
    setIsPlaying(true);
  };
  return (
    <div style={{ width: "100%", maxWidth: 460, minHeight: "100dvh", margin: "0 auto", display: "flex", flexDirection: "column", background: "#131313", color: "#fff", fontFamily: "Inter, system-ui, sans-serif", overflowY: "auto", paddingBottom: 24 }}>
      <style>{`
        @keyframes up { from { transform: translateY(32px); opacity: 0; } }
        .en-panel { animation: up .22s ease-out; }
      `}</style>

      {/* Top Bar: Cancel | Quality ▾ | Save */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 18px" }}>
        <Link href="/dashboard" style={{ textDecoration: "none", color: "#fff", fontSize: 13, minHeight: 40, display: "inline-flex", alignItems: "center", background: "#2b2b2b", borderRadius: 22, padding: "0 16px", fontWeight: 600 }}>
          Cancel
        </Link>
        <button
          onClick={() => setQualityIdx((q) => (q + 1) % QUALITIES.length)}
          style={{ minHeight: 40, border: 0, background: "none", color: "#ddd", fontSize: 14, fontWeight: 600, cursor: "pointer" }}
        >
          {QUALITIES[qualityIdx]} ▾
        </button>
        <button
          onClick={handleSaveExport}
          disabled={exporting}
          style={{ border: 0, minHeight: 40, background: "#ffb300", color: "#000", fontWeight: 700, fontSize: 13, borderRadius: 22, padding: "0 22px", cursor: "pointer" }}
        >
          {exporting ? "Saving..." : "Save"}
        </button>
      </div>

      {/* Video Screen Stage */}
      <div style={{ height: "44vh", minHeight: 300, margin: "0 16px", background: "#1a1a1a", borderRadius: 14, display: "flex", alignItems: "center", justifyContent: "center", position: "relative", overflow: "hidden" }}>
        {duration > 0 ? (
          <PreviewStage
            videoRef={videoRef}
            overlayElsRef={overlayElsRef}
            canvasRef={canvasRef}
            project={project}
            duration={duration}
            watermark={usage.limits.watermark}
            maxRes={usage.limits.maxRes}
            selectedLayer={selectedLayer}
            onSelectLayer={setSelectedLayer}
            onMoveLayer={(type, id, x, y) => {
              setProject((p) => ({
                ...p,
                captions: type === "caption" ? p.captions.map((c) => (c.id === id ? { ...c, x, y } : c)) : p.captions,
                overlays: type === "overlay" ? p.overlays.map((o) => (o.id === id ? { ...o, x, y } : o)) : p.overlays,
              }));
            }}
            onTimeUpdate={setCurrentTime}
            onStopPlayback={stopPlayback}
          />
        ) : (
          <label style={{ background: "#2b2b2b", padding: "14px 22px", borderRadius: 24, fontSize: 14, fontWeight: 600, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 8 }}>
            <Upload size={16} color="#ffb300" /> + Select video
            <input type="file" accept="video/*" onChange={handleVideoUpload} style={{ display: "none" }} />
          </label>
        )}

        {exportUrl && (
          <a href={exportUrl} download={`editnova_${Date.now()}.webm`} style={{ position: "absolute", bottom: 12, background: "#ffb300", color: "#000", textDecoration: "none", padding: "10px 20px", borderRadius: 22, fontWeight: 700, fontSize: 13 }}>
            Download video
          </a>
        )}
      </div>

      {/* Transport Row: 00:00 / 00:00 | ▶ | ↶ ↷ */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "4px 20px", fontSize: 13, color: "#ddd" }}>
        <span>{fmt(currentTime)} / {fmt(duration)}</span>
        <button onClick={togglePlay} aria-label="Play" style={{ border: 0, background: "none", color: "#fff", minHeight: 44, cursor: "pointer" }}>
          {isPlaying ? <Pause size={22} /> : <Play size={22} />}
        </button>
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <label style={{ cursor: "pointer", padding: 6 }} title="Change video">
            <Upload size={17} color="#aaa" />
            <input type="file" accept="video/*" onChange={handleVideoUpload} style={{ display: "none" }} />
          </label>
          <button onClick={undo} disabled={!past.length} style={{ border: 0, background: "none", color: past.length ? "#fff" : "#555", minHeight: 44, cursor: "pointer" }}>
            <Undo2 size={20} />
          </button>
          <button onClick={redo} disabled={!future.length} style={{ border: 0, background: "none", color: future.length ? "#fff" : "#555", minHeight: 44, cursor: "pointer" }}>
            <Redo2 size={20} />
          </button>
        </div>
      </div>
      {/* 270px Bottom Drawer */}
      <div style={{ background: "#1d1d1d", borderRadius: "18px 18px 0 0", display: "flex", flexDirection: "column", gap: 14, paddingTop: 14, marginTop: 6 }}>
        {status && <div style={{ textAlign: "center", fontSize: 11, color: "#ffb300", marginBottom: 2 }}>{status}</div>}

        {tab === "Trim" && (
          <div className="en-panel" style={{ display: "flex", flexDirection: "column", gap: 10, padding: "0 12px" }}>
            <MultiTrackTimeline
              project={project}
              duration={duration}
              currentTime={currentTime}
              thumbs={thumbs}
              memeLib={memeLib}
              selectedSegId={selectedSegId}
              onSelectSeg={setSelectedSegId}
              onCycleTransition={(segId) => {
                pushHistory(project);
                setProject({
                  ...project,
                  segs: project.segs.map((s) =>
                    s.id === segId ? { ...s, transition: TRANSITIONS[(TRANSITIONS.indexOf(s.transition) + 1) % TRANSITIONS.length] } : s
                  ),
                });
              }}
              onScrub={(t) => {
                if (videoRef.current) videoRef.current.currentTime = t;
                setCurrentTime(t);
              }}
              onUpdateClipTime={(kind, id, newStart, newEnd) => {
                setProject((p) => ({
                  ...p,
                  captions: kind === "caption" ? p.captions.map((c) => (c.id === id ? { ...c, start: newStart, end: newEnd } : c)) : p.captions,
                  overlays: kind === "overlay" ? p.overlays.map((o) => (o.id === id ? { ...o, start: newStart, end: newEnd } : o)) : p.overlays,
                  music: kind === "music" ? p.music.map((m) => (m.id === id ? { ...m, start: newStart, end: newEnd } : m)) : p.music,
                }));
              }}
              onTapAddTrack={(kind) => setTab(kind === "caption" ? "Text" : "Music")}
            />
                        <div style={{ display: "flex", gap: 10, overflowX: "auto" }}>
              <button onClick={splitAtPlayhead} style={tileBtn}>Split</button>
              <button onClick={removeSilences} style={tileBtn}>Cut pauses</button>
              <button onClick={deleteSelectedClip} style={tileBtn}>Delete</button>
              <label style={{ ...tileBtn, display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center", color: "#ffb300" }}>
                + Add Clip
                <input
                  type="file"
                  accept="video/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f || !duration) return;
                    const id = `vidov_${Date.now()}`;
                    const url = URL.createObjectURL(f);
                    const el = document.createElement("video");
                    el.src = url;
                    el.preload = "auto";
                    el.playsInline = true;
                    overlayElsRef.current[id] = el;
                    setMemeLib((prev) => [...prev, { id, name: f.name.replace(/\.\w+$/, ""), kind: "video", url }]);
                    pushHistory(project);
                    setProject({
                      ...project,
                      overlays: [
                        ...project.overlays,
                        { id: `ov_${Date.now()}`, assetId: id, start: currentTime, end: Math.min(duration, currentTime + 4), x: 0.5, y: 0.5, scale: 1.5, rotation: 0, mode: "visual", chromaKey: false },
                      ],
                    });
                    setStatus("Clip added! Drag on screen or timeline");
                  }}
                  style={{ display: "none" }}
                />
              </label>
                    <button onClick={autoSplitScenes} style={{ ...tileBtn, background: "#ffb300", color: "#000", fontWeight: 700 }}>
              Auto Scenes
            </button>       
            </div>
          </div>
        )}

        {tab === "Music" && (
          <div className="en-panel" style={{ display: "flex", flexDirection: "column", gap: 12, padding: "0 16px" }}>
            <div style={{ display: "flex", gap: 10, overflowX: "auto" }}>
              <button onClick={() => setProject({ ...project, look: { ...project.look, voiceVol: project.look.voiceVol > 0 ? 0 : 1 } })} style={tileBtn}>
                {project.look.voiceVol > 0 ? "Mute orig." : "Unmute orig."}
              </button>
              <label style={{ ...tileBtn, display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center" }}>
                + Add music
                <input
                  type="file"
                  accept="audio/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f || !duration) return;
                    pushHistory(project);
                    setProject({ ...project, music: [...project.music, { id: `m_${Date.now()}`, name: f.name, url: URL.createObjectURL(f), start: 0, end: duration }] });
                    setStatus("Music added");
                  }}
                  style={{ display: "none" }}
                />
              </label>
              <button
                onClick={() => {
                  if (!duration) return;
                  pushHistory(project);
                  setProject({
                    ...project,
                    overlays: [...project.overlays, { id: `ov_${Date.now()}`, assetId: selectedMemeId, start: currentTime, end: Math.min(duration, currentTime + 1.5), x: 0.5, y: 0.5, scale: 1, rotation: 0, mode: "audio-only", chromaKey: false }],
                  });
                  setStatus("SFX added");
                }}
                style={tileBtn}
              >
                + Add SFX
              </button>
              <button onClick={() => setProject({ ...project, look: { ...project.look, enhanceVoice: !project.look.enhanceVoice } })} style={tileBtn}>
                {project.look.enhanceVoice ? "Mic ON" : "Clean mic"}
              </button>
                            <button onClick={syncVideoToBeats} style={{ ...tileBtn, background: "#ffb300", color: "#000", fontWeight: 700 }}>
                Beat Sync
              </button>
            </div>
            <select value={selectedMemeId} onChange={(e) => setSelectedMemeId(e.target.value)} style={pillInput}>
              {memeLib.map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
          </div>
        )}

        {tab === "Text" && (
          <div className="en-panel" style={{ display: "flex", flexDirection: "column", gap: 12, padding: "0 16px" }}>
            <div style={{ display: "flex", gap: 10, overflowX: "auto" }}>
              {[
                { label: "TEXT", color: "#ffffff", font: "impact" as FontStyle },
                { label: "TEXT", color: "#ffe27a", font: "impact" as FontStyle },
                { label: "TEXT", color: "#ff8ac4", font: "neon" as FontStyle },
                { label: "TEXT", color: "#7de08a", font: "modern" as FontStyle },
              ].map((st, idx) => (
                <button
                  key={idx}
                  onClick={() => { setCapColor(st.color); setCapFont(st.font); }}
                  style={{ ...tileBtn, color: st.color, fontWeight: 700, border: capColor === st.color ? "2px solid #ffb300" : "none" }}
                >
                  {st.label}
                </button>
              ))}
                <button
                onClick={() => runAiEdit("Listen to the spoken audio and generate accurate timed word-by-word subtitles")}
                style={{ ...tileBtn, background: "#ffb300", color: "#000", fontWeight: 700 }}
              >
                Auto Subs
              </button>
                          <button onClick={() => applyKeyframeMotion("fly-up")} style={tileBtn}>Fly Up</button>
            <button onClick={() => applyKeyframeMotion("zoom-in")} style={tileBtn}>Zoom Pop</button>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <input
                value={capText}
                onChange={(e) => setCapText(e.target.value)}
                placeholder="Type text on video…"
                style={{ ...pillInput, flex: 1 }}
              />
              <button
                onClick={() => {
                  if (!capText.trim() || !duration) return;
                  pushHistory(project);
                  setProject({
                    ...project,
                    captions: [...project.captions, { id: `c_${Date.now()}`, text: capText.trim(), start: currentTime, end: Math.min(duration, currentTime + 4), x: 0.5, y: 0.5, scale: 1, rotation: 0, font: capFont, color: capColor, bgColor: "#000000", anim: "pop" }],
                  });
                  setCapText("");
                }}
                style={{ border: 0, borderRadius: 24, background: "#ffb300", color: "#000", fontWeight: 700, padding: "0 18px", cursor: "pointer" }}
              >
                Add
              </button>
            </div>
          </div>
        )}

        {tab === "Adjust" && (
          <div className="en-panel" style={{ display: "flex", flexDirection: "column", gap: 14, padding: "0 16px" }}>
            <div style={{ display: "flex", gap: 10, overflowX: "auto" }}>
              {[
                { label: "Brightness", key: "brightness" as const },
                { label: "Contrast", key: "contrast" as const },
                { label: "Saturate", key: "saturate" as const },
                { label: "Zoom", key: "zoom" as const },
              ].map((item) => (
                <button
                  key={item.key}
                  onClick={() => setAdjustKey(item.key)}
                  style={{ ...tileBtn, borderRadius: 38, border: adjustKey === item.key ? "2px solid #ffb300" : "none" }}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <input
              type="range"
              min={adjustKey === "zoom" ? 1 : 50}
              max={adjustKey === "zoom" ? 2 : 160}
              step={adjustKey === "zoom" ? 0.05 : 2}
              value={project.look[adjustKey]}
              onChange={(e) => setProject({ ...project, look: { ...project.look, [adjustKey]: Number(e.target.value) } })}
              style={{ margin: "0 20px", accentColor: "#ffb300" }}
            />
          </div>
        )}

        {tab === "Filter" && (
          <div className="en-panel" style={{ display: "flex", flexDirection: "column", gap: 14, padding: "0 16px" }}>
            <div style={{ display: "flex", gap: 10, overflowX: "auto" }}>
              {FILTERS.map((f) => (
                <button
                  key={f.name}
                  onClick={() => setProject({ ...project, look: { ...project.look, brightness: f.b, contrast: f.c, saturate: f.s } })}
                  style={{ ...tileBtn, background: f.bg }}
                >
                  {f.name}
                </button>
              ))}
            </div>
          </div>
        )}

        {tab === "Frame" && (
          <div className="en-panel" style={{ display: "flex", flexDirection: "column", gap: 14, padding: "0 16px" }}>
            <div style={{ display: "flex", gap: 10, overflowX: "auto" }}>
              {(["original", "1:1", "16:9", "9:16"] as const).map((shape) => (
                <button
                  key={shape}
                  onClick={() => setProject({ ...project, look: { ...project.look, shape } })}
                  style={{ ...tileBtn, width: 68, height: 68, border: project.look.shape === shape ? "2px solid #ffb300" : "none" }}
                >
                  {shape}
                </button>
              ))}
                          <button
              onClick={() => {
                pushHistory(project);
                setProject({ ...project, look: { ...project.look, removeBg: !project.look.removeBg, bgFill: "#0f172a" } });
                setStatus(!project.look.removeBg ? "AI Background Removal ON" : "Background restored");
              }}
              style={{ ...tileBtn, background: project.look.removeBg ? "#ffb300" : "#333", color: project.look.removeBg ? "#000" : "#fff", fontWeight: 700 }}
            >
              {project.look.removeBg ? "BG Off ✓" : "Remove BG"}
            </button>
            </div>
          </div>
        )}
                {tab === "AI" && (
          <div className="en-panel" style={{ display: "flex", flexDirection: "column", gap: 12, padding: "0 16px" }}>
                        <div style={{ display: "flex", gap: 10, overflowX: "auto" }}>
              <button onClick={() => runAiEdit("Make a viral 9:16 Short")} style={tileBtn}>Make a Short</button>
              <button onClick={() => runAiEdit("Add viral captions")} style={tileBtn}>Add captions</button>
              <button onClick={() => runAiEdit("Do everything to make this viral")} style={tileBtn}>Full Viral</button>
              <button onClick={() => trackAndApply("blur")} style={tileBtn}>Track Blur</button>
              <button onClick={() => trackAndApply("crosshair")} style={tileBtn}>Track Target</button>
              <button onClick={() => trackAndApply("spotlight")} style={tileBtn}>Spotlight</button>
              <label style={{ ...tileBtn, display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center", border: refFrames.length ? "2px solid #ffb300" : "none" }}>
                {refFrames.length ? "Ref Ready ✓" : "+ Style Ref"}
                <input
                  type="file"
                  accept="video/*"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    setStatus("Scanning reference style...");
                    const rv = document.createElement("video");
                    rv.src = URL.createObjectURL(f);
                    rv.muted = true;
                    rv.playsInline = true;
                    await new Promise<void>((r) => (rv.onloadedmetadata = () => r()));
                    const rd = rv.duration || 5;
                    const c = document.createElement("canvas");
                    c.width = 160;
                    c.height = 90;
                    const ctx = c.getContext("2d");
                    const list: Array<{ time: number; dataUrl: string }> = [];
                    for (let i = 0; i < 6; i++) {
                      const t = Math.min(rd - 0.05, (i + 0.5) * (rd / 6));
                      rv.currentTime = t;
                      await new Promise<void>((r) => { rv.onseeked = () => r(); setTimeout(r, 250); });
                      ctx?.drawImage(rv, 0, 0, c.width, c.height);
                      list.push({ time: t, dataUrl: c.toDataURL("image/jpeg", 0.6) });
                    }
                    setRefFrames(list);
                    setStatus("Reference loaded! Tap 'Clone Style' or type prompt");
                  }}
                  style={{ display: "none" }}
                />
              </label>
              {refFrames.length > 0 && (
                <button onClick={() => runAiEdit("Edit my first video in the exact same style as the reference video")} style={{ ...tileBtn, background: "#ffb300", color: "#000", fontWeight: 700 }}>
                  Clone Style
                </button>
              )}
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <input
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="Type your edit…"
                style={{ ...pillInput, flex: 1 }}
              />
              <button
                onClick={() => runAiEdit()}
                disabled={aiLoading}
                style={{ border: 0, borderRadius: 24, background: "#ffb300", color: "#000", fontWeight: 700, padding: "0 18px", cursor: "pointer" }}
              >
                {aiLoading ? "..." : "Go"}
              </button>
            </div>
          </div>
        )}

        {/* Bottom 7 Native Tabs */}
        <div style={{ display: "flex", justifyContent: "space-around", overflowX: "auto", borderTop: "1px solid #2b2b2b" }}>
          {[
            { id: "Trim" as const, icon: <Scissors size={20} /> },
            { id: "Music" as const, icon: <Music size={20} /> },
            { id: "Text" as const, icon: <Type size={20} /> },
            { id: "Adjust" as const, icon: <Sliders size={20} /> },
            { id: "Filter" as const, icon: <Palette size={20} /> },
            { id: "Frame" as const, icon: <Maximize2 size={20} /> },
            { id: "AI" as const, icon: <Sparkles size={20} /> },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              style={{
                flex: "none",
                border: 0,
                background: "none",
                width: 54,
                height: 56,
                fontSize: 12,
                fontWeight: 600,
                color: tab === item.id ? "#ffb300" : "#aaa",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: 4,
                cursor: "pointer",
              }}
            >
              {item.icon}
              {item.id}
            </button>
          ))}
        </div>
      </div>

      <video
        ref={videoRef}
        onLoadedMetadata={onVideoLoaded}
        onEnded={stopPlayback}
        onSeeking={() => { if (recorderRef.current?.state === "recording") recorderRef.current.pause(); }}
        onSeeked={() => { if (recorderRef.current?.state === "paused") recorderRef.current.resume(); }}
        playsInline
        style={{ position: "fixed", width: 2, height: 2, opacity: 0.001, pointerEvents: "none" }}
      />
      <audio ref={musicRef} loop style={{ display: "none" }} />
    </div>
  );
}

const tileBtn: React.CSSProperties = {
  flex: "none",
  border: 0,
  color: "#fff",
  fontSize: 13,
  width: 76,
  height: 76,
  borderRadius: 10,
  background: "#333",
  cursor: "pointer",
  padding: 6,
};

const pillInput: React.CSSProperties = {
  height: 46,
  border: 0,
  borderRadius: 24,
  background: "#333",
  color: "#fff",
  padding: "0 18px",
  fontSize: 15,
};


        

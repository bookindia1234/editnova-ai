"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Scissors, Trash2, Sparkles, Play, Pause, Undo2, Redo2, Download,
  Upload, Mic, Type, Music, Film, Lock
} from "lucide-react";

type Segment = [number, number];
type Caption = { id: string; text: string; start: number; end: number; pos: "top" | "middle" | "bottom"; color: string };
type MemeAsset = { id: string; name: string; kind: "video" | "audio"; url: string };
type OverlayItem = { id: string; assetId: string; start: number; mode: "corner" | "center" | "fullscreen" | "audio-only"; chromaKey: boolean };

type LookState = {
  shape: "original" | "9:16" | "1:1" | "16:9";
  speed: number;
  voiceVol: number;
  musicVol: number;
  brightness: number;
  contrast: number;
  saturate: number;
  zoom: number;
  fade: number;
  enhanceVoice: boolean;
};

type ProjectState = {
  look: LookState;
  segs: Segment[];
  captions: Caption[];
  overlays: OverlayItem[];
};

const DEFAULT_LOOK: LookState = {
  shape: "original",
  speed: 1,
  voiceVol: 1,
  musicVol: 0.25,
  brightness: 100,
  contrast: 100,
  saturate: 100,
  zoom: 1,
  fade: 0,
  enhanceVoice: false,
};

export default function EditNovaStudio() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const musicRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayElsRef = useRef<Record<string, HTMLVideoElement | HTMLAudioElement>>({});

  const acRef = useRef<AudioContext | null>(null);
  const destRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const voiceGainRef = useRef<GainNode | null>(null);
  const musicGainRef = useRef<GainNode | null>(null);
  const compressorRef = useRef<DynamicsCompressorNode | null>(null);

  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoName, setVideoName] = useState<string>("");
  const [duration, setDuration] = useState<number>(0);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [selectedSeg, setSelectedSeg] = useState<number>(-1);
  const [timelineZoom, setTimelineZoom] = useState<number>(1);
  const [thumbs, setThumbs] = useState<string[]>([]);
    const memeInputRef = useRef<HTMLInputElement | null>(null);
  const musicInputRef = useRef<HTMLInputElement | null>(null);
  const capInputRef = useRef<HTMLInputElement | null>(null);
  const [musicOffset, setMusicOffset] = useState<number>(0);
  const [statusMsg, setStatusMsg] = useState<string>("Upload a short clip or a 2-hour YouTube video to begin.");
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportUrl, setExportUrl] = useState<string | null>(null);

  const [freeUsed, setFreeUsed] = useState<boolean>(false);
  const [showPaywall, setShowPaywall] = useState<boolean>(false);

  const [project, setProject] = useState<ProjectState>({
    look: { ...DEFAULT_LOOK },
    segs: [],
    captions: [],
    overlays: [],
  });
  const [past, setPast] = useState<string[]>([]);
  const [future, setFuture] = useState<string[]>([]);

  const [memeLib, setMemeLib] = useState<MemeAsset[]>([]);
  const [selectedMemeId, setSelectedMemeId] = useState<string>("");
  const [memeMode, setMemeMode] = useState<"corner" | "center" | "fullscreen" | "audio-only">("corner");
  const [memeChroma, setMemeChroma] = useState<boolean>(false);

  const [capText, setCapText] = useState("");
  const [capPos, setCapPos] = useState<"top" | "middle" | "bottom">("bottom");
  const [capColor, setCapColor] = useState("#ffffff");
  const [capDur, setCapDur] = useState<number>(4);

  const [aiPrompt, setAiPrompt] = useState("");
  const [aiLoading, setAiLoading] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem("editnova_free_exported") === "true") {
        setFreeUsed(true);
      }
    } catch {}
  }, []);

  const saveHistory = (curr: ProjectState) => {
    setPast((p) => [...p.slice(-25), JSON.stringify(curr)]);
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
    if (!acRef.current && videoRef.current && musicRef.current) {
      const ac = new AudioContext();
      const dest = ac.createMediaStreamDestination();

      const vSrc = ac.createMediaElementSource(videoRef.current);
      const comp = ac.createDynamicsCompressor();
      comp.threshold.value = -24;
      comp.knee.value = 30;
      comp.ratio.value = 12;
      comp.attack.value = 0.003;
      comp.release.value = 0.25;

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

      Object.values(overlayElsRef.current).forEach(wireOverlayAudio);
    }
    acRef.current?.resume();
  };

  const wireOverlayAudio = (el: HTMLVideoElement | HTMLAudioElement) => {
    if (!acRef.current || !destRef.current || (el as any)._wired) return;
    const src = acRef.current.createMediaElementSource(el);
    src.connect(acRef.current.destination);
    src.connect(destRef.current);
    (el as any)._wired = true;
  };

  useEffect(() => {
    if (voiceGainRef.current) voiceGainRef.current.gain.value = project.look.voiceVol;
    if (musicGainRef.current) musicGainRef.current.gain.value = project.look.musicVol;
    if (compressorRef.current) {
      compressorRef.current.ratio.value = project.look.enhanceVoice ? 12 : 1;
    }
    if (videoRef.current) videoRef.current.playbackRate = project.look.speed;
  }, [project.look]);
  useEffect(() => {
    let rafId: number;
    const offCanvas = document.createElement("canvas");
    const offCtx = offCanvas.getContext("2d", { willReadFrequently: true });

    const render = () => {
      const v = videoRef.current;
      const c = canvasRef.current;
      if (v && c) {
        const ctx = c.getContext("2d");
        const L = project.look;

        let targetW = v.videoWidth || 1280;
        let targetH = v.videoHeight || 720;
        if (L.shape !== "original") {
          const map: Record<string, { w: number; h: number }> = {
  "9:16": { w: 720, h: 1280 },
  "1:1": { w: 1080, h: 1080 },
  "16:9": { w: 1920, h: 1080 },
};
targetW = map[L.shape].w;
targetH = map[L.shape].h;
        }
                const dpr = Math.min(2, typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1);
        const scaleCap = Math.min(dpr, 2160 / Math.max(targetW, targetH));
        targetW = Math.round((targetW * scaleCap) / 2) * 2;
        targetH = Math.round((targetH * scaleCap) / 2) * 2;
        
        if (c.width !== targetW || c.height !== targetH) {
          c.width = targetW;
          c.height = targetH;
        }

        const t = v.currentTime;
        setCurrentTime(t);

        if (!v.paused && !v.seeking && project.segs.length > 0) {
          const inSeg = project.segs.some(([a, b]) => t >= a - 0.05 && t < b);
          if (!inSeg) {
            const nextSeg = project.segs.find(([a]) => a > t);
            if (nextSeg) {
              v.currentTime = nextSeg[0];
            } else {
              stopPlayback();
            }
          }
        }

        if (ctx && !v.seeking) {
          ctx.fillStyle = "#000000";
          ctx.fillRect(0, 0, targetW, targetH);

          if (v.videoWidth) {
            const cover = Math.max(targetW / v.videoWidth, targetH / v.videoHeight) * L.zoom;
            const dw = v.videoWidth * cover;
            const dh = v.videoHeight * cover;
            ctx.filter = `brightness(${L.brightness}%) contrast(${L.contrast}%) saturate(${L.saturate}%)`;
            ctx.drawImage(v, (targetW - dw) / 2, (targetH - dh) / 2, dw, dh);
            ctx.filter = "none";
          }

          for (const ov of project.overlays) {
            const el = overlayElsRef.current[ov.assetId];
            if (!el) continue;
            const offset = (t - ov.start) / L.speed;
            const active = offset >= 0 && (!el.duration || offset < el.duration);

            if (active && !v.paused) {
              if (el.paused) {
                el.currentTime = offset;
                el.play().catch(() => {});
              }
            } else if (!el.paused) {
              el.pause();
            }

            if (active && "videoWidth" in el && el.videoWidth && ov.mode !== "audio-only") {
              const vw = el.videoWidth;
              const vh = el.videoHeight;
              const scale =
                ov.mode === "fullscreen"
                  ? Math.min(targetW / vw, targetH / vh)
                  : ov.mode === "center"
                  ? (targetW * 0.65) / vw
                  : (targetW * 0.38) / vw;
              const w = vw * scale;
              const h = vh * scale;
              const dx = ov.mode === "corner" ? targetW - w - 24 : (targetW - w) / 2;
              const dy = ov.mode === "corner" ? 24 : (targetH - h) / 2;

              if (ov.chromaKey && offCtx) {
                offCanvas.width = vw;
                offCanvas.height = vh;
                offCtx.drawImage(el, 0, 0, vw, vh);
                const frame = offCtx.getImageData(0, 0, vw, vh);
                const d = frame.data;
                for (let i = 0; i < d.length; i += 4) {
                  if (d[i + 1] > 110 && d[i] < 100 && d[i + 2] < 100) d[i + 3] = 0;
                }
                offCtx.putImageData(frame, 0, 0);
                ctx.drawImage(offCanvas, dx, dy, w, h);
              } else {
                ctx.drawImage(el, dx, dy, w, h);
              }
            }
          }

          const fontSize = Math.round(Math.min(targetW, targetH) * 0.065);
          ctx.font = `800 ${fontSize}px system-ui, sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.lineJoin = "round";
          ctx.lineWidth = Math.max(4, fontSize / 5);
          ctx.strokeStyle = "#000000";

          for (const cap of project.captions) {
            if (t >= cap.start && t <= cap.end) {
              const y = targetH * (cap.pos === "top" ? 0.14 : cap.pos === "middle" ? 0.5 : 0.85);
              ctx.fillStyle = cap.color;
              ctx.strokeText(cap.text, targetW / 2, y, targetW * 0.9);
              ctx.fillText(cap.text, targetW / 2, y, targetW * 0.9);
            }
          }

          if (L.fade > 0 && project.segs.length > 0) {
            const firstStart = project.segs[0][0];
            const lastEnd = project.segs[project.segs.length - 1][1];
            const alpha = Math.min(1, (t - firstStart) / L.fade, (lastEnd - t) / L.fade);
            if (alpha < 1) {
              ctx.fillStyle = `rgba(0,0,0,${1 - Math.max(0, alpha)})`;
              ctx.fillRect(0, 0, targetW, targetH);
            }
          }
        }
      }
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [project]);

  const stopPlayback = () => {
    videoRef.current?.pause();
    musicRef.current?.pause();
    Object.values(overlayElsRef.current).forEach((el) => el.pause());
    setIsPlaying(false);
  };

  const togglePlay = async () => {
    const v = videoRef.current;
    if (!v || !project.segs.length) return setStatusMsg("Upload a video first.");
    if (!v.paused) {
      stopPlayback();
      return;
    }
    initAudio();
    if (v.currentTime >= project.segs[project.segs.length - 1][1] - 0.1) {
      v.currentTime = project.segs[0][0];
    }
    if (musicRef.current?.src) musicRef.current.play().catch(() => {});
    await v.play();
    setIsPlaying(true);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (["INPUT", "TEXTAREA", "SELECT"].includes((e.target as HTMLElement)?.tagName)) return;
      if (e.code === "Space") {
        e.preventDefault();
        togglePlay();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        splitAtPlayhead();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  const handleVideoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f || !videoRef.current) return;
    if (freeUsed) {
      setShowPaywall(true);
      return;
    }
    stopPlayback();
    setExportUrl(null);
    setVideoFile(f);
    setVideoName(f.name);
    videoRef.current.src = URL.createObjectURL(f);
  };

      const onVideoLoaded = async () => {
    const v = videoRef.current;
    if (!v) return;
    const d = isFinite(v.duration) ? v.duration : 0;
    setDuration(d);
    setProject({
      look: { ...DEFAULT_LOOK },
      segs: [[0, d]],
      captions: [],
      overlays: [],
    });
    setPast([]);
    setFuture([]);
    setSelectedSeg(-1);
    setStatusMsg(`Loaded "${videoName}" (${formatTime(d)}). Generating timeline...`);

    try {
      const c = document.createElement("canvas");
      c.width = 120;
      c.height = 68;
      const ctx = c.getContext("2d");
      const list: string[] = [];
      const count = 8;
      for (let i = 0; i < count; i++) {
        v.currentTime = Math.min(d - 0.05, (i + 0.5) * (d / count));
        await new Promise<void>((resolve) => {
          const done = () => resolve();
          v.addEventListener("seeked", done, { once: true });
          setTimeout(done, 400);
        });
        ctx?.drawImage(v, 0, 0, c.width, c.height);
        list.push(c.toDataURL("image/jpeg", 0.65));
      }
      setThumbs(list);
    } catch {}

    v.currentTime = 0.01;
    setStatusMsg(`Loaded "${videoName}" (${formatTime(d)}). Ready to edit!`);
  };
  const cutRange = (segs: Segment[], a: number, b: number): Segment[] =>
    segs.flatMap(([s, e]) =>
      b <= s || a >= e ? [[s, e]] : ([[s, a], [b, e]].filter(([p, q]) => q - p > 0.05) as Segment[])
    );
  
  const splitAtPlayhead = () => {
    const t = videoRef.current?.currentTime || 0;
    const idx = project.segs.findIndex(([a, b]) => t > a + 0.1 && t < b - 0.1);
    if (idx < 0) return setStatusMsg("Move playhead inside a clip to split.");
    saveHistory(project);
    const [a, b] = project.segs[idx];
    const nextSegs = [...project.segs];
    nextSegs.splice(idx, 1, [a, t], [t, b]);
    setProject({ ...project, segs: nextSegs });
    setSelectedSeg(idx + 1);
  };

  const deleteSelected = () => {
    if (selectedSeg < 0 || project.segs.length < 2) {
      return setStatusMsg("Split a clip first, then tap a section to delete it.");
    }
    saveHistory(project);
    const nextSegs = project.segs.filter((_, i) => i !== selectedSeg);
    setProject({ ...project, segs: nextSegs });
    setSelectedSeg(-1);
  };

  const removeSilences = async () => {
    if (!videoFile) return setStatusMsg("Upload a video first.");
    const isMobile = /Android|iPhone|iPad/i.test(navigator.userAgent);
const maxBytes = (isMobile ? 120 : 450) * 1024 * 1024;
if (videoFile.size > maxBytes) {
  return setStatusMsg(`File exceeds ${isMobile ? "120MB" : "450MB"} phone RAM limit. Use Split or AI cuts for large files.`);
}
    setStatusMsg("Analyzing audio waveform for silent pauses...");
    try {
      const ac = new AudioContext();
      const buf = await ac.decodeAudioData(await videoFile.arrayBuffer());
      const data = buf.getChannelData(0);
      const step = Math.round(buf.sampleRate * 0.05);
      const rms: number[] = [];
      ac.close();

      for (let i = 0; i < data.length; i += step) {
        let sum = 0;
        let j = i;
        for (; j < i + step && j < data.length; j++) sum += data[j] * data[j];
        rms.push(Math.sqrt(sum / (j - i)));
      }
      const peak = rms.reduce((m, v) => Math.max(m, v), 0);
      const thresh = Math.max(0.008, peak * 0.08);
      const gaps: Segment[] = [];
      let start: number | null = null;

      [...rms, 1].forEach((val, idx) => {
        if (val < thresh) {
          if (start === null) start = idx;
        } else if (start !== null) {
          if ((idx - start) * 0.05 > 0.6) {
            gaps.push([start * 0.05 + 0.12, idx * 0.05 - 0.12]);
          }
          start = null;
        }
      });

      if (!gaps.length) return setStatusMsg("No awkward pauses found!");
      saveHistory(project);
      let updatedSegs = [...project.segs];
      gaps.forEach(([a, b]) => {
        updatedSegs = cutRange(updatedSegs, a, b);
      });
      setProject({ ...project, segs: updatedSegs });
      setStatusMsg(`Removed ${gaps.length} silent pause(s)!`);
    } catch {
      setStatusMsg("Could not decode audio stream in this browser.");
    }
  };

  const handleMemeUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const added: MemeAsset[] = files.map((f, idx) => {
      const id = `meme_${Date.now()}_${idx}`;
      const kind = f.type.startsWith("audio") ? "audio" : "video";
      const url = URL.createObjectURL(f);
      const el = document.createElement(kind);
      el.src = url;
      el.preload = "auto";
      if (el instanceof HTMLVideoElement) el.playsInline = true;
      overlayElsRef.current[id] = el;
      wireOverlayAudio(el);
      return { id, name: f.name.replace(/\.\w+$/, ""), kind, url };
    });
    setMemeLib((prev) => {
      const next = [...prev, ...added];
      if (!selectedMemeId && next[0]) setSelectedMemeId(next[0].id);
      return next;
    });
    setStatusMsg(`Added ${added.length} meme/audio clip(s) to your studio library.`);
  };

  const addOverlayAtPlayhead = () => {
    if (!duration || !selectedMemeId) return setStatusMsg("Upload a video and select a meme clip first.");
    saveHistory(project);
    const t = videoRef.current?.currentTime || 0;
    setProject({
      ...project,
      overlays: [
        ...project.overlays,
        { id: `ov_${Date.now()}`, assetId: selectedMemeId, start: t, mode: memeMode, chromaKey: memeChroma },
      ],
    });
  };

  const addCaptionAtPlayhead = () => {
    if (!duration || !capText.trim()) return setStatusMsg("Type a caption first.");
    saveHistory(project);
    const t = videoRef.current?.currentTime || 0;
    setProject({
      ...project,
      captions: [
        ...project.captions,
        {
          id: `cap_${Date.now()}`,
          text: capText.trim(),
          start: capDur > 900 ? 0 : t,
          end: capDur > 900 ? duration : Math.min(duration, t + capDur),
          pos: capPos,
          color: capColor,
        },
      ],
    });
    setCapText("");
  };

  const runAiDirector = async () => {
    if (!aiPrompt.trim() || !duration) return setStatusMsg("Upload a video and enter your AI edit instruction.");
    if (freeUsed) {
      setShowPaywall(true);
      return;
    }
    setAiLoading(true);
    setStatusMsg("AI Director is planning your edit...");
    try {
      const res = await fetch("/api/ai-edit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: aiPrompt,
          duration,
          state: project,
          memeLibrary: memeLib.map(({ id, name, kind }) => ({ id, name, kind })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "AI request failed");

      saveHistory(project);
      let nextSegs = [...project.segs];
      if (Array.isArray(data.cuts)) {
        data.cuts.forEach(([a, b]: [number, number]) => {
          nextSegs = cutRange(nextSegs, Number(a), Number(b));
        });
      }

      const nextLook = { ...project.look, ...(data.look || {}) };
      if (typeof data.enhanceVoice === "boolean") nextLook.enhanceVoice = data.enhanceVoice;

      const nextCaptions = Array.isArray(data.captions)
        ? data.captions.map((c: any, idx: number) => ({
            id: `aicap_${Date.now()}_${idx}`,
            text: String(c.text || ""),
            start: Number(c.start || 0),
            end: Number(c.end || duration),
            pos: ["top", "middle", "bottom"].includes(c.pos) ? c.pos : "bottom",
            color: c.color || "#ffffff",
          }))
        : project.captions;

      const nextOverlays = Array.isArray(data.overlays)
        ? data.overlays
            .filter((o: any) => overlayElsRef.current[o.assetId])
            .map((o: any, idx: number) => ({
              id: `aiov_${Date.now()}_${idx}`,
              assetId: o.assetId,
              start: Number(o.start || 0),
              mode: o.mode || "corner",
              chromaKey: Boolean(o.chromaKey),
            }))
        : project.overlays;

      setProject({ look: nextLook, segs: nextSegs, captions: nextCaptions, overlays: nextOverlays });
      if (data.removeSilences) await removeSilences();
      setStatusMsg(data.note || "AI edit applied!");
    } catch (err: any) {
      setStatusMsg(err.message || "AI Director error.");
    } finally {
      setAiLoading(false);
    }
  };

  const exportVideo = async () => {
    const c = canvasRef.current;
    const v = videoRef.current;
    if (!c || !v || !project.segs.length || isExporting) return;
    if (freeUsed) {
      setShowPaywall(true);
      return;
    }

    initAudio();
    stopPlayback();
    setIsExporting(true);
    setExportUrl(null);
    setStatusMsg("Rendering your video... Keep this tab open.");

    v.currentTime = project.segs[0][0];
    if (musicRef.current) musicRef.current.currentTime = 0;
    await new Promise((r) => setTimeout(r, 400));

    const mime = ["video/mp4", "video/webm"].find((t) => MediaRecorder.isTypeSupported(t)) || "";
    const stream = new MediaStream([
      ...c.captureStream(30).getTracks(),
      ...(destRef.current ? destRef.current.stream.getTracks() : []),
    ]);
    const chunks: BlobPart[] = [];
    const recorder = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: 8_000_000 });

    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: recorder.mimeType });
      const url = URL.createObjectURL(blob);
      setExportUrl(url);
      setIsExporting(false);
      setFreeUsed(true);
      try {
        localStorage.setItem("editnova_free_exported", "true");
      } catch {}
      setStatusMsg("Export complete! Download your watermark-free video below.");
    };

      recorder.start();
  await v.play();
  setIsPlaying(true);

  const watchEnd = setInterval(() => {
    const lastEnd = project.segs[project.segs.length - 1]?.[1] || duration;
    if (v.ended || (v.paused && v.currentTime >= lastEnd - 0.15)) {
      clearInterval(watchEnd);
      if (recorder.state !== "inactive") recorder.stop();
    }
  }, 250);
};

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s.toString().padStart(2, "0")}`;
  };
  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "14px 20px", borderBottom: "1px solid #1e293b", background: "#0b0f19" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ background: "linear-gradient(135deg, #f59e0b, #ef4444)", padding: "6px 10px", borderRadius: 10, fontWeight: 800, color: "#000" }}>
            EN
          </span>
          <strong style={{ fontSize: 18 }}>EditNova AI</strong>
          <span style={{ fontSize: 11, background: "#1e293b", padding: "3px 8px", borderRadius: 99, color: "#94a3b8" }}>
            {freeUsed ? "Trial Used" : "1 Free Video Included"}
          </span>
        </div>
        <button
          onClick={() => setShowPaywall(true)}
          style={{ background: "#f59e0b", color: "#000", border: 0, borderRadius: 99, padding: "8px 16px", fontWeight: 700, cursor: "pointer" }}
        >
          Upgrade Pro • ₹299/mo
        </button>
      </header>

      <main style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 18, padding: 18, maxWidth: 1400, width: "100%", margin: "0 auto" }}>
        <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", gap: 10, alignItems: "center", background: "#111827", padding: 12, borderRadius: 14, border: "1px solid #1f2937" }}>
            <Upload size={18} color="#f59e0b" />
            <input type="file" accept="video/*" onChange={handleVideoUpload} style={{ color: "#e2e8f0", fontSize: 13 }} />
          </div>

          <div style={{ background: "#000", borderRadius: 16, overflow: "hidden", border: "1px solid #1f2937", display: "flex", justifyContent: "center" }}>
            <canvas ref={canvasRef} style={{ maxHeight: "48vh", maxWidth: "100%", objectFit: "contain" }} />
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
            <button onClick={togglePlay} style={btnStyle("#1e293b", "#fff")}>
              {isPlaying ? <Pause size={16} /> : <Play size={16} />} {isPlaying ? "Pause" : "Play"}
            </button>
            <button onClick={undo} disabled={!past.length} style={btnStyle("#1e293b", "#cbd5e1")}>
              <Undo2 size={16} />
            </button>
            <button onClick={redo} disabled={!future.length} style={btnStyle("#1e293b", "#cbd5e1")}>
              <Redo2 size={16} />
            </button>
            <button onClick={exportVideo} disabled={isExporting} style={btnStyle("#f59e0b", "#000")}>
              <Download size={16} /> {isExporting ? "Exporting..." : "Export Video"}
            </button>
            {exportUrl && (
  <a href={exportUrl} download={`editnova_${Date.now()}.webm`} style={{ ...btnStyle("#10b981", "#000"), textDecoration: "none" }}>
    Save Video
      </a>
    )}
          </div>

          <div style={{ fontSize: 13, color: "#fbbf24", minHeight: 20 }}>{statusMsg}</div>

                                      <div style={{ background: "#111827", padding: 12, borderRadius: 14, border: "1px solid #1f2937" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12, color: "#94a3b8", marginBottom: 8 }}>
              <span>Timeline ({formatTime(currentTime)} / {formatTime(duration)})</span>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <button
                  onClick={() => setTimelineZoom((z) => Math.max(1, +(z - 0.5).toFixed(1)))}
                  style={{ background: "#1e293b", color: "#fff", border: 0, borderRadius: 6, padding: "2px 8px", fontWeight: 700 }}
                >
                  −
                </button>
                <span style={{ minWidth: 38, textAlign: "center" }}>{Math.round(timelineZoom * 100)}%</span>
                <button
                  onClick={() => setTimelineZoom((z) => Math.min(8, +(z + 0.5).toFixed(1)))}
                  style={{ background: "#1e293b", color: "#fff", border: 0, borderRadius: 6, padding: "2px 8px", fontWeight: 700 }}
                >
                  +
                </button>
              </div>
            </div>

            <div style={{ overflowX: "auto", paddingBottom: 6 }}>
              <div
                onPointerDown={(e) => {
                  if (!duration || !videoRef.current) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const t = Math.max(0, Math.min(duration, ((e.clientX - rect.left) / rect.width) * duration));
                  videoRef.current.currentTime = t;
                  setCurrentTime(t);
                  setSelectedSeg(project.segs.findIndex(([a, b]) => t >= a && t <= b));
                }}
                onPointerMove={(e) => {
                  if (e.buttons === 0 || !duration || !videoRef.current) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const t = Math.max(0, Math.min(duration, ((e.clientX - rect.left) / rect.width) * duration));
                  videoRef.current.currentTime = t;
                  setCurrentTime(t);
                }}
                style={{
                  position: "relative",
                  height: 168,
                  width: `${timelineZoom * 100}%`,
                  background: "#090d16",
                  borderRadius: 10,
                  cursor: "ew-resize",
                  touchAction: "pan-x",
                  border: "1px solid #1e293b",
                }}
              >
                <div style={{ position: "absolute", top: 8, left: 0, right: 0, height: 48, background: "#0f172a" }}>
                  {project.segs.map(([a, b], idx) => (
                    <div
                      key={idx}
                      style={{
                        position: "absolute",
                        top: 0,
                        height: 48,
                        left: `${(a / (duration || 1)) * 100}%`,
                        width: `${((b - a) / (duration || 1)) * 100}%`,
                        background: "#1e293b",
                        border: idx === selectedSeg ? "2px solid #f59e0b" : "1px solid #475569",
                        borderRadius: 6,
                        overflow: "hidden",
                        display: "flex",
                      }}
                    >
                      {thumbs.map((src, ti) => (
                        <img
                          key={ti}
                          src={src}
                          alt=""
                          style={{ width: `${100 / (thumbs.length || 1)}%`, height: "100%", objectFit: "cover" }}
                        />
                      ))}
                    </div>
                  ))}
                </div>

                <div
                  onClick={(e) => {
                    e.stopPropagation();
                    memeInputRef.current?.click();
                  }}
                  style={{ position: "absolute", top: 62, left: 0, right: 0, height: 28, background: "rgba(168,85,247,0.14)", borderRadius: 6, cursor: "pointer" }}
                >
                  <span style={{ position: "absolute", left: 8, top: 6, fontSize: 11, fontWeight: 600, color: "#c084fc" }}>
                    + Tap to Add Meme / SFX
                  </span>
                  {project.overlays.map((ov) => (
                    <div
                      key={ov.id}
                      onClick={(e) => e.stopPropagation()}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        e.currentTarget.setPointerCapture(e.pointerId);
                        (e.currentTarget as any)._startX = e.clientX;
                        (e.currentTarget as any)._origStart = ov.start;
                      }}
                      onPointerMove={(e) => {
                        if (e.buttons === 0 || !duration) return;
                        e.stopPropagation();
                        const parentW = e.currentTarget.parentElement?.getBoundingClientRect().width || 1;
                        const deltaSec = ((e.clientX - ((e.currentTarget as any)._startX || 0)) / parentW) * duration;
                        const nextStart = Math.max(0, Math.min(duration - 0.5, ((e.currentTarget as any)._origStart || 0) + deltaSec));
                        setProject((p) => ({
                          ...p,
                          overlays: p.overlays.map((item) => (item.id === ov.id ? { ...item, start: nextStart } : item)),
                        }));
                      }}
                      style={{
                        position: "absolute",
                        top: 2,
                        height: 24,
                        left: `${(ov.start / (duration || 1)) * 100}%`,
                        width: "14%",
                        minWidth: 54,
                        background: "#9333ea",
                        borderLeft: "4px solid #fff",
                        borderRight: "4px solid #fff",
                        color: "#fff",
                        fontSize: 10,
                        fontWeight: 700,
                        padding: "4px 6px",
                        borderRadius: 5,
                        overflow: "hidden",
                        whiteSpace: "nowrap",
                        cursor: "grab",
                        touchAction: "none",
                      }}
                    >
                      {memeLib.find((m) => m.id === ov.assetId)?.name || "Meme"}
                    </div>
                  ))}
                </div>
                <div
                  onClick={(e) => {
                    e.stopPropagation();
                    capInputRef.current?.focus();
                    capInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
                  }}
                  style={{ position: "absolute", top: 96, left: 0, right: 0, height: 28, background: "rgba(56,189,248,0.14)", borderRadius: 6, cursor: "pointer" }}
                >
                  <span style={{ position: "absolute", left: 8, top: 6, fontSize: 11, fontWeight: 600, color: "#38bdf8" }}>
                    + Tap to Add Text / Caption
                  </span>
                  {project.captions.map((c) => (
                    <div
                      key={c.id}
                      onClick={(e) => e.stopPropagation()}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        e.currentTarget.setPointerCapture(e.pointerId);
                        (e.currentTarget as any)._startX = e.clientX;
                        (e.currentTarget as any)._origStart = c.start;
                        (e.currentTarget as any)._origEnd = c.end;
                      }}
                      onPointerMove={(e) => {
                        if (e.buttons === 0 || !duration) return;
                        e.stopPropagation();
                        const parentW = e.currentTarget.parentElement?.getBoundingClientRect().width || 1;
                        const deltaSec = ((e.clientX - ((e.currentTarget as any)._startX || 0)) / parentW) * duration;
                        const len = ((e.currentTarget as any)._origEnd || 2) - ((e.currentTarget as any)._origStart || 0);
                        const nextStart = Math.max(0, Math.min(duration - len, ((e.currentTarget as any)._origStart || 0) + deltaSec));
                        setProject((p) => ({
                          ...p,
                          captions: p.captions.map((item) =>
                            item.id === c.id ? { ...item, start: nextStart, end: nextStart + len } : item
                          ),
                        }));
                      }}
                      style={{
                        position: "absolute",
                        top: 2,
                        height: 24,
                        left: `${(c.start / (duration || 1)) * 100}%`,
                        width: `${Math.max(8, ((c.end - c.start) / (duration || 1)) * 100)}%`,
                        background: "#0284c7",
                        borderLeft: "4px solid #fff",
                        borderRight: "4px solid #fff",
                        color: "#fff",
                        fontSize: 10,
                        fontWeight: 700,
                        padding: "4px 6px",
                        borderRadius: 5,
                        overflow: "hidden",
                        whiteSpace: "nowrap",
                        cursor: "grab",
                        touchAction: "none",
                      }}
                    >
                      {c.text}
                    </div>
                  ))}
                </div>

                <div
                  onClick={(e) => {
                    e.stopPropagation();
                    musicInputRef.current?.click();
                  }}
                  style={{ position: "absolute", top: 130, left: 0, right: 0, height: 28, background: "rgba(16,185,129,0.14)", borderRadius: 6, cursor: "pointer" }}
                >
                  <span style={{ position: "absolute", left: 8, top: 6, fontSize: 11, fontWeight: 600, color: "#34d399" }}>
                    + Tap to Add Background Music
                  </span>
                  {musicRef.current?.src && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        e.currentTarget.setPointerCapture(e.pointerId);
                        (e.currentTarget as any)._startX = e.clientX;
                        (e.currentTarget as any)._origOff = musicOffset;
                      }}
                      onPointerMove={(e) => {
                        if (e.buttons === 0 || !duration) return;
                        e.stopPropagation();
                        const parentW = e.currentTarget.parentElement?.getBoundingClientRect().width || 1;
                        const deltaSec = ((e.clientX - ((e.currentTarget as any)._startX || 0)) / parentW) * duration;
                        setMusicOffset(Math.max(0, Math.min(duration - 1, ((e.currentTarget as any)._origOff || 0) + deltaSec)));
                      }}
                      style={{
                        position: "absolute",
                        top: 2,
                        height: 24,
                        left: `${(musicOffset / (duration || 1)) * 100}%`,
                        right: 0,
                        background: "#059669",
                        borderLeft: "4px solid #fff",
                        borderRight: "4px solid #fff",
                        color: "#fff",
                        fontSize: 10,
                        fontWeight: 700,
                        padding: "4px 8px",
                        borderRadius: 5,
                        cursor: "grab",
                        touchAction: "none",
                      }}
                    >
                      ♪ Background Music
                    </div>
                  )}
                </div>

                {duration > 0 && (
                  <div
                    style={{
                      position: "absolute",
                      top: 0,
                      bottom: 0,
                      width: 2,
                      background: "#ffffff",
                      boxShadow: "0 0 8px rgba(255,255,255,0.9)",
                      left: `${(currentTime / duration) * 100}%`,
                      pointerEvents: "none",
                    }}
                  >
                    <div style={{ position: "absolute", top: -2, left: -5, width: 12, height: 12, borderRadius: "50%", background: "#ffffff" }} />
                  </div>
                )}
              </div>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
              <button onClick={splitAtPlayhead} style={btnStyle("#1e293b", "#fff")}>
                <Scissors size={15} /> Split
              </button>
              <button onClick={deleteSelected} style={btnStyle("#1e293b", "#f87171")}>
                <Trash2 size={15} /> Delete Part
              </button>
              <button onClick={removeSilences} style={btnStyle("#1e293b", "#38bdf8")}>
                <Mic size={15} /> Remove Pauses
              </button>
            </div>
          </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
              <button onClick={splitAtPlayhead} style={btnStyle("#1e293b", "#fff")}>
                <Scissors size={15} /> Split
              </button>
              <button onClick={deleteSelected} style={btnStyle("#1e293b", "#f87171")}>
                <Trash2 size={15} /> Delete Part
              </button>
              <button onClick={removeSilences} style={btnStyle("#1e293b", "#38bdf8")}>
                <Mic size={15} /> Remove Pauses
              </button>
            </div>
          </div>
        </section>

        <section style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ background: "#111827", padding: 16, borderRadius: 16, border: "2px solid #f59e0b" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700, marginBottom: 8 }}>
              <Sparkles size={18} color="#f59e0b" /> AI Director (English / Hindi / Hinglish)
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>
              {["Remove pauses & enhance voice", "Make it 9:16 vertical", "Cinematic look with fades"].map((chip) => (
                <button
                  key={chip}
                  onClick={() => setAiPrompt(chip)}
                  style={{ background: "#1e293b", color: "#cbd5e1", border: 0, borderRadius: 99, padding: "4px 10px", fontSize: 12, cursor: "pointer" }}
                >
                  {chip}
                </button>
              ))}
            </div>
            <textarea
              rows={3}
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder='Try: "Cut 0 to 3s, make it vertical 9:16, enhance my voice, and add caption Episode 1 for 4 seconds"'
              style={{ width: "100%", boxSizing: "border-box", background: "#090d16", color: "#fff", border: "1px solid #334155", borderRadius: 10, padding: 10, fontSize: 13 }}
            />
            <button onClick={runAiDirector} disabled={aiLoading} style={{ ...btnStyle("#f59e0b", "#000"), width: "100%", justifyContent: "center", marginTop: 8 }}>
              {aiLoading ? "AI Editing..." : "Apply AI Edit"}
            </button>
          </div>

          <div style={cardStyle}>
            <div style={{ fontWeight: 700, display: "flex", alignItems: "center", gap: 6 }}>
              <Film size={16} color="#a855f7" /> Meme Videos & Sound Effects
            </div>
            <input ref={memeInputRef} type="file" accept="video/*,audio/*" multiple onChange={handleMemeUpload} style={{ fontSize: 12 }} />
            {memeLib.length > 0 && (
              <>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  <select value={selectedMemeId} onChange={(e) => setSelectedMemeId(e.target.value)} style={inputStyle}>
                    {memeLib.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.kind})
                      </option>
                    ))}
                  </select>
                  <select value={memeMode} onChange={(e) => setMemeMode(e.target.value as any)} style={inputStyle}>
                    <option value="corner">Corner Overlay</option>
                    <option value="center">Center Overlay</option>
                    <option value="fullscreen">Full Screen</option>
                    <option value="audio-only">Sound Effect Only</option>
                  </select>
                </div>
                <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "#cbd5e1" }}>
                  <input type="checkbox" checked={memeChroma} onChange={(e) => setMemeChroma(e.target.checked)} />
                  Remove Green Screen (Chroma Key)
                </label>
                <button onClick={addOverlayAtPlayhead} style={btnStyle("#a855f7", "#fff")}>
                  Add Meme at Playhead
                </button>
              </>
            )}
            {project.overlays.map((ov) => (
              <div key={ov.id} style={{ display: "flex", justifyContent: "space-between", fontSize: 12, background: "#090d16", padding: "6px 10px", borderRadius: 8 }}>
                <span>{memeLib.find((m) => m.id === ov.assetId)?.name || "Meme"} @ {ov.start.toFixed(1)}s</span>
                <button
                  onClick={() => setProject({ ...project, overlays: project.overlays.filter((x) => x.id !== ov.id) })}
                  style={{ background: "none", border: 0, color: "#f87171", cursor: "pointer" }}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>

          <div style={cardStyle}>
            <div style={{ fontWeight: 700, display: "flex", alignItems: "center", gap: 6 }}>
              <Type size={16} color="#38bdf8" /> Captions & Titles
            </div>
            <input
              ref={capInputRef}
              value={capText}
              onChange={(e) => setCapText(e.target.value)}
              placeholder="Enter caption text..."
              style={inputStyle}
            />
            <div style={{ display: "flex", gap: 6 }}>
              <select value={capPos} onChange={(e) => setCapPos(e.target.value as any)} style={inputStyle}>
                <option value="top">Top</option>
                <option value="middle">Middle</option>
                <option value="bottom">Bottom</option>
              </select>
              <input type="color" value={capColor} onChange={(e) => setCapColor(e.target.value)} style={{ width: 42, height: 34, border: 0, background: "none" }} />
              <select value={capDur} onChange={(e) => setCapDur(Number(e.target.value))} style={inputStyle}>
                <option value={2}>2s</option>
                <option value={4}>4s</option>
                <option value={9999}>Full Video</option>
              </select>
            </div>
            <button onClick={addCaptionAtPlayhead} style={btnStyle("#38bdf8", "#000")}>
              Add Caption at Playhead
            </button>
            {project.captions.map((c) => (
              <div key={c.id} style={{ display: "flex", justifyContent: "space-between", fontSize: 12, background: "#090d16", padding: "6px 10px", borderRadius: 8 }}>
                <span>“{c.text}” ({c.start.toFixed(1)}s–{c.end.toFixed(1)}s)</span>
                <button
                  onClick={() => setProject({ ...project, captions: project.captions.filter((x) => x.id !== c.id) })}
                  style={{ background: "none", border: 0, color: "#f87171", cursor: "pointer" }}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>

          <div style={cardStyle}>
            <div style={{ fontWeight: 700, display: "flex", alignItems: "center", gap: 6 }}>
              <Music size={16} color="#10b981" /> Aspect Ratio, Audio & Color
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              {(["original", "9:16", "1:1", "16:9"] as const).map((shape) => (
                <button
                  key={shape}
                  onClick={() => setProject({ ...project, look: { ...project.look, shape } })}
                  style={btnStyle(project.look.shape === shape ? "#10b981" : "#1e293b", project.look.shape === shape ? "#000" : "#fff")}
                >
                  {shape}
                </button>
              ))}
            </div>
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}>
              <input
                type="checkbox"
                checked={project.look.enhanceVoice}
                onChange={(e) => setProject({ ...project, look: { ...project.look, enhanceVoice: e.target.checked } })}
              />
              Podcast Mic Voice Enhancer
            </label>
            <label style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
              <span>Speed ({project.look.speed}x)</span>
              <input
                type="range"
                min={0.5}
                max={2}
                step={0.25}
                value={project.look.speed}
                onChange={(e) => setProject({ ...project, look: { ...project.look, speed: Number(e.target.value) } })}
              />
            </label>
            <label style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
              <span>Zoom ({project.look.zoom}x)</span>
              <input
                type="range"
                min={1}
                max={2}
                step={0.05}
                value={project.look.zoom}
                onChange={(e) => setProject({ ...project, look: { ...project.look, zoom: Number(e.target.value) } })}
              />
            </label>
            <label style={{ fontSize: 12, color: "#94a3b8" }}>
              Background Music:
              <input
                ref={musicInputRef}
                accept="audio/*"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f && musicRef.current) musicRef.current.src = URL.createObjectURL(f);
                }}
                style={{ display: "block", marginTop: 4 }}
              />
            </label>
          </div>
        </section>
      </main>

      <video ref={videoRef} onLoadedMetadata={onVideoLoaded} onEnded={stopPlayback} playsInline style={{ display: "none" }} />
      <audio ref={musicRef} loop style={{ display: "none" }} />

      {showPaywall && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.82)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20, zIndex: 50 }}>
          <div style={{ background: "#111827", border: "2px solid #f59e0b", borderRadius: 20, padding: 24, maxWidth: 400, width: "100%", textAlign: "center" }}>
            <Lock size={32} color="#f59e0b" style={{ marginBottom: 10 }} />
            <h2 style={{ margin: "0 0 8px" }}>Unlock Unlimited AI Editing</h2>
            <p style={{ fontSize: 14, color: "#94a3b8", marginBottom: 16 }}>
              You’ve used your <strong>1 Free Trial Video</strong>. Subscribe to EditNova Pro for unlimited long-form YouTube edits, Shorts, meme overlays, and AI Director commands.
            </p>
            <div style={{ background: "#090d16", padding: 14, borderRadius: 12, marginBottom: 16 }}>
              <div style={{ fontSize: 22, fontWeight: 800, color: "#f59e0b" }}>₹299 / month</div>
              <div style={{ fontSize: 12, color: "#94a3b8" }}>UPI • Cards • Netbanking (Cancel anytime)</div>
            </div>
            <button
              onClick={() => alert("Razorpay checkout will connect here in Milestone 2!")}
              style={{ ...btnStyle("#f59e0b", "#000"), width: "100%", justifyContent: "center", marginBottom: 8 }}
            >
              Subscribe Now
            </button>
            <button onClick={() => setShowPaywall(false)} style={{ background: "none", border: 0, color: "#94a3b8", cursor: "pointer" }}>
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const cardStyle: React.CSSProperties = {
  background: "#111827",
  padding: 14,
  borderRadius: 14,
  border: "1px solid #1f2937",
  display: "flex",
  flexDirection: "column",
  gap: 8,
};

const inputStyle: React.CSSProperties = {
  background: "#090d16",
  color: "#fff",
  border: "1px solid #334155",
  borderRadius: 8,
  padding: "6px 10px",
  fontSize: 13,
  flex: 1,
};

const btnStyle = (bg: string, color: string): React.CSSProperties => ({
  background: bg,
  color,
  border: 0,
  borderRadius: 10,
  padding: "8px 14px",
  fontWeight: 700,
  fontSize: 13,
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
});

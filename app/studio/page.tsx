"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft, Play, Pause, Undo2, Redo2, Download, Upload, Scissors, Trash2,
  Sparkles, Type, Film, Music, Mic, Save
} from "lucide-react";
import { FontStyle, LookState, MemeAsset, ProjectState, TransitionType } from "@/app/types";
import PreviewStage from "@/components/PreviewStage";
import MultiTrackTimeline from "@/components/MultiTrackTimeline";
import { BUILTIN_SFX, playBuiltinSfx } from "@/utils/sfxEngine";
import { getUserUsage, recordVideoExport, saveProjectLocal, spendAiCredits } from "@/utils/projectStore";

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

export default function FullStudioPage() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const musicRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const photoElsRef = useRef<Array<HTMLImageElement>>([]);
  const overlayElsRef = useRef<Record<string, HTMLVideoElement | HTMLAudioElement>>({});
  const recorderRef = useRef<MediaRecorder | null>(null);

  const acRef = useRef<AudioContext | null>(null);
  const destRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const voiceGainRef = useRef<GainNode | null>(null);
  const musicGainRef = useRef<GainNode | null>(null);
  const compressorRef = useRef<DynamicsCompressorNode | null>(null);
  const playedSfxRef = useRef<Set<string>>(new Set());

  const [usage, setUsage] = useState(getUserUsage());
  const [projectId] = useState(() => `proj_${Date.now()}`);
  const [projectName, setProjectName] = useState("Untitled Edit");
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [thumbs, setThumbs] = useState<Array<string>>([]);
  const [selectedSegId, setSelectedSegId] = useState<string | null>(null);
  const [selectedLayer, setSelectedLayer] = useState<{ type: "caption" | "overlay"; id: string } | null>(null);
  const [activeTab, setActiveTab] = useState<"ai" | "text" | "meme" | "audio">("ai");
  const [status, setStatus] = useState("Upload a video or product photos to start editing.");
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

  // Meme & SFX Library (Pre-loaded with Built-In SFX)
  const [memeLib, setMemeLib] = useState<Array<MemeAsset>>(
    BUILTIN_SFX.map((s) => ({ id: s.id, name: s.name, kind: "builtin-sfx", url: "" }))
  );
  const [selectedMemeId, setSelectedMemeId] = useState(BUILTIN_SFX[0].id);
  const [memeChroma, setMemeChroma] = useState(false);

  // Text Controls
  const [capText, setCapText] = useState("");
  const [capFont, setCapFont] = useState<FontStyle>("impact");
  const [capColor, setCapColor] = useState("#ffffff");
  const [capBg, setCapBg] = useState("");
  const [capAnim, setCapAnim] = useState<"none" | "pop" | "fade" | "slide">("pop");

  // AI Director
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiLoading, setAiLoading] = useState(false);

  useEffect(() => {
    setUsage(getUserUsage());
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("mode") === "photo-reel") {
        setProject((p) => ({ ...p, mode: "photo-reel", look: { ...p.look, shape: "9:16", progressBar: true } }));
        setStatus("Photo-to-Brand-Reel mode ready! Upload 1 to 5 product photos.");
      }
    }
  }, []);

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
    acRef.current?.resume();
  };

  useEffect(() => {
    if (voiceGainRef.current) voiceGainRef.current.gain.value = project.look.voiceVol;
    if (musicGainRef.current) musicGainRef.current.gain.value = project.look.musicVol;
    if (compressorRef.current) compressorRef.current.ratio.value = project.look.enhanceVoice ? 12 : 1;
    if (videoRef.current) videoRef.current.playbackRate = project.look.speed;
  }, [project.look]);

  // Trigger Built-in SFX & Music during playback
  useEffect(() => {
    if (!isPlaying || !acRef.current) {
      playedSfxRef.current.clear();
      return;
    }
    for (const ov of project.overlays) {
      if (ov.assetId.startsWith("sfx_") && Math.abs(currentTime - ov.start) < 0.12 && !playedSfxRef.current.has(ov.id)) {
        playedSfxRef.current.add(ov.id);
        playBuiltinSfx(ov.assetId, acRef.current, destRef.current);
      }
    }
  }, [currentTime, isPlaying, project.overlays]);

  const stopPlayback = () => {
    videoRef.current?.pause();
    musicRef.current?.pause();
    Object.values(overlayElsRef.current).forEach((el) => el.pause());
    setIsPlaying(false);
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
  };

  const togglePlay = async () => {
    const v = videoRef.current;
    if (!v || !duration) return setStatus("Upload a video or product photos first.");
    if (!v.paused) return stopPlayback();
    initAudio();
    if (v.currentTime >= duration - 0.1) v.currentTime = project.segs[0]?.start || 0;
    if (project.music.length > 0 && musicRef.current) {
      musicRef.current.src = project.music[0].url;
      musicRef.current.play().catch(() => {});
    }
    await v.play();
    setIsPlaying(true);
  };

  const handleVideoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f || !videoRef.current) return;
    stopPlayback();
    setVideoFile(f);
    setProjectName(f.name.replace(/\.\w+$/, ""));
    photoElsRef.current = [];
    videoRef.current.src = URL.createObjectURL(f);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 5);
    if (!files.length || !videoRef.current) return;
    if (!usage.limits.canPhotoReel) {
      window.location.href = "/pricing";
      return;
    }
    stopPlayback();
    const imgs: Array<HTMLImageElement> = [];
    const thumbUrls: Array<string> = [];
    for (const f of files) {
      const url = URL.createObjectURL(f);
      const img = new Image();
      img.src = url;
      await new Promise((r) => (img.onload = r));
      imgs.push(img);
      thumbUrls.push(url);
    }
    photoElsRef.current = imgs;
    setThumbs(thumbUrls);
    const totalDur = Math.max(6, imgs.length * 3);
    setDuration(totalDur);

    const dummy = document.createElement("canvas");
    dummy.width = 16;
    dummy.height = 16;
    videoRef.current.srcObject = dummy.captureStream(10);

    setProject({
      mode: "photo-reel",
      look: { ...DEFAULT_LOOK, shape: "9:16", progressBar: true },
      segs: [{ id: "seg_photo", start: 0, end: totalDur, transition: "fade" }],
      captions: [
        { id: "c1", text: "STOP SCROLLING 🔥", start: 0, end: 2.5, x: 0.5, y: 0.2, scale: 1.1, rotation: 0, font: "impact", color: "#facc15", bgColor: "#000000", anim: "pop" },
        { id: "c2", text: "SHOP NOW • LIMITED STOCK", start: 2.5, end: totalDur, x: 0.5, y: 0.82, scale: 0.95, rotation: 0, font: "modern", color: "#ffffff", bgColor: "#dc2626", anim: "slide" },
      ],
      overlays: [],
      music: [],
    });
    setStatus(`Loaded ${imgs.length} product photo(s)! Customize text or ask AI to write ad hooks.`);
  };

  const onVideoLoaded = async () => {
    const v = videoRef.current;
    if (!v || project.mode === "photo-reel") return;
    const d = isFinite(v.duration) ? v.duration : 0;
    if (d > usage.limits.maxDurationSec) {
      setStatus(`Your ${usage.limits.name} plan allows up to ${Math.round(usage.limits.maxDurationSec / 60)} min videos. Upgrade for longer videos.`);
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
      c.width = 120;
      c.height = 68;
      const ctx = c.getContext("2d");
      const list: Array<string> = [];
      for (let i = 0; i < 8; i++) {
        v.currentTime = Math.min(d - 0.05, (i + 0.5) * (d / 8));
        await new Promise<void>((res) => {
          v.addEventListener("seeked", () => res(), { once: true });
          setTimeout(res, 350);
        });
        ctx?.drawImage(v, 0, 0, c.width, c.height);
        list.push(c.toDataURL("image/jpeg", 0.65));
      }
      setThumbs(list);
    } catch {}
        v.pause();
    v.currentTime = 0;
    setIsPlaying(false);
    setStatus(`Loaded (${Math.round(d)}s)`);
  };

  const splitAtPlayhead = () => {
    const idx = project.segs.findIndex((s) => currentTime > s.start + 0.15 && currentTime < s.end - 0.15);
    if (idx < 0) return setStatus("Scrub playhead inside a clip to split.");
    pushHistory(project);
    const target = project.segs[idx];
    const next = [...project.segs];
    next.splice(
      idx,
      1,
      { ...target, end: currentTime },
      { id: `seg_${Date.now()}`, start: currentTime, end: target.end, transition: "none" }
    );
    setProject({ ...project, segs: next });
  };

  const deleteSelectedClip = () => {
    if (!selectedSegId || project.segs.length < 2) return setStatus("Tap a split clip on the timeline first.");
    pushHistory(project);
    setProject({ ...project, segs: project.segs.filter((s) => s.id !== selectedSegId) });
    setSelectedSegId(null);
  };

  const cycleTransition = (segId: string) => {
    pushHistory(project);
    setProject({
      ...project,
      segs: project.segs.map((s) => {
        if (s.id !== segId) return s;
        const nextT = TRANSITIONS[(TRANSITIONS.indexOf(s.transition) + 1) % TRANSITIONS.length];
        setStatus(`Clip transition set to: ${nextT.toUpperCase()}`);
        return { ...s, transition: nextT };
      }),
    });
  };
  const removeSilences = async () => {
    if (!videoFile) return setStatus("Upload a video first.");
    const maxBytes = (/Android|iPhone|iPad/i.test(navigator.userAgent) ? 120 : 450) * 1024 * 1024;
    if (videoFile.size > maxBytes) return setStatus("File too large for phone RAM silence scan—use Split or AI cuts.");
    setStatus("Scanning audio for pauses...");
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
      if (!gaps.length) return setStatus("No silent pauses found!");
      pushHistory(project);
      let segs = [...project.segs];
      gaps.forEach(([a, b]) => {
        segs = segs.flatMap((s) =>
          b <= s.start || a >= s.end
            ? [s]
            : [
                { ...s, end: a },
                { id: `seg_${Date.now()}_${Math.random()}`, start: b, end: s.end, transition: "none" as TransitionType },
              ].filter((x) => x.end - x.start > 0.08)
        );
      });
      setProject({ ...project, segs });
      setStatus(`Removed ${gaps.length} silent pause(s)!`);
    } catch {
      setStatus("Could not analyze audio.");
    }
  };

  const runAiDirector = async () => {
    if (!aiPrompt.trim() || !duration) return setStatus("Upload media and type what you want edited.");
    if (!spendAiCredits(1)) return setStatus("Out of AI Credits! Upgrade your monthly plan.");
    setUsage(getUserUsage());
    setAiLoading(true);
    setStatus("AI Director is applying your edit...");
    try {
      const res = await fetch("/api/ai-edit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: project.mode,
          prompt: aiPrompt,
          duration,
          state: project,
          memeLibrary: memeLib.map(({ id, name, kind }) => ({ id, name, kind })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "AI failed");
      pushHistory(project);

      let nextSegs = [...project.segs];
      if (data.addSuspenseHook && duration > 10) {
        const climaxStart = Math.max(2, duration * 0.72);
        const climaxEnd = Math.min(duration, climaxStart + 4);
        nextSegs = [
          { id: `teaser_${Date.now()}`, start: climaxStart, end: climaxEnd, transition: "zoom", isTeaser: true },
          ...nextSegs.map((s, i) => (i === 0 ? { ...s, transition: "circle" as TransitionType } : s)),
        ];
      }

      const nextCaptions = Array.isArray(data.captions) && data.captions.length
        ? data.captions.map((c: any, idx: number) => ({
            id: `aicap_${Date.now()}_${idx}`,
            text: String(c.text || ""),
            start: Number(c.start || 0),
            end: Number(c.end || Math.min(duration, 4)),
            x: Number(c.x ?? 0.5),
            y: Number(c.y ?? 0.8),
            scale: Number(c.scale || 1),
            rotation: 0,
            font: c.font || "impact",
            color: c.color || "#ffffff",
            bgColor: c.bgColor || "",
            anim: c.anim || "pop",
          }))
        : project.captions;

      const nextOverlays = Array.isArray(data.overlays) && data.overlays.length
        ? [
            ...project.overlays,
            ...data.overlays.map((o: any, idx: number) => ({
              id: `aiov_${Date.now()}_${idx}`,
              assetId: o.assetId || "sfx_boom",
              start: Number(o.start || currentTime),
              end: Math.min(duration, Number(o.start || currentTime) + 3),
              x: 0.75,
              y: 0.25,
              scale: 1,
              rotation: 0,
              mode: String(o.assetId || "").startsWith("sfx_") ? ("audio-only" as const) : ("visual" as const),
              chromaKey: Boolean(o.chromaKey),
            })),
          ]
        : project.overlays;

      setProject({
        ...project,
        look: { ...project.look, ...(data.look || {}), enhanceVoice: data.enhanceVoice ?? project.look.enhanceVoice },
        segs: nextSegs,
        captions: nextCaptions,
        overlays: nextOverlays,
      });
      if (data.removeSilences) await removeSilences();
      setStatus(data.note || "AI edit applied!");
    } catch (err: any) {
      setStatus(err.message || "AI Director error.");
    } finally {
      setAiLoading(false);
    }
  };

  const exportVideo = async () => {
    const c = canvasRef.current;
    const v = videoRef.current;
    if (!c || !v || !duration || exporting) return;
    if (!usage.canExport) {
      window.location.href = "/pricing";
      return;
    }
    initAudio();
    stopPlayback();
    setExporting(true);
    setExportUrl(null);
    setStatus("Rendering your video... Keep this tab open.");

    v.currentTime = project.segs[0]?.start || 0;
    await new Promise((r) => setTimeout(r, 350));

    const mime = ["video/mp4", "video/webm"].find((t) => MediaRecorder.isTypeSupported(t)) || "";
    const stream = new MediaStream([
      ...c.captureStream(30).getTracks(),
      ...(destRef.current ? destRef.current.stream.getTracks() : []),
    ]);
    const chunks: Array<BlobPart> = [];
    const rec = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: 8_000_000 });
    recorderRef.current = rec;
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      recorderRef.current = null;
      setExportUrl(URL.createObjectURL(new Blob(chunks, { type: rec.mimeType })));
      setExporting(false);
      recordVideoExport();
      setUsage(getUserUsage());
      setStatus("Export complete! Download your video below.");
    };

    rec.start();
    await v.play();
    setIsPlaying(true);
  };
  const selectedCap = selectedLayer?.type === "caption" ? project.captions.find((c) => c.id === selectedLayer.id) : null;
  const selectedOv = selectedLayer?.type === "overlay" ? project.overlays.find((o) => o.id === selectedLayer.id) : null;

  return (
    <div style={{ minHeight: "100vh", background: "#07090f", color: "#f8fafc", padding: "12px 14px" }}>
      <div style={{ maxWidth: 1100, margin: "0 auto", display: "flex", flexDirection: "column", gap: 12 }}>
        <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <Link href="/dashboard" style={{ color: "#94a3b8", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13 }}>
            <ArrowLeft size={16} /> Dashboard
          </Link>
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <button onClick={undo} disabled={!past.length} style={iconBtn}><Undo2 size={15} /></button>
            <button onClick={redo} disabled={!future.length} style={iconBtn}><Redo2 size={15} /></button>
            <button
              onClick={async () => {
                await saveProjectLocal({ id: projectId, name: projectName, updatedAt: Date.now(), project });
                setStatus("Project saved to Dashboard!");
              }}
              style={iconBtn}
            >
              <Save size={15} />
            </button>
            <button onClick={exportVideo} disabled={exporting} style={{ background: "#f59e0b", color: "#000", border: 0, borderRadius: 10, padding: "8px 14px", fontWeight: 800, fontSize: 13, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6 }}>
              <Download size={15} /> {exporting ? "Exporting..." : `Export (${usage.limits.maxRes})`}
            </button>
          </div>
        </header>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <label style={uploadPill}>
            <Upload size={15} color="#f59e0b" /> Upload Video
            <input type="file" accept="video/*" onChange={handleVideoUpload} style={{ display: "none" }} />
          </label>
          <label style={uploadPill}>
            <Upload size={15} color="#a855f7" /> Product Photos (Ad Reel)
            <input type="file" accept="image/*" multiple onChange={handlePhotoUpload} style={{ display: "none" }} />
          </label>
          {exportUrl && (
            <a href={exportUrl} download={`${projectName}_${Date.now()}.webm`} style={{ background: "#10b981", color: "#000", textDecoration: "none", borderRadius: 10, padding: "8px 14px", fontWeight: 800, fontSize: 13 }}>
              Download Video
            </a>
          )}
        </div>

        <PreviewStage
          videoRef={videoRef}
          photoElsRef={photoElsRef}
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

        {(selectedCap || selectedOv) && (
          <div style={{ background: "#161d2f", border: "1px solid #f59e0b", borderRadius: 12, padding: "8px 12px", display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", fontSize: 12 }}>
            <strong style={{ color: "#f59e0b" }}>{selectedCap ? "Selected Text:" : "Selected Meme:"}</strong>
            <label>
              Size:
              <input
                type="range"
                min={0.5}
                max={2.5}
                step={0.1}
                value={selectedCap ? selectedCap.scale : selectedOv!.scale}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setProject((p) => ({
                    ...p,
                    captions: selectedCap ? p.captions.map((c) => (c.id === selectedCap.id ? { ...c, scale: val } : c)) : p.captions,
                    overlays: selectedOv ? p.overlays.map((o) => (o.id === selectedOv.id ? { ...o, scale: val } : o)) : p.overlays,
                  }));
                }}
              />
            </label>
            <label>
              Rotate:
              <input
                type="range"
                min={-45}
                max={45}
                step={5}
                value={selectedCap ? selectedCap.rotation : selectedOv!.rotation}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setProject((p) => ({
                    ...p,
                    captions: selectedCap ? p.captions.map((c) => (c.id === selectedCap.id ? { ...c, rotation: val } : c)) : p.captions,
                    overlays: selectedOv ? p.overlays.map((o) => (o.id === selectedOv.id ? { ...o, rotation: val } : o)) : p.overlays,
                  }));
                }}
              />
            </label>
            <button
              onClick={() => {
                setProject((p) => ({
                  ...p,
                  captions: selectedCap ? p.captions.filter((c) => c.id !== selectedCap.id) : p.captions,
                  overlays: selectedOv ? p.overlays.filter((o) => o.id !== selectedOv.id) : p.overlays,
                }));
                setSelectedLayer(null);
              }}
              style={{ background: "#ef4444", color: "#fff", border: 0, borderRadius: 6, padding: "4px 10px", fontWeight: 700, cursor: "pointer" }}
            >
              Delete
            </button>
          </div>
        )}

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <button onClick={togglePlay} style={iconBtn}>
            {isPlaying ? <Pause size={15} /> : <Play size={15} />} {isPlaying ? "Pause" : "Play"}
          </button>
          <button onClick={splitAtPlayhead} style={iconBtn}><Scissors size={15} /> Split</button>
          <button onClick={deleteSelectedClip} style={{ ...iconBtn, color: "#f87171" }}><Trash2 size={15} /> Delete Clip</button>
          <button onClick={removeSilences} style={{ ...iconBtn, color: "#38bdf8" }}><Mic size={15} /> Remove Pauses</button>
          <span style={{ fontSize: 12, color: "#fbbf24" }}>{status}</span>
        </div>

        <MultiTrackTimeline
          project={project}
          duration={duration}
          currentTime={currentTime}
          thumbs={thumbs}
          memeLib={memeLib}
          selectedSegId={selectedSegId}
          onSelectSeg={setSelectedSegId}
          onCycleTransition={cycleTransition}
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
          onTapAddTrack={(kind) => setActiveTab(kind === "caption" ? "text" : kind === "meme" ? "meme" : "audio")}
        />
        <div style={{ display: "flex", gap: 6, background: "#0e131f", padding: 6, borderRadius: 14, border: "1px solid #1e293b" }}>
          {[
            { id: "ai", label: "AI Director", icon: <Sparkles size={14} /> },
            { id: "text", label: "Text & Fonts", icon: <Type size={14} /> },
            { id: "meme", label: "Memes & SFX", icon: <Film size={14} /> },
            { id: "audio", label: "Ratio & Audio", icon: <Music size={14} /> },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              style={{
                flex: 1,
                background: activeTab === tab.id ? "#f59e0b" : "transparent",
                color: activeTab === tab.id ? "#000" : "#cbd5e1",
                border: 0,
                borderRadius: 10,
                padding: "8px 10px",
                fontWeight: 800,
                fontSize: 12,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 5,
              }}
            >
              {tab.icon} {tab.label}
            </button>
          ))}
        </div>

        <div style={{ background: "#0e131f", border: "1px solid #1e293b", borderRadius: 16, padding: 14 }}>
          {activeTab === "ai" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "#94a3b8" }}>
                <span>AI Director (Simple English / Hindi / Hinglish)</span>
                <strong style={{ color: "#f59e0b" }}>Credits: {usage.limits.maxCredits - usage.creditsUsed}</strong>
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {["Add suspense hook at start", "Make viral 9:16 reel", "Clean pauses & enhance mic"].map((chip) => (
                  <button key={chip} onClick={() => setAiPrompt(chip)} style={{ background: "#1e293b", color: "#cbd5e1", border: 0, borderRadius: 99, padding: "4px 10px", fontSize: 11, cursor: "pointer" }}>
                    {chip}
                  </button>
                ))}
              </div>
              <textarea
                rows={2}
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder='Example: "add suspense hook from end, make 9:16 reel, and write yellow text WAIT FOR IT"'
                style={{ width: "100%", boxSizing: "border-box", background: "#07090f", color: "#fff", border: "1px solid #334155", borderRadius: 10, padding: 10, fontSize: 13 }}
              />
              <button onClick={runAiDirector} disabled={aiLoading} style={{ background: "#f59e0b", color: "#000", border: 0, borderRadius: 10, padding: "10px 14px", fontWeight: 800, cursor: "pointer" }}>
                {aiLoading ? "AI Editing..." : "Apply AI Edit (1 Credit)"}
              </button>
            </div>
          )}

          {activeTab === "text" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <input
                type="text"
                value={capText}
                onChange={(e) => setCapText(e.target.value)}
                placeholder="Type text to add on video screen..."
                style={fieldStyle}
              />
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <select value={capFont} onChange={(e) => setCapFont(e.target.value as FontStyle)} style={fieldStyle}>
                  <option value="impact">Impact (Viral)</option>
                  <option value="modern">Modern Sans</option>
                  <option value="neon">Neon Glow</option>
                  <option value="serif">Cinema Serif</option>
                  <option value="handwritten">Handwritten</option>
                  <option value="mono">Typewriter</option>
                </select>
                <select value={capAnim} onChange={(e) => setCapAnim(e.target.value as any)} style={fieldStyle}>
                  <option value="pop">Zoom Pop</option>
                  <option value="slide">Slide Up</option>
                  <option value="fade">Fade In</option>
                  <option value="none">No Anim</option>
                </select>
                <input type="color" value={capColor} onChange={(e) => setCapColor(e.target.value)} title="Text Color" style={{ width: 38, height: 34, border: 0, background: "none" }} />
                <select value={capBg} onChange={(e) => setCapBg(e.target.value)} style={fieldStyle}>
                  <option value="">No Box</option>
                  <option value="#000000">Black Pill</option>
                  <option value="#dc2626">Red Pill</option>
                  <option value="#facc15">Yellow Pill</option>
                </select>
              </div>
              <button
                onClick={() => {
                  if (!capText.trim() || !duration) return;
                  pushHistory(project);
                  const id = `cap_${Date.now()}`;
                  setProject({
                    ...project,
                    captions: [
                      ...project.captions,
                      { id, text: capText.trim(), start: currentTime, end: Math.min(duration, currentTime + 4), x: 0.5, y: 0.5, scale: 1, rotation: 0, font: capFont, color: capColor, bgColor: capBg, anim: capAnim },
                    ],
                  });
                  setSelectedLayer({ type: "caption", id });
                  setCapText("");
                }}
                style={{ background: "#38bdf8", color: "#000", border: 0, borderRadius: 10, padding: "10px 14px", fontWeight: 800, cursor: "pointer" }}
              >
                + Add Text on Screen (Drag Anywhere)
              </button>
            </div>
          )}

          {activeTab === "meme" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <label style={uploadPill}>
                <Upload size={14} color="#a855f7" /> Upload Custom Meme Video / Audio
                <input
                  type="file"
                  accept="video/*,audio/*"
                  multiple
                  onChange={(e) => {
                    const files = Array.from(e.target.files || []);
                    const added: Array<MemeAsset> = files.map((f, idx) => {
                      const id = `meme_${Date.now()}_${idx}`;
                      const kind = f.type.startsWith("audio") ? "audio" : "video";
                      const url = URL.createObjectURL(f);
                      const el = document.createElement(kind);
                      el.src = url;
                      el.preload = "auto";
                      if (el instanceof HTMLVideoElement) el.playsInline = true;
                      overlayElsRef.current[id] = el;
                      return { id, name: f.name.replace(/\.\w+$/, ""), kind, url };
                    });
                    setMemeLib((prev) => [...prev, ...added]);
                    if (added[0]) setSelectedMemeId(added[0].id);
                  }}
                  style={{ display: "none" }}
                />
              </label>
              <select value={selectedMemeId} onChange={(e) => setSelectedMemeId(e.target.value)} style={fieldStyle}>
                {memeLib.map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>
              <label style={{ fontSize: 12, display: "flex", alignItems: "center", gap: 6 }}>
                <input type="checkbox" checked={memeChroma} onChange={(e) => setMemeChroma(e.target.checked)} />
                Remove Green Screen (Chroma Key)
              </label>
              <button
                onClick={() => {
                  if (!duration || !selectedMemeId) return;
                  pushHistory(project);
                  const id = `ov_${Date.now()}`;
                  const isSfx = selectedMemeId.startsWith("sfx_");
                  setProject({
                    ...project,
                    overlays: [
                      ...project.overlays,
                      { id, assetId: selectedMemeId, start: currentTime, end: Math.min(duration, currentTime + (isSfx ? 1.5 : 4)), x: 0.72, y: 0.28, scale: 1, rotation: 0, mode: isSfx ? "audio-only" : "visual", chromaKey: memeChroma },
                    ],
                  });
                  if (!isSfx) setSelectedLayer({ type: "overlay", id });
                }}
                style={{ background: "#a855f7", color: "#fff", border: 0, borderRadius: 10, padding: "10px 14px", fontWeight: 800, cursor: "pointer" }}
              >
                + Add Meme / SFX at Playhead
              </button>
            </div>
          )}

          {activeTab === "audio" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ display: "flex", gap: 6 }}>
                {(["original", "9:16", "1:1", "16:9"] as const).map((shape) => (
                  <button
                    key={shape}
                    onClick={() => setProject({ ...project, look: { ...project.look, shape } })}
                    style={{ flex: 1, background: project.look.shape === shape ? "#10b981" : "#1e293b", color: project.look.shape === shape ? "#000" : "#fff", border: 0, borderRadius: 8, padding: "8px", fontWeight: 700, cursor: "pointer" }}
                  >
                    {shape}
                  </button>
                ))}
              </div>
              <label style={{ fontSize: 12, display: "flex", alignItems: "center", gap: 6 }}>
                <input
                  type="checkbox"
checked={project.look.enhanceVoice}
onChange={(e) => setProject({ ...project, look: { ...project.look, enhanceVoice: e.target.checked } })}
/>
             Podcast Mic Voice Enhancer
           </label>
           <label style={{ fontSize: 12, display: "flex", alignItems: "center", gap: 6 }}>
             <input
               type="checkbox"
               checked={project.look.progressBar}
               onChange={(e) => setProject({ ...project, look: { ...project.look, progressBar: e.target.checked } })}
             />
             Show Viral Top Progress Bar
           </label>
           <label style={uploadPill}>
             <Music size={14} color="#10b981" /> + Add Background Music Track
             <input
               type="file"
               accept="audio/*"
               onChange={(e) => {
                 const f = e.target.files?.[0];
                 if (!f || !duration) return;
                 pushHistory(project);
                 const url = URL.createObjectURL(f);
                 setProject({
                   ...project,
                   music: [
                     ...project.music,
                     { id: `mus_${Date.now()}`, name: f.name.replace(/\.\w+$/, ""), url, start: 0, end: duration },
                   ],
                 });
               }}
               style={{ display: "none" }}
             />
           </label>
         </div>
       )}
     </div>
   </div>

   <video
     ref={videoRef}
     onLoadedMetadata={onVideoLoaded}
     onEnded={stopPlayback}
     onSeeking={() => {
       if (recorderRef.current?.state === "recording") recorderRef.current.pause();
     }}
     onSeeked={() => {
       if (recorderRef.current?.state === "paused") recorderRef.current.resume();
     }}
     playsInline
     style={{ display: "none" }}
   />
   <audio ref={musicRef} loop style={{ display: "none" }} />
 </div>
);
}
const iconBtn: React.CSSProperties = {
background: "#111827",
color: "#f8fafc",
border: "1px solid #1e293b",
borderRadius: 10,
padding: "8px 12px",
fontWeight: 700,
fontSize: 12,
cursor: "pointer",
display: "inline-flex",
alignItems: "center",
gap: 5,
};
const uploadPill: React.CSSProperties = {
background: "#111827",
border: "1px dashed #334155",
borderRadius: 10,
padding: "8px 12px",
fontSize: 12,
fontWeight: 700,
cursor: "pointer",
display: "inline-flex",
alignItems: "center",
gap: 6,
};
const fieldStyle: React.CSSProperties = {
background: "#07090f",
color: "#fff",
border: "1px solid #334155",
borderRadius: 8,
padding: "8px 10px",
fontSize: 13,
flex: 1,
};

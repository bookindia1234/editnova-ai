"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft, Play, Pause, Undo2, Redo2, Download, Upload, Scissors, Trash2,
  Type, Film, Music, Mic, Save
} from "lucide-react";
import { FontStyle, LookState, MemeAsset, ProjectState, TransitionType } from "@/app/types";
import PreviewStage from "@/components/PreviewStage";
import MultiTrackTimeline from "@/components/MultiTrackTimeline";
import { BUILTIN_SFX, playBuiltinSfx } from "@/utils/sfxEngine";
import { getUserUsage, recordVideoExport, saveProjectLocal } from "@/utils/projectStore";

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

export default function MultiTrackStudioPage() {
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
  const [projectId] = useState(() => `proj_${Date.now()}`);
  const [projectName, setProjectName] = useState("Studio Edit");
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [thumbs, setThumbs] = useState<Array<string>>([]);
  const [selectedSegId, setSelectedSegId] = useState<string | null>(null);
  const [selectedLayer, setSelectedLayer] = useState<{ type: "caption" | "overlay"; id: string } | null>(null);
  const [activeTab, setActiveTab] = useState<"text" | "meme" | "audio">("text");
  const [status, setStatus] = useState("Tap + Video at the top right to start.");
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
  const [memeChroma, setMemeChroma] = useState(false);

  const [capText, setCapText] = useState("");
  const [capFont, setCapFont] = useState<FontStyle>("impact");
  const [capColor, setCapColor] = useState("#ffffff");
  const [capBg, setCapBg] = useState("");
  const [capAnim, setCapAnim] = useState<"none" | "pop" | "fade" | "slide">("pop");

  useEffect(() => {
    setUsage(getUserUsage());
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
    if (!v || !duration) return setStatus("Upload a video first.");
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
      setStatus("Tap Play again to start video.");
    }
  };

  const handleVideoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    const v = videoRef.current;
    if (!f || !v) return;
    stopPlayback();
    setVideoFile(f);
    setProjectName(f.name.replace(/\.\w+$/, ""));
    setExportUrl(null);
    v.src = URL.createObjectURL(f);
    v.load();
  };

  const onVideoLoaded = async () => {
    const v = videoRef.current;
    if (!v) return;
    const d = isFinite(v.duration) ? v.duration : 0;
    if (d > usage.limits.maxDurationSec) {
      setStatus(`Your ${usage.limits.name} plan allows up to ${Math.round(usage.limits.maxDurationSec / 60)} min videos.`);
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
      for (let i = 0; i < 6; i++) {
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
        setStatus(`Transition: ${nextT.toUpperCase()}`);
        return { ...s, transition: nextT };
      }),
    });
  };

  const removeSilences = async () => {
    if (!videoFile) return setStatus("Upload a video first.");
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
      setStatus(`Removed ${gaps.length} pause(s)!`);
    } catch {
      setStatus("Could not analyze audio.");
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
    setStatus("Exporting video...");

    v.currentTime = project.segs[0]?.start || 0;
    await new Promise((r) => setTimeout(r, 300));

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
      setStatus("Export complete!");
    };

    rec.start();
    await v.play();
    setIsPlaying(true);
  };

  const selectedCap = selectedLayer?.type === "caption" ? project.captions.find((c) => c.id === selectedLayer.id) : null;
  const selectedOv = selectedLayer?.type === "overlay" ? project.overlays.find((o) => o.id === selectedLayer.id) : null;

  return (
    <div style={{ minHeight: "100vh", background: "radial-gradient(circle at top, #111827 0%, #05070c 65%)", color: "#f8fafc", padding: "12px 14px" }}>
      <div style={{ maxWidth: 960, margin: "0 auto", display: "flex", flexDirection: "column", gap: 10 }}>
        {/* Clean Modern Single-Row Top Bar */}
        <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6, background: "rgba(15, 23, 42, 0.65)", backdropFilter: "blur(16px)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 14, padding: "8px 12px" }}>
          <Link href="/dashboard" style={{ color: "#cbd5e1", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 4, fontSize: 13, fontWeight: 700 }}>
            <ArrowLeft size={16} /> Back
          </Link>
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <label style={{ ...iconBtn, borderColor: "rgba(245,158,11,0.5)", color: "#fbbf24" }}>
              <Upload size={14} /> + Video
              <input type="file" accept="video/*" onChange={handleVideoUpload} style={{ display: "none" }} />
            </label>
            <button onClick={undo} disabled={!past.length} style={iconBtn}><Undo2 size={14} /></button>
            <button onClick={redo} disabled={!future.length} style={iconBtn}><Redo2 size={14} /></button>
            <button
              onClick={async () => {
                await saveProjectLocal({ id: projectId, name: projectName, updatedAt: Date.now(), project });
                setStatus("Saved!");
              }}
              style={iconBtn}
            >
              <Save size={14} />
            </button>
            <button onClick={exportVideo} disabled={exporting} style={{ background: "linear-gradient(135deg, #f59e0b, #ea580c)", color: "#000", border: 0, borderRadius: 10, padding: "8px 12px", fontWeight: 900, fontSize: 12, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4 }}>
              <Download size={14} /> {exporting ? "..." : "Export"}
            </button>
          </div>
        </header>

        {exportUrl && (
          <a href={exportUrl} download={`${projectName}_${Date.now()}.webm`} style={{ background: "#10b981", color: "#000", textDecoration: "none", borderRadius: 10, padding: "10px", fontWeight: 900, fontSize: 13, textAlign: "center" }}>
            Download Exported Video
          </a>
        )}

        {/* Sticky Video Preview (Stays Visible While Scrubbing Timeline) */}
        <div style={{ position: "sticky", top: 6, zIndex: 20, background: "#05070c", borderRadius: 18 }}>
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
        </div>

        {(selectedCap || selectedOv) && (
          <div style={{ background: "rgba(15, 23, 42, 0.7)", backdropFilter: "blur(12px)", border: "1px solid #f59e0b", borderRadius: 12, padding: "8px 12px", display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", fontSize: 12 }}>
            <strong style={{ color: "#f59e0b" }}>{selectedCap ? "Text:" : "Meme:"}</strong>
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

        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
          <button onClick={togglePlay} style={{ ...iconBtn, background: "#f8fafc", color: "#000", border: 0 }}>
            {isPlaying ? <Pause size={14} /> : <Play size={14} />} {isPlaying ? "Pause" : "Play"}
          </button>
          <button onClick={splitAtPlayhead} style={iconBtn}><Scissors size={14} /> Split</button>
          <button onClick={deleteSelectedClip} style={{ ...iconBtn, color: "#f87171" }}><Trash2 size={14} /> Delete</button>
          <button onClick={removeSilences} style={{ ...iconBtn, color: "#38bdf8" }}><Mic size={14} /> Pauses</button>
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
        <div style={{ display: "flex", gap: 6, background: "rgba(15, 23, 42, 0.65)", backdropFilter: "blur(16px)", padding: 6, borderRadius: 14, border: "1px solid rgba(255,255,255,0.08)" }}>
          {[
            { id: "text", label: "Text & Fonts", icon: <Type size={14} /> },
            { id: "meme", label: "Memes & SFX", icon: <Film size={14} /> },
            { id: "audio", label: "Ratio & Music", icon: <Music size={14} /> },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as "text" | "meme" | "audio")}
              style={{
                flex: 1,
                background: activeTab === tab.id ? "#f59e0b" : "transparent",
                color: activeTab === tab.id ? "#000" : "#cbd5e1",
                border: 0,
                borderRadius: 10,
                padding: "9px 10px",
                fontWeight: 800,
                fontSize: 12,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
              }}
            >
              {tab.icon} {tab.label}
            </button>
          ))}
        </div>

        <div style={{ background: "rgba(15, 23, 42, 0.55)", backdropFilter: "blur(16px)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 18, padding: 14 }}>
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
                <select value={capAnim} onChange={(e) => setCapAnim(e.target.value as "none" | "pop" | "fade" | "slide")} style={fieldStyle}>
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
                + Add Text on Screen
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
                    style={{ flex: 1, background: project.look.shape === shape ? "#10b981" : "rgba(255,255,255,0.06)", color: project.look.shape === shape ? "#000" : "#fff", border: 0, borderRadius: 8, padding: "8px", fontWeight: 700, cursor: "pointer" }}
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
            {/* Hardware-Active Video Decoder (Prevents Android Chrome Video Freeze) */}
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
        style={{ position: "fixed", width: 2, height: 2, opacity: 0.001, pointerEvents: "none" }}
      />
      <audio ref={musicRef} loop style={{ display: "none" }} />
    </div>
  );
}
const iconBtn: React.CSSProperties = {
background: "rgba(255,255,255,0.06)",
color: "#f8fafc",
border: "1px solid rgba(255,255,255,0.1)",
borderRadius: 10,
padding: "8px 10px",
fontWeight: 700,
fontSize: 12,
cursor: "pointer",
display: "inline-flex",
alignItems: "center",
gap: 4,
};
const uploadPill: React.CSSProperties = {
background: "rgba(255,255,255,0.04)",
border: "1px dashed rgba(255,255,255,0.2)",
borderRadius: 10,
padding: "10px 12px",
fontSize: 12,
fontWeight: 700,
cursor: "pointer",
display: "inline-flex",
alignItems: "center",
gap: 6,
};
const fieldStyle: React.CSSProperties = {
background: "rgba(0,0,0,0.45)",
color: "#fff",
border: "1px solid rgba(255,255,255,0.12)",
borderRadius: 10,
padding: "8px 10px",
fontSize: 13,
flex: 1,
};




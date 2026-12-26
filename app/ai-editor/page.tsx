"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft, Sparkles, Upload, Play, Pause, Download, Camera, Film, Flame
} from "lucide-react";
import { getUserUsage, recordVideoExport, spendAiCredits } from "@/utils/projectStore";

type CameraMove = "none" | "crash-zoom" | "dolly-in" | "handheld" | "whip-pan";
type FilmLook = "clean" | "imax" | "noir" | "cyberpunk" | "kodak";

const CAMERA_MOVES: Array<{ id: CameraMove; name: string; tag: string }> = [
  { id: "none", name: "Static Tripod", tag: "Natural" },
  { id: "crash-zoom", name: "Crash Zoom", tag: "Viral Hook" },
  { id: "dolly-in", name: "Dolly Push-In", tag: "Cinema" },
  { id: "handheld", name: "Handheld Action", tag: "Gaming / Vlog" },
  { id: "whip-pan", name: "Whip Pan", tag: "High Energy" },
];

const FILM_LOOKS: Array<{ id: FilmLook; name: string; tint: string }> = [
  { id: "clean", name: "Natural 4K", tint: "transparent" },
  { id: "imax", name: "IMAX Warm", tint: "rgba(245, 158, 11, 0.14)" },
  { id: "noir", name: "Moody Noir", tint: "rgba(15, 23, 42, 0.35)" },
  { id: "cyberpunk", name: "Neon Cyber", tint: "rgba(168, 85, 247, 0.18)" },
  { id: "kodak", name: "35mm Kodak", tint: "rgba(234, 88, 12, 0.14)" },
];

export default function AiDirectorPage() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [usage, setUsage] = useState(getUserUsage());
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [duration, setDuration] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [aspect, setAspect] = useState<"9:16" | "16:9" | "1:1">("9:16");
  const [cameraMove, setCameraMove] = useState<CameraMove>("dolly-in");
  const [filmLook, setFilmLook] = useState<FilmLook>("imax");
  const [suspenseHook, setSuspenseHook] = useState(false);
  const [hookCaption, setHookCaption] = useState("WAIT FOR THE ENDING 🔥");
  const [prompt, setPrompt] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportUrl, setExportUrl] = useState<string | null>(null);
  const [status, setStatus] = useState("Upload a video, pick a Cinema Camera Move, or tell AI what to edit.");

  useEffect(() => {
    setUsage(getUserUsage());
  }, []);
  // Smooth 30fps Throttled Canvas Renderer (Zero React Re-render Lag)
  useEffect(() => {
    let rafId: number;
    let lastDraw = 0;

    const drawFrame = (now: number) => {
      rafId = requestAnimationFrame(drawFrame);
      if (now - lastDraw < 32) return; // Cap at ~30fps for zero phone lag
      lastDraw = now;

      const v = videoRef.current;
      const c = canvasRef.current;
      if (!v || !c) return;
      const ctx = c.getContext("2d");
      if (!ctx) return;

      const dims =
        aspect === "9:16"
          ? { w: 720, h: 1280 }
          : aspect === "1:1"
          ? { w: 720, h: 720 }
          : { w: 1280, h: 720 };

      if (c.width !== dims.w || c.height !== dims.h) {
        c.width = dims.w;
        c.height = dims.h;
      }

      ctx.fillStyle = "#06080f";
      ctx.fillRect(0, 0, dims.w, dims.h);

      if (v.videoWidth) {
        const t = v.currentTime || 0;
        let zoom = 1;
        let offX = 0;
        let offY = 0;

        if (cameraMove === "crash-zoom") {
          const cycle = t % 4;
          zoom = cycle < 0.45 ? 1 + (cycle / 0.45) * 0.28 : 1.28 - ((cycle - 0.45) / 3.55) * 0.28;
        } else if (cameraMove === "dolly-in") {
          zoom = 1 + Math.min(0.22, (t / (duration || 10)) * 0.22);
        } else if (cameraMove === "handheld") {
          zoom = 1.08;
          offX = Math.sin(t * 7) * 10;
          offY = Math.cos(t * 5.5) * 8;
        } else if (cameraMove === "whip-pan") {
          const cycle = t % 5;
          zoom = 1.12;
          if (cycle < 0.35) offX = Math.sin((cycle / 0.35) * Math.PI) * 55;
        }

        const cover = Math.max(dims.w / v.videoWidth, dims.h / v.videoHeight) * zoom;
        const dw = v.videoWidth * cover;
        const dh = v.videoHeight * cover;
        ctx.drawImage(v, (dims.w - dw) / 2 + offX, (dims.h - dh) / 2 + offY, dw, dh);

        // Fast GPU Film Tint Overlay (Zero CPU filter lag)
        const activeFilm = FILM_LOOKS.find((f) => f.id === filmLook);
        if (activeFilm && activeFilm.tint !== "transparent") {
          ctx.fillStyle = activeFilm.tint;
          ctx.fillRect(0, 0, dims.w, dims.h);
        }

        if (suspenseHook && t < 4.5) {
          ctx.fillStyle = "rgba(245, 158, 11, 0.94)";
          ctx.beginPath();
          ctx.roundRect(dims.w * 0.1, dims.h * 0.1, dims.w * 0.8, 52, 14);
          ctx.fill();
          ctx.fillStyle = "#000";
          ctx.font = "900 22px system-ui, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(hookCaption.toUpperCase(), dims.w / 2, dims.h * 0.1 + 26, dims.w * 0.74);
        }

        if (usage.limits.watermark) {
          ctx.font = "700 16px system-ui, sans-serif";
          ctx.textAlign = "right";
          ctx.fillStyle = "rgba(255,255,255,0.65)";
          ctx.fillText("Made with EditNova AI", dims.w - 18, dims.h - 20);
        }
      }
    };

    rafId = requestAnimationFrame(drawFrame);
    return () => cancelAnimationFrame(rafId);
  }, [aspect, cameraMove, filmLook, suspenseHook, hookCaption, duration, usage]);

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    const v = videoRef.current;
    if (!f || !v) return;
    v.pause();
    setIsPlaying(false);
    setVideoFile(f);
    setExportUrl(null);
    v.src = URL.createObjectURL(f);
    v.load();
  };

  const togglePlay = async () => {
    const v = videoRef.current;
    if (!v || !duration) return setStatus("Upload a video first.");
    if (!v.paused) {
      v.pause();
      setIsPlaying(false);
      return;
    }
    if (v.currentTime >= duration - 0.15) v.currentTime = 0;
    try {
      await v.play();
      setIsPlaying(true);
    } catch {
      setStatus("Tap video upload again to enable playback.");
    }
  };

    const getPromptCost = (text: string) => {
    if (/everything|viral|full edit|poora|sab kuch/i.test(text)) return 10;
    if (/zoom|dolly|pan|camera|hook|suspense/i.test(text)) return 5;
    return 2;
  };

  const applyAiPrompt = async () => {
    if (!prompt.trim() || !duration) return setStatus("Upload a video and type your instruction first.");
    const cost = getPromptCost(prompt);
    if (!spendAiCredits(cost)) return setStatus(`Requires ${cost} AI Credits! Upgrade your monthly plan.`);
    setUsage(getUserUsage());
    setAiLoading(true);
    setStatus(`AI Director is applying your ${cost}-credit edit...`);
    try {
      const res = await fetch("/api/ai-edit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "video", prompt, duration }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "AI error");
      if (data.addSuspenseHook) setSuspenseHook(true);
      if (data.cameraMove) setCameraMove(data.cameraMove);
      if (data.filmLook) setFilmLook(data.filmLook);
      if (data.look?.shape && data.look.shape !== "original") setAspect(data.look.shape);
      if (Array.isArray(data.captions) && data.captions[0]?.text) {
        setHookCaption(data.captions[0].text);
        setSuspenseHook(true);
      }
      setStatus(data.note || "Cinema AI style applied!");
    } catch (err: any) {
      setStatus(err.message || "Could not run AI.");
    } finally {
      setAiLoading(false);
    }
  };

  const exportCinemaVideo = async () => {
    const c = canvasRef.current;
    const v = videoRef.current;
    if (!c || !v || !duration || exporting) return;
    if (!usage.canExport) {
      window.location.href = "/pricing";
      return;
    }
    setExporting(true);
    setExportUrl(null);
    setStatus("Exporting Cinema AI video...");
    v.pause();
    v.currentTime = 0;
    await new Promise((r) => setTimeout(r, 300));

    const mime = ["video/mp4", "video/webm"].find((t) => MediaRecorder.isTypeSupported(t)) || "";
    const stream = c.captureStream(30);
    const chunks: Array<BlobPart> = [];
    const rec = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: 7_500_000 });
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      setExportUrl(URL.createObjectURL(new Blob(chunks, { type: rec.mimeType })));
      setExporting(false);
      setIsPlaying(false);
      recordVideoExport();
      setUsage(getUserUsage());
      setStatus("Export complete! Tap Download below.");
    };

    rec.start();
    await v.play();
    setIsPlaying(true);
    v.onended = () => {
      if (rec.state !== "inactive") rec.stop();
    };
  };
  return (
    <div style={{ minHeight: "100vh", background: "radial-gradient(circle at top, #111827 0%, #05070c 65%)", color: "#f8fafc", padding: "14px 16px" }}>
      <div style={{ maxWidth: 1040, margin: "0 auto", display: "flex", flexDirection: "column", gap: 16 }}>
        {/* Modern Glass Header */}
        <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "rgba(15, 23, 42, 0.65)", backdropFilter: "blur(16px)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 16, padding: "10px 14px" }}>
          <Link href="/dashboard" style={{ color: "#cbd5e1", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 700 }}>
            <ArrowLeft size={16} /> Dashboard
          </Link>
          <span style={{ fontSize: 12, fontWeight: 800, color: "#f59e0b" }}>
            AI Credits: {usage.limits.maxCredits - usage.creditsUsed}
          </span>
          <button
            onClick={exportCinemaVideo}
            disabled={exporting}
            style={{ background: "linear-gradient(135deg, #f59e0b, #ea580c)", color: "#000", border: 0, borderRadius: 10, padding: "8px 16px", fontWeight: 900, fontSize: 13, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6 }}
          >
            <Download size={15} /> {exporting ? "Rendering..." : "Export"}
          </button>
        </header>

        {exportUrl && (
          <a href={exportUrl} download={`editnova_cinema_${Date.now()}.webm`} style={{ background: "#10b981", color: "#000", textDecoration: "none", borderRadius: 12, padding: "12px", fontWeight: 900, textAlign: "center", fontSize: 14 }}>
            Download Your AI Video
          </a>
        )}

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 18, alignItems: "start" }}>
          {/* Left: Crisp Live Preview Stage */}
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ background: "#000", borderRadius: 20, overflow: "hidden", border: "1px solid rgba(255,255,255,0.1)", boxShadow: "0 20px 50px rgba(0,0,0,0.6)", display: "flex", justifyContent: "center" }}>
              <canvas ref={canvasRef} style={{ maxHeight: "48vh", maxWidth: "100%", objectFit: "contain" }} />
            </div>

            <div style={{ display: "flex", gap: 8, justifyContent: "space-between", alignItems: "center" }}>
              <label style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 12, padding: "10px 14px", fontSize: 13, fontWeight: 700, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6 }}>
                <Upload size={15} color="#f59e0b" /> {videoFile ? "Change Video" : "Upload Video"}
                <input type="file" accept="video/*" onChange={handleUpload} style={{ display: "none" }} />
              </label>

              <button
                onClick={togglePlay}
                style={{ background: "#f8fafc", color: "#000", border: 0, borderRadius: 12, padding: "10px 18px", fontWeight: 800, fontSize: 13, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6 }}
              >
                {isPlaying ? <Pause size={15} /> : <Play size={15} />} {isPlaying ? "Pause" : "Play"}
              </button>

              <div style={{ display: "flex", gap: 4 }}>
                {(["9:16", "16:9", "1:1"] as const).map((r) => (
                  <button
                    key={r}
                    onClick={() => setAspect(r)}
                    style={{ background: aspect === r ? "#f59e0b" : "rgba(255,255,255,0.06)", color: aspect === r ? "#000" : "#cbd5e1", border: 0, borderRadius: 8, padding: "8px 10px", fontSize: 11, fontWeight: 800, cursor: "pointer" }}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Higgsfield-Style Visual Cinema Cards & AI Prompt */}
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {/* AI Prompt Box */}
            <div style={glassCard}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8, fontSize: 13, fontWeight: 800, color: "#f59e0b" }}>
                <Sparkles size={16} /> AI Director (Simple English / Hinglish)
              </div>
              <textarea
                rows={2}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder='Type anything: "add suspense hook, crash zoom, and make viral reel"'
                style={{ width: "100%", boxSizing: "border-box", background: "rgba(0,0,0,0.45)", color: "#fff", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 12, padding: 10, fontSize: 13, marginBottom: 8 }}
              />
              <button
                onClick={applyAiPrompt}
                disabled={aiLoading}
                style={{ width: "100%", background: "linear-gradient(135deg, #f59e0b, #ea580c)", color: "#000", border: 0, borderRadius: 12, padding: "11px", fontWeight: 900, fontSize: 13, cursor: "pointer" }}
              >
                {aiLoading ? "Directing Scene..." : `Apply AI Magic (${getPromptCost(prompt)} Credits)`}
              </button>
            </div>

            {/* Cinema Camera Motion Cards */}
            <div style={glassCard}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 10, fontSize: 13, fontWeight: 800 }}>
                <Camera size={16} color="#38bdf8" /> Cinema Camera Motion
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 8 }}>
                {CAMERA_MOVES.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => setCameraMove(m.id)}
                    style={{
                      background: cameraMove === m.id ? "rgba(56, 189, 248, 0.18)" : "rgba(255,255,255,0.04)",
                      border: cameraMove === m.id ? "1px solid #38bdf8" : "1px solid rgba(255,255,255,0.08)",
                      borderRadius: 12,
                      padding: "10px",
                      textAlign: "left",
                      color: "#fff",
                      cursor: "pointer",
                    }}
                  >
                    <div style={{ fontSize: 12, fontWeight: 800 }}>{m.name}</div>
                    <div style={{ fontSize: 10, color: "#94a3b8", marginTop: 2 }}>{m.tag}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Film Stock Looks */}
            <div style={glassCard}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 10, fontSize: 13, fontWeight: 800 }}>
                <Film size={16} color="#a855f7" /> Studio Film Look
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {FILM_LOOKS.map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setFilmLook(f.id)}
                    style={{
                      background: filmLook === f.id ? "#a855f7" : "rgba(255,255,255,0.05)",
                      color: filmLook === f.id ? "#fff" : "#cbd5e1",
                      border: 0,
                      borderRadius: 10,
                      padding: "8px 12px",
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    {f.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Suspense Hook Banner Toggle */}
            <div style={glassCard}>
              <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 13, fontWeight: 800, cursor: "pointer" }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <Flame size={16} color="#f59e0b" /> Opening Suspense Hook Banner
                </span>
                <input type="checkbox" checked={suspenseHook} onChange={(e) => setSuspenseHook(e.target.checked)} />
              </label>
              {suspenseHook && (
                <input
                  type="text"
                  value={hookCaption}
                  onChange={(e) => setHookCaption(e.target.value)}
                  style={{ width: "100%", boxSizing: "border-box", marginTop: 8, background: "rgba(0,0,0,0.45)", color: "#fff", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 10, padding: "8px 10px", fontSize: 13 }}
                />
              )}
            </div>

            <div style={{ fontSize: 12, color: "#fbbf24" }}>{status}</div>
          </div>
        </div>
      </div>

      {/* Hardware-Active Hidden Video (Never display:none so mobile GPU decodes smoothly) */}
      <video
        ref={videoRef}
        onLoadedMetadata={() => {
          const v = videoRef.current;
          if (!v) return;
          setDuration(isFinite(v.duration) ? v.duration : 0);
          v.currentTime = 0.01;
          setStatus("Video ready! Tap Play or apply a Cinema AI preset.");
        }}
        onEnded={() => setIsPlaying(false)}
        playsInline
        style={{ position: "fixed", width: 2, height: 2, opacity: 0.001, pointerEvents: "none" }}
      />
    </div>
  );
}

const glassCard: React.CSSProperties = {
  background: "rgba(15, 23, 42, 0.55)",
  backdropFilter: "blur(16px)",
  border: "1px solid rgba(255,255,255,0.08)",
  borderRadius: 18,
  padding: 14,
};

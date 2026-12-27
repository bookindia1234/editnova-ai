"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Play, Pause, Upload, Camera, Palette, Flame, Sparkles } from "lucide-react";
import { getUserUsage, recordVideoExport, applyServerBilling } from "@/utils/projectStore";
import { getAuthHeaders } from "@/utils/supabase";

type CameraMove = "none" | "crash-zoom" | "dolly-in" | "handheld" | "whip-pan";
type FilmLook = "clean" | "imax" | "noir" | "cyberpunk" | "kodak";

const CAMERA_MOVES: Array<{ id: CameraMove; name: string }> = [
  { id: "none", name: "Static" },
  { id: "crash-zoom", name: "Crash Zoom" },
  { id: "dolly-in", name: "Dolly In" },
  { id: "handheld", name: "Handheld" },
  { id: "whip-pan", name: "Whip Pan" },
];

const FILM_LOOKS: Array<{ id: FilmLook; name: string; bg: string; tint: string }> = [
  { id: "clean", name: "None", bg: "#333", tint: "transparent" },
  { id: "imax", name: "Warm", bg: "#7a4a2a", tint: "rgba(245, 158, 11, 0.14)" },
  { id: "noir", name: "Noir", bg: "#2b2b2b", tint: "rgba(15, 23, 42, 0.35)" },
  { id: "cyberpunk", name: "Neon", bg: "#581c87", tint: "rgba(168, 85, 247, 0.18)" },
  { id: "kodak", name: "Film", bg: "#46606e", tint: "rgba(234, 88, 12, 0.14)" },
];

export default function NativeAiDirectorPage() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [usage, setUsage] = useState(getUserUsage());
  const [duration, setDuration] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [aspect, setAspect] = useState<"9:16" | "16:9" | "1:1">("9:16");
  const [cameraMove, setCameraMove] = useState<CameraMove>("dolly-in");
  const [filmLook, setFilmLook] = useState<FilmLook>("imax");
  const [suspenseHook, setSuspenseHook] = useState(false);
  const [hookCaption, setHookCaption] = useState("WAIT FOR THE ENDING 🔥");
  const [tab, setTab] = useState<"AI" | "Camera" | "Filter" | "Hook">("AI");
  const [prompt, setPrompt] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportUrl, setExportUrl] = useState<string | null>(null);
  const [status, setStatus] = useState("");

  useEffect(() => {
    setUsage(getUserUsage());
  }, []);

  const getPromptCost = (text: string) => {
    if (/everything|viral|full edit|poora|sab kuch/i.test(text)) return 10;
    if (/zoom|dolly|pan|camera|hook|suspense/i.test(text)) return 5;
    return 2;
  };
  useEffect(() => {
    let rafId: number;
    let lastDraw = 0;

    const drawFrame = (now: number) => {
      rafId = requestAnimationFrame(drawFrame);
      if (now - lastDraw < 32) return;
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

      ctx.fillStyle = "#131313";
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

        const activeFilm = FILM_LOOKS.find((f) => f.id === filmLook);
        if (activeFilm && activeFilm.tint !== "transparent") {
          ctx.fillStyle = activeFilm.tint;
          ctx.fillRect(0, 0, dims.w, dims.h);
        }

        if (suspenseHook && t < 4.5) {
          ctx.fillStyle = "#ffb300";
          ctx.beginPath();
          ctx.roundRect(dims.w * 0.1, dims.h * 0.1, dims.w * 0.8, 52, 14);
          ctx.fill();
          ctx.fillStyle = "#000";
          ctx.font = "900 22px Inter, system-ui, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(hookCaption.toUpperCase(), dims.w / 2, dims.h * 0.1 + 26, dims.w * 0.74);
        }

        if (usage.limits.watermark) {
          ctx.font = "700 16px Inter, system-ui, sans-serif";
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
    setExportUrl(null);
    v.src = URL.createObjectURL(f);
    v.load();
  };

  const togglePlay = async () => {
    const v = videoRef.current;
    if (!v || !duration) return setStatus("Select video first");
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
      setStatus("Tap Play again");
    }
  };

    const applyAiPrompt = async (customText?: string) => {
    const q = (customText || prompt).trim();
    if (!q || !duration) return setStatus("Select video & enter prompt");
    const cost = getPromptCost(q);
    setAiLoading(true);
    setStatus(`Applying (${cost} credits)...`);
    try {
      const res = await fetch("/api/ai-edit", {
        method: "POST",
        headers: await getAuthHeaders(),
        body: JSON.stringify({ mode: "video", prompt: q, duration }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "AI error");
      applyServerBilling(data.billing);
      setUsage(getUserUsage());
  const applyAiPrompt = async (customText?: string) => {
    const q = (customText || prompt).trim();
    if (!q || !duration) return setStatus("Select video & enter prompt");
    const cost = getPromptCost(q);
    setAiLoading(true);
    setStatus(`Applying (${cost} credits)...`);
    try {
      const res = await fetch("/api/ai-edit", {
        method: "POST",
        headers: await getAuthHeaders(),
        body: JSON.stringify({ mode: "video", prompt: q, duration }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "AI error");
      applyServerBilling(data.billing);
      setUsage(getUserUsage());
      if (data.addSuspenseHook) setSuspenseHook(true);
      if (data.cameraMove) setCameraMove(data.cameraMove);
      if (data.filmLook) setFilmLook(data.filmLook);
      if (data.look?.shape && data.look.shape !== "original") setAspect(data.look.shape);
      if (Array.isArray(data.captions) && data.captions[0]?.text) {
        setHookCaption(data.captions[0].text);
        setSuspenseHook(true);
      }
      setStatus(data.note || "Done");
    } catch (err: any) {
      setStatus(err.message || "AI error");
    } finally {
      setAiLoading(false);
    }
  };

  const handleSaveExport = async () => {
    const c = canvasRef.current;
    const v = videoRef.current;
    if (!c || !v || !duration || exporting) return setStatus("Select video first");
    if (!usage.canExport) {
      window.location.href = "/pricing";
      return;
    }
    setExporting(true);
    setExportUrl(null);
    setStatus("Saving...");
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
      setStatus("Saved");
    };
    rec.start();
    await v.play();
    setIsPlaying(true);
    v.onended = () => {
      if (rec.state !== "inactive") rec.stop();
    };
  };
  return (
    <div style={{ width: "100%", maxWidth: 460, height: "100dvh", margin: "0 auto", display: "flex", flexDirection: "column", background: "#131313", color: "#fff", fontFamily: "Inter, system-ui, sans-serif", overflow: "hidden" }}>
      <style>{`
        @keyframes up { from { transform: translateY(32px); opacity: 0; } }
        .en-panel { animation: up .22s ease-out; }
      `}</style>

      {/* Top Bar: Cancel | Ratio ▾ | Save */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 18px" }}>
        <Link href="/dashboard" style={{ textDecoration: "none", color: "#fff", fontSize: 13, minHeight: 40, display: "inline-flex", alignItems: "center", background: "#2b2b2b", borderRadius: 22, padding: "0 16px", fontWeight: 600 }}>
          Cancel
        </Link>
        <button
          onClick={() => setAspect((a) => (a === "9:16" ? "16:9" : a === "16:9" ? "1:1" : "9:16"))}
          style={{ minHeight: 40, border: 0, background: "none", color: "#ddd", fontSize: 14, fontWeight: 600, cursor: "pointer" }}
        >
          {aspect} ▾
        </button>
        <button
          onClick={handleSaveExport}
          disabled={exporting}
          style={{ border: 0, minHeight: 40, background: "#ffb300", color: "#000", fontWeight: 700, fontSize: 13, borderRadius: 22, padding: "0 22px", cursor: "pointer" }}
        >
          {exporting ? "..." : "Save"}
        </button>
      </div>

      {/* Video Screen Stage */}
      <div style={{ flex: 1, minHeight: 0, margin: "0 18px", background: "#1a1a1a", borderRadius: 14, display: "flex", alignItems: "center", justifyContent: "center", position: "relative", overflow: "hidden" }}>
        {duration > 0 ? (
          <canvas ref={canvasRef} style={{ maxHeight: "100%", maxWidth: "100%", objectFit: "contain" }} />
        ) : (
          <label style={{ background: "#2b2b2b", padding: "14px 22px", borderRadius: 24, fontSize: 14, fontWeight: 600, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 8 }}>
            <Upload size={16} color="#ffb300" /> + Select video
            <input type="file" accept="video/*" onChange={handleUpload} style={{ display: "none" }} />
          </label>
        )}

        {exportUrl && (
          <a href={exportUrl} download={`editnova_ai_${Date.now()}.webm`} style={{ position: "absolute", bottom: 12, background: "#ffb300", color: "#000", textDecoration: "none", padding: "10px 20px", borderRadius: 22, fontWeight: 700, fontSize: 13 }}>
            Download video
          </a>
        )}
      </div>

      {/* Transport Row */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "4px 20px", fontSize: 12, color: "#aaa" }}>
        <span>Credits: <strong style={{ color: "#ffb300" }}>{usage.limits.maxCredits - usage.creditsUsed}</strong></span>
        <button onClick={togglePlay} aria-label="Play" style={{ border: 0, background: "none", color: "#fff", minHeight: 44, cursor: "pointer" }}>
          {isPlaying ? <Pause size={22} /> : <Play size={22} />}
        </button>
        <label style={{ cursor: "pointer", padding: 6 }} title="Change video">
          <Upload size={17} color="#aaa" />
          <input type="file" accept="video/*" onChange={handleUpload} style={{ display: "none" }} />
        </label>
      </div>

      {/* 265px Bottom Drawer */}
      <div style={{ height: 265, background: "#1d1d1d", display: "flex", flexDirection: "column", justifyContent: "space-between", paddingTop: 14 }}>
        {status && <div style={{ textAlign: "center", fontSize: 11, color: "#ffb300" }}>{status}</div>}

        {tab === "AI" && (
          <div className="en-panel" style={{ display: "flex", flexDirection: "column", gap: 12, padding: "0 16px" }}>
            <div style={{ display: "flex", gap: 10, overflowX: "auto" }}>
              <button onClick={() => applyAiPrompt("Do everything to make this video viral")} style={tileBtn}>Full Viral (10)</button>
              <button onClick={() => applyAiPrompt("Add crash zoom camera motion")} style={tileBtn}>Crash Zoom (5)</button>
              <button onClick={() => applyAiPrompt("Add suspense hook at start")} style={tileBtn}>Hook (5)</button>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <input
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Type your edit…"
                style={{ ...pillInput, flex: 1 }}
              />
              <button
                onClick={() => applyAiPrompt()}
                disabled={aiLoading}
                style={{ border: 0, borderRadius: 24, background: "#ffb300", color: "#000", fontWeight: 700, padding: "0 16px", fontSize: 13, cursor: "pointer" }}
              >
                {aiLoading ? "..." : `${getPromptCost(prompt)} Cr`}
              </button>
            </div>
          </div>
        )}

        {tab === "Camera" && (
          <div className="en-panel" style={{ display: "flex", gap: 10, overflowX: "auto", padding: "8px 16px" }}>
            {CAMERA_MOVES.map((m) => (
              <button
                key={m.id}
                onClick={() => setCameraMove(m.id)}
                style={{ ...tileBtn, border: cameraMove === m.id ? "2px solid #ffb300" : "none" }}
              >
                {m.name}
              </button>
            ))}
          </div>
        )}

        {tab === "Filter" && (
          <div className="en-panel" style={{ display: "flex", gap: 10, overflowX: "auto", padding: "8px 16px" }}>
            {FILM_LOOKS.map((f) => (
              <button
                key={f.id}
                onClick={() => setFilmLook(f.id)}
                style={{ ...tileBtn, background: f.bg, border: filmLook === f.id ? "2px solid #ffb300" : "none" }}
              >
                {f.name}
              </button>
            ))}
          </div>
        )}

        {tab === "Hook" && (
          <div className="en-panel" style={{ display: "flex", flexDirection: "column", gap: 12, padding: "0 16px" }}>
            <button
              onClick={() => setSuspenseHook((s) => !s)}
              style={{ ...tileBtn, width: "100%", height: 48, background: suspenseHook ? "#ffb300" : "#333", color: suspenseHook ? "#000" : "#fff", fontWeight: 700 }}
            >
              {suspenseHook ? "Hook Banner: ON" : "Turn ON Hook Banner"}
            </button>
            <input
              value={hookCaption}
              onChange={(e) => setHookCaption(e.target.value)}
              placeholder="Hook headline…"
              style={pillInput}
            />
          </div>
        )}

        {/* Bottom 4 Native Tabs */}
        <div style={{ display: "flex", justifyContent: "space-around", borderTop: "1px solid #2b2b2b" }}>
          {[
            { id: "AI" as const, icon: <Sparkles size={20} /> },
            { id: "Camera" as const, icon: <Camera size={20} /> },
            { id: "Filter" as const, icon: <Palette size={20} /> },
            { id: "Hook" as const, icon: <Flame size={20} /> },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              style={{
                border: 0,
                background: "none",
                width: 64,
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
        onLoadedMetadata={() => {
          const v = videoRef.current;
          if (!v) return;
          setDuration(isFinite(v.duration) ? v.duration : 0);
          v.currentTime = 0.01;
        }}
        onEnded={() => setIsPlaying(false)}
        playsInline
        style={{ position: "fixed", width: 2, height: 2, opacity: 0.001, pointerEvents: "none" }}
      />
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

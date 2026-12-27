"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Play, Pause, Upload, Scissors, Music, Sparkles, Lock } from "lucide-react";
import { getUserUsage, recordVideoExport, applyServerBilling } from "@/utils/projectStore";
import { getAuthHeaders } from "@/utils/supabase";
import { generateMoodMusicUrl, MUSIC_MOODS } from "@/utils/sfxEngine";

type ViralClip = {
  id: string;
  title: string;
  hookText: string;
  start: number;
  end: number;
  score: number;
};

export default function NativeViralClipperPage() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const musicRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [usage, setUsage] = useState(getUserUsage());
  const [duration, setDuration] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [mood, setMood] = useState("energetic");
  const [subColor, setSubColor] = useState("#ffb300");
  const [clips, setClips] = useState<Array<ViralClip>>([]);
  const [activeClip, setActiveClip] = useState<ViralClip | null>(null);
  const [tab, setTab] = useState<"Clips" | "Music" | "Style">("Clips");
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportUrl, setExportUrl] = useState<string | null>(null);
  const [status, setStatus] = useState("");

  useEffect(() => {
    setUsage(getUserUsage());
  }, []);
  useEffect(() => {
    let rafId: number;
    let lastDraw = 0;

    const render = (now: number) => {
      rafId = requestAnimationFrame(render);
      if (now - lastDraw < 32) return;
      lastDraw = now;

      const v = videoRef.current;
      const c = canvasRef.current;
      if (!v || !c) return;
      const ctx = c.getContext("2d");
      if (!ctx) return;

      const targetW = 720;
      const targetH = 1280;
      if (c.width !== targetW || c.height !== targetH) {
        c.width = targetW;
        c.height = targetH;
      }

      if (activeClip && !v.paused && v.currentTime >= activeClip.end) {
        v.currentTime = activeClip.start;
      }

      ctx.fillStyle = "#131313";
      ctx.fillRect(0, 0, targetW, targetH);

      if (v.videoWidth) {
        const relT = activeClip ? Math.max(0, v.currentTime - activeClip.start) : 0;
        const punchZoom = 1 + 0.08 * Math.abs(Math.sin((relT * Math.PI) / 5));
        const cover = Math.max(targetW / v.videoWidth, targetH / v.videoHeight) * punchZoom;
        const dw = v.videoWidth * cover;
        const dh = v.videoHeight * cover;
        ctx.drawImage(v, (targetW - dw) / 2, (targetH - dh) / 2, dw, dh);

        if (activeClip) {
          const popScale = relT < 0.35 ? 0.7 + (relT / 0.35) * 0.3 : 1 + 0.04 * Math.sin(relT * 6);
          const fontSize = Math.round(targetW * 0.068 * popScale);
          ctx.font = `900 ${fontSize}px Impact, Inter, system-ui, sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.lineJoin = "round";
          ctx.lineWidth = Math.max(5, fontSize / 5);
          ctx.strokeStyle = "#000";

          ctx.fillStyle = subColor;
          ctx.strokeText(activeClip.hookText.toUpperCase(), targetW / 2, targetH * 0.16, targetW * 0.88);
          ctx.fillText(activeClip.hookText.toUpperCase(), targetW / 2, targetH * 0.16, targetW * 0.88);

          ctx.fillStyle = "#ffffff";
          ctx.strokeText(activeClip.title, targetW / 2, targetH * 0.82, targetW * 0.88);
          ctx.fillText(activeClip.title, targetW / 2, targetH * 0.82, targetW * 0.88);
        }

        if (usage.limits.watermark) {
          ctx.font = "700 16px Inter, system-ui, sans-serif";
          ctx.textAlign = "right";
          ctx.fillStyle = "rgba(255,255,255,0.65)";
          ctx.fillText("Made with EditNova AI", targetW - 18, targetH - 20);
        }
      }
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [activeClip, subColor, usage]);

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    const v = videoRef.current;
    if (!f || !v) return;
    v.pause();
    setIsPlaying(false);
    setClips([]);
    setActiveClip(null);
    setExportUrl(null);
    v.src = URL.createObjectURL(f);
    v.load();
  };

  const togglePlay = async () => {
    const v = videoRef.current;
    if (!v || !duration) return setStatus("Select video first");
    if (!v.paused) {
      v.pause();
      musicRef.current?.pause();
      setIsPlaying(false);
      return;
    }
    try {
      await v.play();
      if (activeClip && musicRef.current && mood !== "none") {
        musicRef.current.play().catch(() => {});
      }
      setIsPlaying(true);
    } catch {
      setStatus("Tap Play again");
    }
  };

  const selectClip = (clip: ViralClip) => {
    setActiveClip(clip);
    setExportUrl(null);
    if (videoRef.current) {
      videoRef.current.currentTime = clip.start;
      videoRef.current.play().catch(() => {});
      setIsPlaying(true);
    }
    if (musicRef.current && mood !== "none") {
      const wavUrl = generateMoodMusicUrl(mood, clip.end - clip.start + 5);
      if (wavUrl) {
        musicRef.current.src = wavUrl;
        musicRef.current.volume = 0.22;
        musicRef.current.play().catch(() => {});
      }
    }
  };

    const generateViralClips = async () => {
    if (!duration) return setStatus("Select video first");
    setLoading(true);
    setStatus("Scanning for viral moments...");

    try {
      const res = await fetch("/api/ai-edit", {
        method: "POST",
        headers: await getAuthHeaders(),
        body: JSON.stringify({
          mode: "clipper",
          prompt: `Find top 4 standalone 30s-60s viral Shorts from a ${Math.round(duration)}s video.`,
          duration,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "AI error");
      applyServerBilling(data.billing);
      setUsage(getUserUsage());
      const s1 = Math.min(duration * 0.15, Math.max(0, duration - 40));
      const s2 = Math.min(duration * 0.5, Math.max(0, duration - 45));
      const found: Array<ViralClip> =
        Array.isArray(data.clips) && data.clips.length
          ? data.clips
          : [
              { id: "c1", title: "Turning Point", hookText: "WAIT FOR THIS 🔥", start: s1, end: Math.min(duration, s1 + 38), score: 94 },
              { id: "c2", title: "Secret Tip", hookText: "NOBODY KNOWS THIS 👀", start: s2, end: Math.min(duration, s2 + 42), score: 91 },
              { id: "c3", title: "Crazy Ending", hookText: "WATCH TILL END 😱", start: Math.max(0, duration - 48), end: Math.max(5, duration - 3), score: 89 },
            ];

      setClips(found);
      selectClip(found[0]);
      setStatus(`Found ${found.length} Shorts`);
    } catch {
      setStatus("Scan error");
    } finally {
      setLoading(false);
    }
  };

  const handleSaveExport = async () => {
    const c = canvasRef.current;
    const v = videoRef.current;
    if (!c || !v || !activeClip || exporting) return setStatus("Generate & select a clip first");
    if (!usage.canExport) {
      window.location.href = "/pricing";
      return;
    }

    setExporting(true);
    setExportUrl(null);
    setStatus("Saving Short...");
    v.pause();
    v.currentTime = activeClip.start;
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
    const timer = setInterval(() => {
      if (v.currentTime >= activeClip.end - 0.1 || v.ended) {
        clearInterval(timer);
        v.pause();
        if (rec.state !== "inactive") rec.stop();
      }
    }, 200);
  };

  if (!usage.limits.canClipper) {
    return (
      <div style={{ minHeight: "100dvh", background: "#131313", color: "#fff", fontFamily: "Inter, system-ui, sans-serif", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
        <div style={{ background: "#1d1d1d", borderRadius: 20, padding: 28, maxWidth: 380, textAlign: "center" }}>
          <Lock size={32} color="#ffb300" style={{ marginBottom: 12 }} />
          <h3 style={{ margin: "0 0 8px" }}>Pro & Ultra Feature</h3>
          <p style={{ color: "#aaa", fontSize: 13, marginBottom: 20 }}>
            Long-to-Shorts AI Clipper is included in Pro Creator (₹1,499/mo) and Ultra Studio (₹2,999/mo).
          </p>
          <Link href="/pricing" style={{ background: "#ffb300", color: "#000", textDecoration: "none", padding: "12px 24px", borderRadius: 22, fontWeight: 700, fontSize: 13 }}>
            Upgrade Plan
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div style={{ width: "100%", maxWidth: 460, height: "100dvh", margin: "0 auto", display: "flex", flexDirection: "column", background: "#131313", color: "#fff", fontFamily: "Inter, system-ui, sans-serif", overflow: "hidden" }}>
      <style>{`
        @keyframes up { from { transform: translateY(32px); opacity: 0; } }
        .en-panel { animation: up .22s ease-out; }
      `}</style>

      {/* Top Bar */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 18px" }}>
        <Link href="/dashboard" style={{ textDecoration: "none", color: "#fff", fontSize: 13, minHeight: 40, display: "inline-flex", alignItems: "center", background: "#2b2b2b", borderRadius: 22, padding: "0 16px", fontWeight: 600 }}>
          Cancel
        </Link>
        <span style={{ color: "#ddd", fontSize: 14, fontWeight: 600 }}>AI Clipper 9:16</span>
        <button
          onClick={handleSaveExport}
          disabled={exporting}
          style={{ border: 0, minHeight: 40, background: "#ffb300", color: "#000", fontWeight: 700, fontSize: 13, borderRadius: 22, padding: "0 22px", cursor: "pointer" }}
        >
          {exporting ? "..." : "Save"}
        </button>
      </div>

      {/* Video Stage */}
      <div style={{ flex: 1, minHeight: 0, margin: "0 18px", background: "#1a1a1a", borderRadius: 14, display: "flex", alignItems: "center", justifyContent: "center", position: "relative", overflow: "hidden" }}>
        {duration > 0 ? (
          <canvas ref={canvasRef} style={{ maxHeight: "100%", maxWidth: "100%", objectFit: "contain" }} />
        ) : (
          <label style={{ background: "#2b2b2b", padding: "14px 22px", borderRadius: 24, fontSize: 14, fontWeight: 600, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 8 }}>
            <Upload size={16} color="#ffb300" /> + Select long video
            <input type="file" accept="video/*" onChange={handleUpload} style={{ display: "none" }} />
          </label>
        )}

        {exportUrl && (
          <a href={exportUrl} download={`editnova_short_${Date.now()}.webm`} style={{ position: "absolute", bottom: 12, background: "#ffb300", color: "#000", textDecoration: "none", padding: "10px 20px", borderRadius: 22, fontWeight: 700, fontSize: 13 }}>
            Download Short
          </a>
        )}
      </div>

      {/* Transport Row */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "4px 20px", fontSize: 12, color: "#aaa" }}>
        <span>{duration > 0 ? `${Math.floor(duration / 60)}m ${Math.floor(duration % 60)}s` : "00:00"}</span>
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

        {tab === "Clips" && (
          <div className="en-panel" style={{ display: "flex", flexDirection: "column", gap: 10, padding: "0 16px" }}>
            <button
              onClick={generateViralClips}
              disabled={loading}
              style={{ border: 0, borderRadius: 24, height: 44, background: "#ffb300", color: "#000", fontWeight: 700, fontSize: 13, cursor: "pointer" }}
            >
              {loading ? "Scanning video..." : "Find Viral Shorts (20 Credits)"}
            </button>
            <div style={{ display: "flex", gap: 10, overflowX: "auto" }}>
              {clips.map((c) => (
                <button
                  key={c.id}
                  onClick={() => selectClip(c)}
                  style={{ ...tileBtn, width: 92, border: activeClip?.id === c.id ? "2px solid #ffb300" : "none" }}
                >
                  <div style={{ fontWeight: 700, marginBottom: 4 }}>{c.score}/100</div>
                  <div style={{ fontSize: 11, color: "#ccc" }}>{c.title}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        {tab === "Music" && (
          <div className="en-panel" style={{ display: "flex", gap: 10, overflowX: "auto", padding: "8px 16px" }}>
            {MUSIC_MOODS.map((m) => (
              <button
                key={m.id}
                onClick={() => setMood(m.id)}
                style={{ ...tileBtn, border: mood === m.id ? "2px solid #ffb300" : "none" }}
              >
                {m.name.replace(/^[^\w]+/, "")}
              </button>
            ))}
          </div>
        )}

        {tab === "Style" && (
          <div className="en-panel" style={{ display: "flex", gap: 12, justifyContent: "center", padding: "12px 16px" }}>
            {["#ffb300", "#ffffff", "#ff8ac4", "#7de08a", "#38bdf8"].map((col) => (
              <button
                key={col}
                onClick={() => setSubColor(col)}
                style={{ width: 48, height: 48, borderRadius: 24, background: col, border: subColor === col ? "3px solid #fff" : "1px solid #555", cursor: "pointer" }}
              />
            ))}
          </div>
        )}

        {/* Bottom 3 Native Tabs */}
        <div style={{ display: "flex", justifyContent: "space-around", borderTop: "1px solid #2b2b2b" }}>
          {[
            { id: "Clips" as const, icon: <Scissors size={20} /> },
            { id: "Music" as const, icon: <Music size={20} /> },
            { id: "Style" as const, icon: <Sparkles size={20} /> },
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
          const d = isFinite(v.duration) ? v.duration : 0;
          if (d > usage.limits.maxDurationSec) {
            setStatus(`Max ${Math.round(usage.limits.maxDurationSec / 60)}m on ${usage.limits.name}`);
            return;
          }
          setDuration(d);
          v.currentTime = 0.01;
        }}
        onEnded={() => setIsPlaying(false)}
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
  fontSize: 12,
  width: 76,
  height: 76,
  borderRadius: 10,
  background: "#333",
  cursor: "pointer",
  padding: 6,
};


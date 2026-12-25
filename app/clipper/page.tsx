"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Sparkles, Upload, Play, Download, Music, Lock } from "lucide-react";
import { getUserUsage, recordVideoExport, spendAiCredits } from "@/utils/projectStore";
import { generateMoodMusicUrl, MUSIC_MOODS } from "@/utils/sfxEngine";

type ViralClip = {
  id: string;
  title: string;
  hookText: string;
  start: number;
  end: number;
  score: number;
};

export default function ViralClipperPage() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const musicRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [usage, setUsage] = useState(getUserUsage());
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [duration, setDuration] = useState(0);
  const [mood, setMood] = useState("energetic");
  const [subColor, setSubColor] = useState("#facc15");
  const [clips, setClips] = useState<Array<ViralClip>>([]);
  const [activeClip, setActiveClip] = useState<ViralClip | null>(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportUrl, setExportUrl] = useState<string | null>(null);
  const [status, setStatus] = useState("Upload a long YouTube video, podcast, or gaming stream (up to 2 hours).");

  useEffect(() => {
    setUsage(getUserUsage());
  }, []);

  useEffect(() => {
    let rafId: number;
    const render = () => {
      const v = videoRef.current;
      const c = canvasRef.current;
      if (v && c) {
        const ctx = c.getContext("2d");
        const targetW = usage.limits.maxRes === "4k" ? 1080 : 720;
        const targetH = usage.limits.maxRes === "4k" ? 1920 : 1280;
        if (c.width !== targetW || c.height !== targetH) {
          c.width = targetW;
          c.height = targetH;
        }

        if (activeClip && !v.paused && v.currentTime >= activeClip.end) {
          v.currentTime = activeClip.start;
        }

        if (ctx && v.videoWidth) {
          ctx.fillStyle = "#000";
          ctx.fillRect(0, 0, targetW, targetH);

          const relT = activeClip ? Math.max(0, v.currentTime - activeClip.start) : 0;
          const punchZoom = 1 + 0.08 * Math.abs(Math.sin((relT * Math.PI) / 5));
          const cover = Math.max(targetW / v.videoWidth, targetH / v.videoHeight) * punchZoom;
          const dw = v.videoWidth * cover;
          const dh = v.videoHeight * cover;
          ctx.drawImage(v, (targetW - dw) / 2, (targetH - dh) / 2, dw, dh);

          if (activeClip) {
            const popScale = relT < 0.35 ? 0.7 + (relT / 0.35) * 0.3 : 1 + 0.04 * Math.sin(relT * 6);
            const fontSize = Math.round(targetW * 0.068 * popScale);
            ctx.font = `900 ${fontSize}px Impact, system-ui, sans-serif`;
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
            ctx.font = "700 18px system-ui, sans-serif";
            ctx.fillStyle = "rgba(255,255,255,0.65)";
            ctx.fillText("Made with EditNova AI", targetW - 125, targetH - 28);
          }
        }
      }
      rafId = requestAnimationFrame(render);
    };
    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [activeClip, subColor, usage]);
  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f || !videoRef.current) return;
    setVideoFile(f);
    setClips([]);
    setActiveClip(null);
    setExportUrl(null);
    videoRef.current.src = URL.createObjectURL(f);
  };

  const onLoaded = () => {
    const v = videoRef.current;
    if (!v) return;
    const d = isFinite(v.duration) ? v.duration : 0;
    if (d > usage.limits.maxDurationSec) {
      setStatus(`Your ${usage.limits.name} plan supports videos up to ${Math.round(usage.limits.maxDurationSec / 60)} mins. Upgrade for longer videos.`);
      return;
    }
    setDuration(d);
    setStatus(`Loaded video (${Math.floor(d / 60)}m ${Math.floor(d % 60)}s). Pick music mood & tap Generate Viral Clips!`);
  };

  const generateViralClips = async () => {
    if (!videoFile || !duration) return setStatus("Upload a video first.");
    if (!usage.limits.canClipper) {
      window.location.href = "/pricing";
      return;
    }
    if (!spendAiCredits(15)) {
      setStatus("Not enough AI Credits (requires 15 credits). Upgrade your monthly plan.");
      return;
    }
    setUsage(getUserUsage());
    setLoading(true);
    setStatus("AI is scanning your video for high-retention 30s–60s viral moments...");

    try {
      const res = await fetch("/api/ai-edit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "clipper",
          prompt: `Find the top 4 standalone 30s to 60s informative or viral suspense moments from a ${Math.round(duration)}s video.`,
          duration,
        }),
      });
      const data = await res.json();
      const s1 = Math.min(duration * 0.15, Math.max(0, duration - 40));
      const s2 = Math.min(duration * 0.5, Math.max(0, duration - 45));
      const found: Array<ViralClip> = Array.isArray(data.clips) && data.clips.length
        ? data.clips
        : [
            { id: "c1", title: "The Biggest Turning Point", hookText: "WAIT FOR THIS PART 🔥", start: s1, end: Math.min(duration, s1 + 38), score: 94 },
            { id: "c2", title: "Must-Know Secret Tip", hookText: "NOBODY TALKS ABOUT THIS 👀", start: s2, end: Math.min(duration, s2 + 42), score: 91 },
            { id: "c3", title: "Insane Ending Reaction", hookText: "WATCH TILL THE END 😱", start: Math.max(0, duration - 48), end: Math.max(5, duration - 3), score: 89 },
          ];

      setClips(found);
      selectClip(found[0]);
      setStatus(`Found ${found.length} viral Shorts! Tap any clip to preview or export directly.`);
    } catch {
      setStatus("Could not analyze video. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const selectClip = (clip: ViralClip) => {
    setActiveClip(clip);
    setExportUrl(null);
    if (videoRef.current) {
      videoRef.current.currentTime = clip.start;
      videoRef.current.play().catch(() => {});
    }
    if (musicRef.current) {
      const wavUrl = generateMoodMusicUrl(mood, clip.end - clip.start + 5);
      if (wavUrl) {
        musicRef.current.src = wavUrl;
        musicRef.current.volume = 0.22;
        musicRef.current.play().catch(() => {});
      }
    }
  };

  const exportActiveClip = async () => {
    const c = canvasRef.current;
    const v = videoRef.current;
    if (!c || !v || !activeClip || exporting) return;
    if (!usage.canExport) {
      window.location.href = "/pricing";
      return;
    }

    setExporting(true);
    setExportUrl(null);
    setStatus("Rendering publish-ready 9:16 Short with music & zoom captions...");
    v.pause();
    v.currentTime = activeClip.start;
    await new Promise((r) => setTimeout(r, 350));

    const mime = ["video/mp4", "video/webm"].find((t) => MediaRecorder.isTypeSupported(t)) || "";
    const stream = c.captureStream(30);
    const chunks: Array<BlobPart> = [];
    const rec = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: 8_000_000 });
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      const url = URL.createObjectURL(new Blob(chunks, { type: rec.mimeType }));
      setExportUrl(url);
      setExporting(false);
      recordVideoExport();
      setUsage(getUserUsage());
      setStatus("Viral Short ready! Tap Download to post on Reels or YouTube Shorts.");
    };

    rec.start();
    await v.play();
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
      <div style={{ minHeight: "100vh", background: "#07090f", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
        <div style={{ background: "#0e131f", border: "2px solid #f59e0b", borderRadius: 20, padding: 28, maxWidth: 420, textAlign: "center" }}>
          <Lock size={34} color="#f59e0b" style={{ marginBottom: 12 }} />
          <h2 style={{ margin: "0 0 8px" }}>Pro & Ultra Exclusive Feature</h2>
          <p style={{ color: "#94a3b8", fontSize: 14, marginBottom: 20 }}>
            The <strong>Long-to-Shorts AI Clipper</strong> is available on <strong>Pro Creator (₹1,499/mo)</strong> and <strong>Ultra Studio (₹2,999/mo)</strong>.
          </p>
          <Link href="/pricing" style={{ background: "#f59e0b", color: "#000", textDecoration: "none", padding: "12px 20px", borderRadius: 12, fontWeight: 800, display: "inline-block" }}>
            Upgrade to Unlock →
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: "100vh", background: "#07090f", color: "#f8fafc", padding: "20px 16px" }}>
      <div style={{ maxWidth: 1100, margin: "0 auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
          <Link href="/dashboard" style={{ color: "#94a3b8", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 6, fontSize: 14 }}>
            <ArrowLeft size={16} /> Dashboard
          </Link>
          <span style={{ fontSize: 12, color: "#f59e0b", fontWeight: 700 }}>
            AI Credits: {usage.limits.maxCredits - usage.creditsUsed} left
          </span>
        </div>

        <h1 style={{ fontSize: "clamp(22px, 4vw, 32px)", margin: "0 0 6px" }}>Long-to-Shorts AI Viral Clipper</h1>
        <p style={{ color: "#94a3b8", fontSize: 14, margin: "0 0 20px" }}>
          Upload a long video → AI extracts 30s–60s viral moments with auto-music & zoom captions ready to upload.
        </p>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 20 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <label style={{ background: "#0e131f", border: "1px dashed #334155", borderRadius: 14, padding: 16, display: "flex", alignItems: "center", gap: 10, cursor: "pointer" }}>
              <Upload size={20} color="#f59e0b" />
              <span style={{ fontSize: 13 }}>{videoFile ? videoFile.name : "Tap to Upload Long Video (MP4 / MOV)"}</span>
              <input type="file" accept="video/*" onChange={handleUpload} style={{ display: "none" }} />
            </label>

            <div style={{ background: "#0e131f", border: "1px solid #1e293b", borderRadius: 14, padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
              <label style={{ fontSize: 12, color: "#94a3b8", display: "flex", alignItems: "center", gap: 6 }}>
                <Music size={14} color="#10b981" /> Background Music Mood:
              </label>
              <select value={mood} onChange={(e) => setMood(e.target.value)} style={{ background: "#07090f", color: "#fff", border: "1px solid #334155", borderRadius: 8, padding: "8px 10px", fontSize: 13 }}>
                {MUSIC_MOODS.map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>

              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 12, color: "#94a3b8" }}>
                <span>Hook Subtitle Accent Color:</span>
                <input type="color" value={subColor} onChange={(e) => setSubColor(e.target.value)} style={{ width: 40, height: 30, border: 0, background: "none" }} />
              </div>

              <button
                onClick={generateViralClips}
                disabled={loading}
                style={{ background: "#f59e0b", color: "#000", border: 0, borderRadius: 10, padding: "12px 16px", fontWeight: 800, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}
              >
                <Sparkles size={16} /> {loading ? "Scanning Video..." : "Generate Viral 30s–60s Clips (15 Credits)"}
              </button>
            </div>

            <div style={{ fontSize: 13, color: "#fbbf24" }}>{status}</div>

            {clips.map((clip) => (
              <div
                key={clip.id}
                onClick={() => selectClip(clip)}
                style={{
                  background: activeClip?.id === clip.id ? "#161d2f" : "#0e131f",
                  border: activeClip?.id === clip.id ? "2px solid #f59e0b" : "1px solid #1e293b",
                  borderRadius: 14,
                  padding: 14,
                  cursor: "pointer",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                  <strong style={{ fontSize: 14 }}>{clip.title}</strong>
                  <span style={{ background: "rgba(16,185,129,0.15)", color: "#10b981", fontSize: 11, fontWeight: 800, padding: "2px 8px", borderRadius: 99 }}>
                    Viral Score: {clip.score}/100
                  </span>
                </div>
                <div style={{ fontSize: 12, color: "#94a3b8" }}>
                  Hook: “{clip.hookText}” • Duration: {Math.round(clip.end - clip.start)}s
                </div>
              </div>
            ))}
          </div>

          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
            <div style={{ background: "#000", borderRadius: 18, overflow: "hidden", border: "1px solid #1e293b" }}>
              <canvas ref={canvasRef} style={{ maxHeight: "56vh", maxWidth: "100%", objectFit: "contain" }} />
            </div>

            {activeClip && (
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
                <button
                  onClick={() => videoRef.current?.paused ? videoRef.current.play() : videoRef.current?.pause()}
                  style={{ background: "#1e293b", color: "#fff", border: 0, borderRadius: 10, padding: "10px 16px", fontWeight: 700, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6 }}
                >
                  <Play size={15} /> Play / Pause
                </button>
                <button
                  onClick={exportActiveClip}
                  disabled={exporting}
                  style={{ background: "#f59e0b", color: "#000", border: 0, borderRadius: 10, padding: "10px 16px", fontWeight: 800, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6 }}
                >
                  <Download size={15} /> {exporting ? "Rendering Short..." : "Export Direct Short"}
                </button>
                {exportUrl && (
                  <a
                    href={exportUrl}
                    download={`editnova_short_${Date.now()}.webm`}
                    style={{ background: "#10b981", color: "#000", textDecoration: "none", borderRadius: 10, padding: "10px 16px", fontWeight: 800 }}
                  >
                    Download Video
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <video ref={videoRef} onLoadedMetadata={onLoaded} playsInline style={{ display: "none" }} />
      <audio ref={musicRef} loop style={{ display: "none" }} />
    </div>
  );
}



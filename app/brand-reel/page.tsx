"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft, ShoppingBag, Upload, Play, Pause, Download, Sparkles, Lock, Music
} from "lucide-react";
import { getUserUsage, recordVideoExport, spendAiCredits } from "@/utils/projectStore";
import { generateMoodMusicUrl, MUSIC_MOODS } from "@/utils/sfxEngine";

type AdMotion = "dolly" | "whip" | "luxury" | "pulse";

const AD_MOTIONS: Array<{ id: AdMotion; name: string; tag: string }> = [
  { id: "dolly", name: "3D Dolly Zoom", tag: "Hero Product" },
  { id: "whip", name: "Whip Pan Slide", tag: "Fast Transition" },
  { id: "luxury", name: "Luxury Slow Drift", tag: "Fashion / Perfume" },
  { id: "pulse", name: "Beat Drop Pop", tag: "Sale / Offer" },
];

export default function BrandReelPage() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const musicRef = useRef<HTMLAudioElement | null>(null);
  const imagesRef = useRef<Array<HTMLImageElement>>([]);

  const [usage, setUsage] = useState(getUserUsage());
  const [photoCount, setPhotoCount] = useState(0);
  const [motion, setMotion] = useState<AdMotion>("dolly");
  const [mood, setMood] = useState("energetic");
  const [brandName, setBrandName] = useState("YOUR BRAND");
  const [hookLine, setHookLine] = useState("UPGRADE YOUR DAILY STYLE 🔥");
  const [ctaLine, setCtaLine] = useState("LIMITED STOCK • ORDER NOW");
  const [accentColor, setAccentColor] = useState("#f59e0b");
  const [prompt, setPrompt] = useState("");
  const [isPlaying, setIsPlaying] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportUrl, setExportUrl] = useState<string | null>(null);
  const [status, setStatus] = useState("Upload 1 to 5 product photos to generate an animated 9:16 Commercial Reel.");

  const timeRef = useRef(0);
  const totalDuration = Math.max(6, (photoCount || 1) * 3);

  useEffect(() => {
    setUsage(getUserUsage());
  }, []);
  
  // Smooth 30fps Commercial Ad Canvas Renderer
  useEffect(() => {
    let rafId: number;
    let lastTick = performance.now();
    let lastDraw = 0;

    const render = (now: number) => {
      rafId = requestAnimationFrame(render);
      const dt = (now - lastTick) / 1000;
      lastTick = now;

      if (isPlaying) {
        timeRef.current += dt;
        if (timeRef.current >= totalDuration) {
          timeRef.current = 0;
          if (!exporting) setIsPlaying(false);
        }
      }

      if (now - lastDraw < 32) return;
      lastDraw = now;

      const c = canvasRef.current;
      if (!c) return;
      const ctx = c.getContext("2d");
      if (!ctx) return;

      const w = 720;
      const h = 1280;
      if (c.width !== w || c.height !== h) {
        c.width = w;
        c.height = h;
      }

      ctx.fillStyle = "#06080f";
      ctx.fillRect(0, 0, w, h);

      const imgs = imagesRef.current;
      const t = timeRef.current;

      if (imgs.length > 0) {
        const slideDur = totalDuration / imgs.length;
        const idx = Math.min(imgs.length - 1, Math.floor(t / slideDur));
        const img = imgs[idx];
        const p = (t % slideDur) / slideDur;

        if (img && img.naturalWidth) {
          let zoom = 1.05;
          let offX = 0;
          let offY = 0;

          if (motion === "dolly") {
            zoom = 1 + p * 0.24;
          } else if (motion === "whip") {
            zoom = 1.12;
            if (p < 0.2) offX = (1 - p / 0.2) * w * 0.45;
          } else if (motion === "luxury") {
            zoom = 1.15;
            offX = (p - 0.5) * 40;
            offY = (p - 0.5) * 20;
          } else if (motion === "pulse") {
            zoom = 1.05 + 0.1 * Math.abs(Math.sin(t * Math.PI * 2));
          }

          const cover = Math.max(w / img.naturalWidth, h / img.naturalHeight) * zoom;
          const dw = img.naturalWidth * cover;
          const dh = img.naturalHeight * cover;
          ctx.drawImage(img, (w - dw) / 2 + offX, (h - dh) / 2 + offY, dw, dh);
        }
      } else {
        ctx.fillStyle = "#1e293b";
        ctx.font = "700 22px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("Upload Product Photos to Preview Ad", w / 2, h / 2);
      }

      // Top Brand Badge
      if (brandName.trim()) {
        ctx.fillStyle = "rgba(0,0,0,0.6)";
        ctx.beginPath();
        ctx.roundRect(w * 0.25, 48, w * 0.5, 42, 99);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.font = "800 18px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(brandName.toUpperCase(), w / 2, 69, w * 0.44);
      }

      // Animated Hook Headline
      const pop = t < 0.35 ? 0.7 + (t / 0.35) * 0.3 : 1;
      ctx.save();
      ctx.translate(w / 2, h * 0.22);
      ctx.scale(pop, pop);
      ctx.font = "900 44px Impact, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.lineJoin = "round";
      ctx.lineWidth = 8;
      ctx.strokeStyle = "#000";
      ctx.strokeText(hookLine.toUpperCase(), 0, 0, w * 0.88);
      ctx.fillStyle = accentColor;
      ctx.fillText(hookLine.toUpperCase(), 0, 0, w * 0.88);
      ctx.restore();

      // Bottom Call-To-Action Pill
      ctx.fillStyle = accentColor;
      ctx.beginPath();
      ctx.roundRect(w * 0.1, h * 0.82, w * 0.8, 62, 16);
      ctx.fill();
      ctx.fillStyle = "#000";
      ctx.font = "900 24px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(ctaLine.toUpperCase(), w / 2, h * 0.82 + 31, w * 0.74);

      if (usage.limits.watermark) {
        ctx.font = "700 16px system-ui, sans-serif";
        ctx.textAlign = "right";
        ctx.fillStyle = "rgba(255,255,255,0.7)";
        ctx.fillText("Made with EditNova AI", w - 18, h - 20);
      }
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, totalDuration, motion, brandName, hookLine, ctaLine, accentColor, usage, exporting]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 5);
    if (!files.length) return;
    const loaded: Array<HTMLImageElement> = [];
    for (const f of files) {
      const img = new Image();
      img.src = URL.createObjectURL(f);
      await new Promise((r) => (img.onload = r));
      loaded.push(img);
    }
    imagesRef.current = loaded;
    setPhotoCount(loaded.length);
    timeRef.current = 0;
    setExportUrl(null);
    setStatus(`Loaded ${loaded.length} product photo(s)! Tap Play or generate AI ad copy.`);
  };

  const togglePlay = () => {
    if (!photoCount) return setStatus("Upload at least 1 product photo first.");
    if (isPlaying) {
      setIsPlaying(false);
      musicRef.current?.pause();
      return;
    }
    if (timeRef.current >= totalDuration - 0.1) timeRef.current = 0;
    if (musicRef.current && mood !== "none") {
      musicRef.current.src = generateMoodMusicUrl(mood, totalDuration + 2);
      musicRef.current.volume = 0.25;
      musicRef.current.play().catch(() => {});
    }
    setIsPlaying(true);
  };

  const generateAiAdCopy = async () => {
    if (!prompt.trim()) return setStatus("Describe your product first (e.g., 'luxury men watch 50% off').");
    if (!spendAiCredits(1)) return setStatus("Out of AI Credits! Upgrade your monthly plan.");
    setUsage(getUserUsage());
    setAiLoading(true);
    setStatus("AI Copywriter is writing viral ad hooks...");
    try {
      const res = await fetch("/api/ai-edit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "photo-reel",
          prompt: `Write a short 4-word viral hook headline and a 4-word CTA button for this product: ${prompt}`,
          duration: totalDuration,
        }),
      });
      const data = await res.json();
      if (Array.isArray(data.captions) && data.captions.length >= 1) {
        setHookLine(data.captions[0].text || hookLine);
        if (data.captions[1]?.text) setCtaLine(data.captions[1].text);
      }
      setStatus(data.note || "Viral ad copy generated!");
    } catch {
      setStatus("Could not generate ad copy.");
    } finally {
      setAiLoading(false);
    }
  };

  const exportBrandReel = async () => {
    const c = canvasRef.current;
    if (!c || !photoCount || exporting) return;
    if (!usage.canExport) {
      window.location.href = "/pricing";
      return;
    }
    setExporting(true);
    setExportUrl(null);
    timeRef.current = 0;
    setIsPlaying(true);
    setStatus("Rendering your 9:16 Brand Reel...");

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
      setStatus("Brand Reel exported! Download and post to Instagram or YouTube Shorts.");
    };

    rec.start();
    setTimeout(() => {
      if (rec.state !== "inactive") rec.stop();
    }, totalDuration * 1000 + 200);
  };
  if (!usage.limits.canPhotoReel) {
    return (
      <div style={{ minHeight: "100vh", background: "#05070c", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
        <div style={{ background: "rgba(15, 23, 42, 0.7)", backdropFilter: "blur(16px)", border: "1px solid #f59e0b", borderRadius: 22, padding: 28, maxWidth: 420, textAlign: "center" }}>
          <Lock size={34} color="#f59e0b" style={{ marginBottom: 12 }} />
          <h2 style={{ margin: "0 0 8px" }}>Pro & Ultra Exclusive Studio</h2>
          <p style={{ color: "#94a3b8", fontSize: 14, marginBottom: 20 }}>
            <strong>Photo-to-Brand-Reels</strong> is included in <strong>Pro Creator (₹1,499/mo)</strong> and <strong>Ultra Studio (₹2,999/mo)</strong>.
          </p>
          <Link href="/pricing" style={{ background: "#f59e0b", color: "#000", textDecoration: "none", padding: "12px 20px", borderRadius: 12, fontWeight: 800, display: "inline-block" }}>
            Upgrade to Unlock →
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: "100vh", background: "radial-gradient(circle at top, #18122b 0%, #05070c 65%)", color: "#f8fafc", padding: "14px 16px" }}>
      <div style={{ maxWidth: 1040, margin: "0 auto", display: "flex", flexDirection: "column", gap: 16 }}>
        <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "rgba(15, 23, 42, 0.65)", backdropFilter: "blur(16px)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 16, padding: "10px 14px" }}>
          <Link href="/dashboard" style={{ color: "#cbd5e1", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 700 }}>
            <ArrowLeft size={16} /> Dashboard
          </Link>
          <span style={{ fontSize: 12, fontWeight: 800, color: "#a855f7" }}>
            Photo-to-Brand-Reel
          </span>
          <button
            onClick={exportBrandReel}
            disabled={exporting}
            style={{ background: "linear-gradient(135deg, #f59e0b, #ea580c)", color: "#000", border: 0, borderRadius: 10, padding: "8px 16px", fontWeight: 900, fontSize: 13, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6 }}
          >
            <Download size={15} /> {exporting ? "Rendering..." : "Export Ad"}
          </button>
        </header>

        {exportUrl && (
          <a href={exportUrl} download={`brand_reel_${Date.now()}.webm`} style={{ background: "#10b981", color: "#000", textDecoration: "none", borderRadius: 12, padding: "12px", fontWeight: 900, textAlign: "center", fontSize: 14 }}>
            Download Commercial Reel
          </a>
        )}

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 18, alignItems: "start" }}>
          {/* Left: 9:16 Commercial Preview */}
          <div style={{ display: "flex", flexDirection: "column", gap: 10, alignItems: "center" }}>
            <div style={{ background: "#000", borderRadius: 20, overflow: "hidden", border: "1px solid rgba(255,255,255,0.12)", boxShadow: "0 20px 50px rgba(0,0,0,0.6)" }}>
              <canvas ref={canvasRef} style={{ maxHeight: "50vh", maxWidth: "100%", objectFit: "contain" }} />
            </div>

            <div style={{ display: "flex", gap: 10, width: "100%", justifyContent: "center" }}>
              <label style={{ background: "rgba(168,85,247,0.18)", border: "1px solid #a855f7", color: "#e9d5ff", borderRadius: 12, padding: "10px 14px", fontSize: 13, fontWeight: 700, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6 }}>
                <Upload size={15} /> {photoCount ? `${photoCount} Photo(s) Loaded` : "Upload 1–5 Product Photos"}
                <input type="file" accept="image/*" multiple onChange={handlePhotoUpload} style={{ display: "none" }} />
              </label>

              <button
                onClick={togglePlay}
                style={{ background: "#f8fafc", color: "#000", border: 0, borderRadius: 12, padding: "10px 18px", fontWeight: 800, fontSize: 13, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6 }}
              >
                {isPlaying ? <Pause size={15} /> : <Play size={15} />} {isPlaying ? "Pause" : "Preview Ad"}
              </button>
            </div>
          </div>

          {/* Right: Ad Motion, AI Copywriter & Brand Text */}
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={glassCard}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8, fontSize: 13, fontWeight: 800, color: "#f59e0b" }}>
                <Sparkles size={16} /> AI Commercial Copywriter (1 Credit)
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                <input
                  type="text"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Describe product (e.g., 'wireless earbuds 40% off')"
                  style={inputStyle}
                />
                <button
                  onClick={generateAiAdCopy}
                  disabled={aiLoading}
                  style={{ background: "#f59e0b", color: "#000", border: 0, borderRadius: 10, padding: "0 14px", fontWeight: 800, fontSize: 12, cursor: "pointer" }}
                >
                  {aiLoading ? "..." : "Write"}
                </button>
              </div>
            </div>

            <div style={glassCard}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8, fontSize: 13, fontWeight: 800 }}>
                <ShoppingBag size={15} color="#a855f7" /> Commercial Camera Motion
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                {AD_MOTIONS.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => setMotion(m.id)}
                    style={{
                      background: motion === m.id ? "rgba(168,85,247,0.22)" : "rgba(255,255,255,0.04)",
                      border: motion === m.id ? "1px solid #a855f7" : "1px solid rgba(255,255,255,0.08)",
                      borderRadius: 12,
                      padding: 10,
                      textAlign: "left",
                      color: "#fff",
                      cursor: "pointer",
                    }}
                  >
                    <div style={{ fontSize: 12, fontWeight: 800 }}>{m.name}</div>
                    <div style={{ fontSize: 10, color: "#94a3b8" }}>{m.tag}</div>
                  </button>
                ))}
              </div>
            </div>

            <div style={{ ...glassCard, display: "flex", flexDirection: "column", gap: 8 }}>
              <input type="text" value={brandName} onChange={(e) => setBrandName(e.target.value)} placeholder="Brand Name" style={inputStyle} />
              <input type="text" value={hookLine} onChange={(e) => setHookLine(e.target.value)} placeholder="Hook Headline" style={inputStyle} />
              <div style={{ display: "flex", gap: 8 }}>
                <input type="text" value={ctaLine} onChange={(e) => setCtaLine(e.target.value)} placeholder="Call to Action" style={inputStyle} />
                <input type="color" value={accentColor} onChange={(e) => setAccentColor(e.target.value)} style={{ width: 42, height: 36, border: 0, background: "none" }} />
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "#94a3b8" }}>
                <Music size={14} color="#10b981" />
                <select value={mood} onChange={(e) => setMood(e.target.value)} style={inputStyle}>
                  {MUSIC_MOODS.map((m) => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div style={{ fontSize: 12, color: "#fbbf24" }}>{status}</div>
          </div>
        </div>
      </div>
      <audio ref={musicRef} loop style={{ display: "none" }} />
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

const inputStyle: React.CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  background: "rgba(0,0,0,0.45)",
  color: "#fff",
  border: "1px solid rgba(255,255,255,0.12)",
  borderRadius: 10,
  padding: "8px 10px",
  fontSize: 13,
};




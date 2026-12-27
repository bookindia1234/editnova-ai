"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Play, Pause, Upload, ShoppingBag, Type, Music, Sparkles, Lock } from "lucide-react";
import { getUserUsage, recordVideoExport, applyServerBilling } from "@/utils/projectStore";
import { getAuthHeaders } from "@/utils/supabase";
import { generateMoodMusicUrl, MUSIC_MOODS } from "@/utils/sfxEngine";

type AdMotion = "dolly" | "whip" | "luxury" | "pulse";

const AD_MOTIONS: Array<{ id: AdMotion; name: string }> = [
  { id: "dolly", name: "3D Dolly" },
  { id: "whip", name: "Whip Pan" },
  { id: "luxury", name: "Luxury" },
  { id: "pulse", name: "Beat Pop" },
];

export default function NativeBrandReelPage() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const musicRef = useRef<HTMLAudioElement | null>(null);
  const imagesRef = useRef<Array<HTMLImageElement>>([]);

  const [usage, setUsage] = useState(getUserUsage());
  const [photoCount, setPhotoCount] = useState(0);
  const [motion, setMotion] = useState<AdMotion>("dolly");
  const [mood, setMood] = useState("energetic");
  const [brandName, setBrandName] = useState("YOUR BRAND");
  const [hookLine, setHookLine] = useState("UPGRADE YOUR STYLE 🔥");
  const [ctaLine, setCtaLine] = useState("SHOP NOW • LIMITED STOCK");
  const [accentColor, setAccentColor] = useState("#ffb300");
  const [tab, setTab] = useState<"Motion" | "Text" | "Music" | "AI">("Motion");
  const [prompt, setPrompt] = useState("");
  const [isPlaying, setIsPlaying] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportUrl, setExportUrl] = useState<string | null>(null);
  const [status, setStatus] = useState("");

  const timeRef = useRef(0);
  const totalDuration = Math.max(6, (photoCount || 1) * 3);

  useEffect(() => {
    setUsage(getUserUsage());
  }, []);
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

      ctx.fillStyle = "#131313";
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

          if (motion === "dolly") zoom = 1 + p * 0.24;
          if (motion === "whip") {
            zoom = 1.12;
            if (p < 0.2) offX = (1 - p / 0.2) * w * 0.45;
          }
          if (motion === "luxury") {
            zoom = 1.15;
            offX = (p - 0.5) * 40;
            offY = (p - 0.5) * 20;
          }
          if (motion === "pulse") zoom = 1.05 + 0.1 * Math.abs(Math.sin(t * Math.PI * 2));

          const cover = Math.max(w / img.naturalWidth, h / img.naturalHeight) * zoom;
          const dw = img.naturalWidth * cover;
          const dh = img.naturalHeight * cover;
          ctx.drawImage(img, (w - dw) / 2 + offX, (h - dh) / 2 + offY, dw, dh);
        }
      }

      if (brandName.trim()) {
        ctx.fillStyle = "rgba(0,0,0,0.65)";
        ctx.beginPath();
        ctx.roundRect(w * 0.25, 48, w * 0.5, 42, 99);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.font = "700 18px Inter, system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(brandName.toUpperCase(), w / 2, 69, w * 0.44);
      }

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

      ctx.fillStyle = accentColor;
      ctx.beginPath();
      ctx.roundRect(w * 0.1, h * 0.82, w * 0.8, 62, 16);
      ctx.fill();
      ctx.fillStyle = "#000";
      ctx.font = "800 24px Inter, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(ctaLine.toUpperCase(), w / 2, h * 0.82 + 31, w * 0.74);

      if (usage.limits.watermark) {
        ctx.font = "700 16px Inter, system-ui, sans-serif";
        ctx.textAlign = "right";
        ctx.fillStyle = "rgba(255,255,255,0.65)";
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
    setStatus(`${loaded.length} photo(s) loaded`);
  };

  const togglePlay = () => {
    if (!photoCount) return setStatus("Select photos first");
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
    if (!prompt.trim()) return setStatus("Describe product first");
    setAiLoading(true);
    setStatus("Writing ad copy...");
    try {
      const res = await fetch("/api/ai-edit", {
        method: "POST",
        headers: await getAuthHeaders(),
        body: JSON.stringify({
          mode: "photo-reel",
          prompt: `Write a 4-word hook headline and 4-word CTA for: ${prompt}`,
          duration: totalDuration,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "AI error");
      applyServerBilling(data.billing);
      setUsage(getUserUsage());
      if (Array.isArray(data.captions) && data.captions.length >= 1) {
        setHookLine(data.captions[0].text || hookLine);
        if (data.captions[1]?.text) setCtaLine(data.captions[1].text);
      }
      setStatus("Done");
    } catch {
      setStatus("AI error");
    } finally {
      setAiLoading(false);
    }
  };

  const handleSaveExport = async () => {
    const c = canvasRef.current;
    if (!c || !photoCount || exporting) return setStatus("Select photos first");
    if (!usage.canExport) {
      window.location.href = "/pricing";
      return;
    }
    setExporting(true);
    setExportUrl(null);
    timeRef.current = 0;
    setIsPlaying(true);
    setStatus("Saving ad...");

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
    setTimeout(() => {
      if (rec.state !== "inactive") rec.stop();
    }, totalDuration * 1000 + 200);
  };
  if (!usage.limits.canPhotoReel) {
    return (
      <div style={{ minHeight: "100dvh", background: "#131313", color: "#fff", fontFamily: "Inter, system-ui, sans-serif", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
        <div style={{ background: "#1d1d1d", borderRadius: 20, padding: 28, maxWidth: 380, textAlign: "center" }}>
          <Lock size={32} color="#ffb300" style={{ marginBottom: 12 }} />
          <h3 style={{ margin: "0 0 8px" }}>Pro & Ultra Feature</h3>
          <p style={{ color: "#aaa", fontSize: 13, marginBottom: 20 }}>
            Photo-to-Brand-Reel is included in Pro Creator (₹1,499/mo) and Ultra Studio (₹2,999/mo).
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
        <span style={{ color: "#ddd", fontSize: 14, fontWeight: 600 }}>Brand Reel 9:16</span>
        <button
          onClick={handleSaveExport}
          disabled={exporting}
          style={{ border: 0, minHeight: 40, background: "#ffb300", color: "#000", fontWeight: 700, fontSize: 13, borderRadius: 22, padding: "0 22px", cursor: "pointer" }}
        >
          {exporting ? "..." : "Save"}
        </button>
      </div>

      {/* Preview Stage */}
      <div style={{ flex: 1, minHeight: 0, margin: "0 18px", background: "#1a1a1a", borderRadius: 14, display: "flex", alignItems: "center", justifyContent: "center", position: "relative", overflow: "hidden" }}>
        {photoCount > 0 ? (
          <canvas ref={canvasRef} style={{ maxHeight: "100%", maxWidth: "100%", objectFit: "contain" }} />
        ) : (
          <label style={{ background: "#2b2b2b", padding: "14px 22px", borderRadius: 24, fontSize: 14, fontWeight: 600, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 8 }}>
            <Upload size={16} color="#ffb300" /> + Select 1–5 photos
            <input type="file" accept="image/*" multiple onChange={handlePhotoUpload} style={{ display: "none" }} />
          </label>
        )}

        {exportUrl && (
          <a href={exportUrl} download={`brand_reel_${Date.now()}.webm`} style={{ position: "absolute", bottom: 12, background: "#ffb300", color: "#000", textDecoration: "none", padding: "10px 20px", borderRadius: 22, fontWeight: 700, fontSize: 13 }}>
            Download video
          </a>
        )}
      </div>

      {/* Transport Row */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "4px 20px", fontSize: 12, color: "#aaa" }}>
        <span>{photoCount} photo(s)</span>
        <button onClick={togglePlay} aria-label="Play" style={{ border: 0, background: "none", color: "#fff", minHeight: 44, cursor: "pointer" }}>
          {isPlaying ? <Pause size={22} /> : <Play size={22} />}
        </button>
        <label style={{ cursor: "pointer", padding: 6 }} title="Change photos">
          <Upload size={17} color="#aaa" />
          <input type="file" accept="image/*" multiple onChange={handlePhotoUpload} style={{ display: "none" }} />
        </label>
      </div>

      {/* 265px Bottom Drawer */}
      <div style={{ height: 265, background: "#1d1d1d", display: "flex", flexDirection: "column", justifyContent: "space-between", paddingTop: 14 }}>
        {status && <div style={{ textAlign: "center", fontSize: 11, color: "#ffb300" }}>{status}</div>}

        {tab === "Motion" && (
          <div className="en-panel" style={{ display: "flex", gap: 10, overflowX: "auto", padding: "8px 16px" }}>
            {AD_MOTIONS.map((m) => (
              <button
                key={m.id}
                onClick={() => setMotion(m.id)}
                style={{ ...tileBtn, border: motion === m.id ? "2px solid #ffb300" : "none" }}
              >
                {m.name}
              </button>
            ))}
          </div>
        )}

        {tab === "Text" && (
          <div className="en-panel" style={{ display: "flex", flexDirection: "column", gap: 8, padding: "0 16px" }}>
            <input value={brandName} onChange={(e) => setBrandName(e.target.value)} placeholder="Brand name" style={pillInput} />
            <input value={hookLine} onChange={(e) => setHookLine(e.target.value)} placeholder="Hook headline" style={pillInput} />
            <div style={{ display: "flex", gap: 8 }}>
              <input value={ctaLine} onChange={(e) => setCtaLine(e.target.value)} placeholder="Button CTA" style={{ ...pillInput, flex: 1 }} />
              <input type="color" value={accentColor} onChange={(e) => setAccentColor(e.target.value)} style={{ width: 44, height: 44, border: 0, background: "none" }} />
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

        {tab === "AI" && (
          <div className="en-panel" style={{ display: "flex", flexDirection: "column", gap: 10, padding: "0 16px" }}>
            <div style={{ fontSize: 12, color: "#aaa" }}>AI Ad Copywriter (8 Credits)</div>
            <div style={{ display: "flex", gap: 8 }}>
              <input
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="e.g. sneakers 50% off..."
                style={{ ...pillInput, flex: 1 }}
              />
              <button
                onClick={generateAiAdCopy}
                disabled={aiLoading}
                style={{ border: 0, borderRadius: 24, background: "#ffb300", color: "#000", fontWeight: 700, padding: "0 18px", cursor: "pointer" }}
              >
                {aiLoading ? "..." : "Write"}
              </button>
            </div>
          </div>
        )}

        {/* Bottom 4 Native Tabs */}
        <div style={{ display: "flex", justifyContent: "space-around", borderTop: "1px solid #2b2b2b" }}>
          {[
            { id: "Motion" as const, icon: <ShoppingBag size={20} /> },
            { id: "Text" as const, icon: <Type size={20} /> },
            { id: "Music" as const, icon: <Music size={20} /> },
            { id: "AI" as const, icon: <Sparkles size={20} /> },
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
  height: 44,
  border: 0,
  borderRadius: 24,
  background: "#333",
  color: "#fff",
  padding: "0 16px",
  fontSize: 14,
};

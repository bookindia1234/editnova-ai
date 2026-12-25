"use client";

import React, { useEffect, useRef } from "react";
import { ProjectState } from "@/app/types";

type Props = {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  photoElsRef: React.MutableRefObject<Array<HTMLImageElement>>;
  overlayElsRef: React.MutableRefObject<Record<string, HTMLVideoElement | HTMLAudioElement>>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  project: ProjectState;
  duration: number;
  watermark: boolean;
  maxRes: "720p" | "1080p" | "4k";
  selectedLayer: { type: "caption" | "overlay"; id: string } | null;
  onSelectLayer: (layer: { type: "caption" | "overlay"; id: string } | null) => void;
  onMoveLayer: (type: "caption" | "overlay", id: string, x: number, y: number) => void;
  onTimeUpdate: (t: number) => void;
  onStopPlayback: () => void;
};

const FONT_MAP: Record<string, string> = {
  impact: "900 {sz}px Impact, 'Arial Black', sans-serif",
  modern: "800 {sz}px system-ui, -apple-system, sans-serif",
  serif: "700 {sz}px Georgia, 'Times New Roman', serif",
  handwritten: "700 {sz}px 'Comic Sans MS', cursive, sans-serif",
  mono: "700 {sz}px 'Courier New', monospace",
  neon: "800 {sz}px system-ui, sans-serif",
};

export default function PreviewStage({
  videoRef,
  photoElsRef,
  overlayElsRef,
  canvasRef,
  project,
  duration,
  watermark,
  maxRes,
  selectedLayer,
  onSelectLayer,
  onMoveLayer,
  onTimeUpdate,
  onStopPlayback,
}: Props) {
  const dragRef = useRef<{ type: "caption" | "overlay"; id: string } | null>(null);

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

        let targetW = v.videoWidth || 1080;
        let targetH = v.videoHeight || 1920;
        if (project.mode === "photo-reel" && L.shape === "original") {
          targetW = 1080;
          targetH = 1920;
        } else if (L.shape !== "original") {
          const map: Record<string, { w: number; h: number }> = {
            "9:16": { w: 720, h: 1280 },
            "1:1": { w: 1080, h: 1080 },
            "16:9": { w: 1920, h: 1080 },
          };
          targetW = map[L.shape].w;
          targetH = map[L.shape].h;
        }

        const resMax = maxRes === "720p" ? 1280 : maxRes === "1080p" ? 1920 : 3840;
        const dpr = Math.min(2, typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1);
        const scaleCap = Math.min(dpr, resMax / Math.max(targetW, targetH));
        targetW = Math.round((targetW * scaleCap) / 2) * 2;
        targetH = Math.round((targetH * scaleCap) / 2) * 2;
        if (c.width !== targetW || c.height !== targetH) {
          c.width = targetW;
          c.height = targetH;
        }

        const t = v.currentTime;
        onTimeUpdate(t);

        if (!v.paused && !v.seeking && project.segs.length > 0 && project.mode === "video") {
          const inSeg = project.segs.some((s) => t >= s.start - 0.05 && t < s.end);
          if (!inSeg) {
            const nextSeg = project.segs.find((s) => s.start > t);
            if (nextSeg) {
              v.currentTime = nextSeg.start;
            } else {
              onStopPlayback();
            }
          }
        }

        if (ctx && !v.seeking) {
          ctx.fillStyle = "#05070c";
          ctx.fillRect(0, 0, targetW, targetH);

          if (project.mode === "photo-reel" && photoElsRef.current.length > 0) {
            const photos = photoElsRef.current;
            const slideDur = (duration || 8) / photos.length;
            const idx = Math.min(photos.length - 1, Math.floor(t / slideDur));
            const img = photos[idx];
            if (img && img.naturalWidth) {
              const localP = (t % slideDur) / slideDur;
              const kenBurns = (1 + localP * 0.18) * L.zoom;
              const cover = Math.max(targetW / img.naturalWidth, targetH / img.naturalHeight) * kenBurns;
              const dw = img.naturalWidth * cover;
              const dh = img.naturalHeight * cover;
              ctx.save();
              ctx.filter = `brightness(${L.brightness}%) contrast(${L.contrast}%) saturate(${L.saturate}%)`;
              ctx.drawImage(img, (targetW - dw) / 2, (targetH - dh) / 2, dw, dh);
              ctx.restore();
            }
          } else if (v.videoWidth) {
            const activeSeg = project.segs.find((s) => t >= s.start && t <= s.end);
            let extraZoom = 1;
            let fadeAlpha = 1;
            let offsetX = 0;
            let offsetY = 0;
            let circleRadius: number | null = null;

            if (activeSeg && activeSeg.transition !== "none") {
              const elapsed = t - activeSeg.start;
              if (elapsed < 0.55) {
                const p = elapsed / 0.55;
                if (activeSeg.transition === "fade") fadeAlpha = p;
                if (activeSeg.transition === "zoom") extraZoom = 1.3 - 0.3 * p;
                if (activeSeg.transition === "zoom-out") extraZoom = 0.75 + 0.25 * p;
                if (activeSeg.transition === "slide-left") offsetX = (1 - p) * targetW;
                if (activeSeg.transition === "slide-up") offsetY = (1 - p) * targetH;
                if (activeSeg.transition === "circle") {
                  circleRadius = p * Math.hypot(targetW, targetH) * 0.6;
                }
              }
            }

            const cover = Math.max(targetW / v.videoWidth, targetH / v.videoHeight) * L.zoom * extraZoom;
            const dw = v.videoWidth * cover;
            const dh = v.videoHeight * cover;
            ctx.save();
            if (circleRadius !== null) {
              ctx.beginPath();
              ctx.arc(targetW / 2, targetH / 2, circleRadius, 0, Math.PI * 2);
              ctx.clip();
            }
            ctx.globalAlpha = fadeAlpha;
            ctx.filter = `brightness(${L.brightness}%) contrast(${L.contrast}%) saturate(${L.saturate}%)`;
            ctx.drawImage(v, (targetW - dw) / 2 + offsetX, (targetH - dh) / 2 + offsetY, dw, dh);
            ctx.restore();

            if (activeSeg?.isTeaser) {
              ctx.fillStyle = "rgba(245, 158, 11, 0.92)";
              ctx.fillRect(24, 28, 185, 34);
              ctx.fillStyle = "#000";
              ctx.font = "800 16px system-ui, sans-serif";
              ctx.textAlign = "left";
              ctx.textBaseline = "middle";
              ctx.fillText("🔥 SUSPENSE HOOK", 34, 45);
            }
          }
          for (const ov of project.overlays) {
            const el = overlayElsRef.current[ov.assetId];
            if (!el) continue;
            const active = t >= ov.start && t <= ov.end;
            const offset = (t - ov.start) / L.speed;

            if (active && !v.paused) {
              if (el.paused) {
                el.currentTime = Math.max(0, offset);
                el.play().catch(() => {});
              }
            } else if (!el.paused) {
              el.pause();
            }

            if (active && "videoWidth" in el && el.videoWidth && ov.mode === "visual") {
              const vw = el.videoWidth;
              const vh = el.videoHeight;
              const baseW = targetW * 0.42 * ov.scale;
              const baseH = (vh / vw) * baseW;
              const cx = ov.x * targetW;
              const cy = ov.y * targetH;

              ctx.save();
              ctx.translate(cx, cy);
              ctx.rotate((ov.rotation * Math.PI) / 180);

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
                ctx.drawImage(offCanvas, -baseW / 2, -baseH / 2, baseW, baseH);
              } else {
                ctx.drawImage(el, -baseW / 2, -baseH / 2, baseW, baseH);
              }

              if (selectedLayer?.type === "overlay" && selectedLayer.id === ov.id) {
                ctx.strokeStyle = "#f59e0b";
                ctx.lineWidth = 4;
                ctx.strokeRect(-baseW / 2, -baseH / 2, baseW, baseH);
              }
              ctx.restore();
            }
          }

          for (const cap of project.captions) {
            if (t >= cap.start && t <= cap.end) {
              const elapsed = t - cap.start;
              let animScale = 1;
              let animAlpha = 1;
              let slideY = 0;
              if (cap.anim === "pop" && elapsed < 0.25) animScale = 0.65 + (elapsed / 0.25) * 0.35;
              if (cap.anim === "fade" && elapsed < 0.35) animAlpha = elapsed / 0.35;
              if (cap.anim === "slide" && elapsed < 0.3) slideY = (1 - elapsed / 0.3) * 40;

              const fontSize = Math.round(Math.min(targetW, targetH) * 0.065 * cap.scale * animScale);
              const fontStr = (FONT_MAP[cap.font] || FONT_MAP.modern).replace("{sz}", String(fontSize));
              const cx = cap.x * targetW;
              const cy = cap.y * targetH + slideY;

              ctx.save();
              ctx.globalAlpha = animAlpha;
              ctx.translate(cx, cy);
              ctx.rotate((cap.rotation * Math.PI) / 180);
              ctx.font = fontStr;
              ctx.textAlign = "center";
              ctx.textBaseline = "middle";

              const metrics = ctx.measureText(cap.text);
              const padX = fontSize * 0.45;
              const padY = fontSize * 0.28;
              const boxW = Math.min(targetW * 0.92, metrics.width + padX * 2);
              const boxH = fontSize + padY * 2;

              if (cap.bgColor) {
                ctx.fillStyle = cap.bgColor;
                ctx.beginPath();
                ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, 14);
                ctx.fill();
              }

              if (cap.font === "neon") {
                ctx.shadowColor = cap.color;
                ctx.shadowBlur = 22;
              } else {
                ctx.lineJoin = "round";
                ctx.lineWidth = Math.max(4, fontSize / 6);
                ctx.strokeStyle = "#000000";
                ctx.strokeText(cap.text, 0, 0, targetW * 0.88);
              }

              ctx.fillStyle = cap.color;
              ctx.fillText(cap.text, 0, 0, targetW * 0.88);

              if (selectedLayer?.type === "caption" && selectedLayer.id === cap.id) {
                ctx.shadowBlur = 0;
                ctx.strokeStyle = "#f59e0b";
                ctx.lineWidth = 3;
                ctx.strokeRect(-boxW / 2 - 6, -boxH / 2 - 6, boxW + 12, boxH + 12);
              }
              ctx.restore();
            }
          }
          if (L.progressBar && duration > 0) {
            ctx.fillStyle = "rgba(255,255,255,0.2)";
            ctx.fillRect(0, 0, targetW, 10);
            ctx.fillStyle = "#f59e0b";
            ctx.fillRect(0, 0, (t / duration) * targetW, 10);
          }

          if (watermark) {
            ctx.font = "700 18px system-ui, sans-serif";
            ctx.textAlign = "right";
            ctx.fillStyle = "rgba(255,255,255,0.65)";
            ctx.fillText("Made with EditNova AI", targetW - 20, targetH - 22);
          }
        }
      }
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [project, duration, watermark, maxRes, selectedLayer]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current;
    const v = videoRef.current;
    if (!c || !v) return;
    const rect = c.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    const t = v.currentTime;

    for (let i = project.captions.length - 1; i >= 0; i--) {
      const cap = project.captions[i];
      if (t >= cap.start && t <= cap.end && Math.abs(nx - cap.x) < 0.3 && Math.abs(ny - cap.y) < 0.14) {
        onSelectLayer({ type: "caption", id: cap.id });
        dragRef.current = { type: "caption", id: cap.id };
        c.setPointerCapture(e.pointerId);
        return;
      }
    }

    for (let i = project.overlays.length - 1; i >= 0; i--) {
      const ov = project.overlays[i];
      if (t >= ov.start && t <= ov.end && ov.mode === "visual" && Math.abs(nx - ov.x) < 0.25 && Math.abs(ny - ov.y) < 0.25) {
        onSelectLayer({ type: "overlay", id: ov.id });
        dragRef.current = { type: "overlay", id: ov.id };
        c.setPointerCapture(e.pointerId);
        return;
      }
    }

    onSelectLayer(null);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    let nx = Math.max(0.05, Math.min(0.95, (e.clientX - rect.left) / rect.width));
    let ny = Math.max(0.05, Math.min(0.95, (e.clientY - rect.top) / rect.height));
    if (Math.abs(nx - 0.5) < 0.025) nx = 0.5;
    if (Math.abs(ny - 0.5) < 0.025) ny = 0.5;
    onMoveLayer(dragRef.current.type, dragRef.current.id, nx, ny);
  };

  return (
    <div style={{ background: "#05070c", borderRadius: 16, overflow: "hidden", border: "1px solid #1e293b", display: "flex", justifyContent: "center" }}>
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={() => (dragRef.current = null)}
        style={{ maxHeight: "40vh", maxWidth: "100%", objectFit: "contain", touchAction: "none", cursor: "move" }}
      />
    </div>
  );
}

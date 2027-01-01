"use client";

import React, { useEffect, useRef } from "react";
import { ProjectState } from "@/app/types";

type Props = {
  videoRef: React.RefObject<HTMLVideoElement | null>;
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
  const lastUiSyncRef = useRef<number>(0);
const segmenterRef = useRef<any>(null);
  const segMaskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const segBusyRef = useRef(false);
  
useEffect(() => {
  if (!project.look.removeBg || segmenterRef.current || typeof window === "undefined") return;
  let cancelled = false;
  const loadSegmenter = async () => {
    try {
      if (!(window as any).SelfieSegmentation) {
        await new Promise<void>((res, rej) => {
          const s = document.createElement("script");
          s.src = "https://" + "cdn.jsdelivr.net/npm/@mediapipe/selfie_segmentation/selfie_segmentation.js";
          s.crossOrigin = "anonymous";
          s.onload = () => res();
          s.onerror = () => rej();
          document.head.appendChild(s);
        });
      }
      if (cancelled || !(window as any).SelfieSegmentation) return;
      const seg = new (window as any).SelfieSegmentation({
        locateFile: (file: string) => "https://" + "cdn.jsdelivr.net/npm/@mediapipe/selfie_segmentation/" + file,
      });
      seg.setOptions({ modelSelection: 1 });
      seg.onResults((results: any) => {
        segBusyRef.current = false;
        if (!results?.segmentationMask) return;
        if (!segMaskCanvasRef.current) segMaskCanvasRef.current = document.createElement("canvas");
        const mc = segMaskCanvasRef.current;
        mc.width = results.segmentationMask.width || 320;
        mc.height = results.segmentationMask.height || 180;
        const mctx = mc.getContext("2d");
        if (mctx) {
          mctx.clearRect(0, 0, mc.width, mc.height);
          mctx.drawImage(results.segmentationMask, 0, 0, mc.width, mc.height);
        }
      });
      segmenterRef.current = seg;
    } catch {}
  };
  loadSegmenter();
  return () => { cancelled = true; };
}, [project.look.removeBg]);

  useEffect(() => {
    let rafId: number;
    let lastDraw = 0;
    const offCanvas = document.createElement("canvas");
    const offCtx = offCanvas.getContext("2d", { willReadFrequently: true });
  
    
    const render = (now: number) => {
      rafId = requestAnimationFrame(render);
      if (now - lastDraw < 32) return; // Smooth ~30fps cap so phone never lags
      lastDraw = now;

      const v = videoRef.current;
      const c = canvasRef.current;
      if (!v || !c) return;
      const ctx = c.getContext("2d");
      if (!ctx) return;

      const L = project.look;
      let targetW = v.videoWidth || 720;
      let targetH = v.videoHeight || 1280;
      if (L.shape !== "original") {
        const map: Record<string, { w: number; h: number }> = {
          "9:16": { w: 720, h: 1280 },
          "1:1": { w: 720, h: 720 },
          "16:9": { w: 1280, h: 720 },
        };
        targetW = map[L.shape].w;
        targetH = map[L.shape].h;
      }

      const resMax = maxRes === "720p" ? 1280 : maxRes === "1080p" ? 1920 : 2560;
      const scaleCap = Math.min(1.5, resMax / Math.max(targetW, targetH));
      targetW = Math.round((targetW * scaleCap) / 2) * 2;
      targetH = Math.round((targetH * scaleCap) / 2) * 2;
      if (c.width !== targetW || c.height !== targetH) {
        c.width = targetW;
        c.height = targetH;
      }

      const t = v.currentTime || 0;
      // Only update React timeline clock 6 times/sec to prevent heavy re-render lag
      if (now - lastUiSyncRef.current > 160) {
        lastUiSyncRef.current = now;
        onTimeUpdate(t);
      }

      if (!v.paused && !v.seeking && project.segs.length > 0) {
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

      ctx.fillStyle = "#05070c";
      ctx.fillRect(0, 0, targetW, targetH);

      if (v.videoWidth) {
        const activeSeg = project.segs.find((s) => t >= s.start && t <= s.end);
        const targetSpeed = activeSeg?.speed || L.speed;
    if (v.playbackRate !== targetSpeed) v.playbackRate = targetSpeed;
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
                const dx = (targetW - dw) / 2 + offsetX;
        const dy = (targetH - dh) / 2 + offsetY;
        ctx.filter = `brightness(${L.brightness}%) contrast(${L.contrast}%) saturate(${L.saturate}%)`;
        if (L.removeBg && segmenterRef.current) {
          if (!segBusyRef.current && v.readyState >= 2) {
            segBusyRef.current = true;
            segmenterRef.current.send({ image: v }).catch(() => {
              segBusyRef.current = false;
            });
          }
          if (segMaskCanvasRef.current && offCtx) {
            offCanvas.width = targetW;
            offCanvas.height = targetH;
            offCtx.clearRect(0, 0, targetW, targetH);
            offCtx.filter = "blur(2.5px)";
            offCtx.drawImage(segMaskCanvasRef.current, dx, dy, dw, dh);
            offCtx.globalCompositeOperation = "source-in";
            offCtx.filter = ctx.filter;
            offCtx.drawImage(v, dx, dy, dw, dh);
            offCtx.filter = "none";
            offCtx.globalCompositeOperation = "source-over";

                     ctx.filter = "none";
         if (L.bgFill === "blur") {
           ctx.filter = "blur(16px)";
           ctx.drawImage(v, dx, dy, dw, dh);
           ctx.filter = "none";
         } else {
           ctx.fillStyle = L.bgFill || "#0f172a";
           ctx.fillRect(0, 0, targetW, targetH);
         }
         ctx.drawImage(offCanvas, 0, 0);
          } else {
            ctx.drawImage(v, dx, dy, dw, dh);
          }
        } else {
          ctx.drawImage(v, dx, dy, dw, dh);
        }
        ctx.filter = "none";
        ctx.restore();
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
                  const kp = Math.min(1, Math.max(0, (t - ov.start) / Math.max(0.1, ov.end - ov.start)));
        const curScale = ov.endScale !== undefined ? ov.scale + (ov.endScale - ov.scale) * kp : ov.scale;
        const curX = ov.endX !== undefined ? ov.x + (ov.endX - ov.x) * kp : ov.x;
        const curY = ov.endY !== undefined ? ov.y + (ov.endY - ov.y) * kp : ov.y;
        const baseW = targetW * 0.42 * curScale;
        const baseH = (vh / vw) * baseW;
        const cx = curX * targetW;
        const cy = curY * targetH;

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

                  const kp = Math.min(1, Math.max(0, (t - cap.start) / Math.max(0.1, cap.end - cap.start)));
        const curScale = cap.endScale !== undefined ? cap.scale + (cap.endScale - cap.scale) * kp : cap.scale;
        const curX = cap.endX !== undefined ? cap.x + (cap.endX - cap.x) * kp : cap.x;
        const curY = cap.endY !== undefined ? cap.y + (cap.endY - cap.y) * kp : cap.y;
        const fontSize = Math.round(Math.min(targetW, targetH) * 0.065 * curScale * animScale);
        const fontStr = (FONT_MAP[cap.font] || FONT_MAP.modern).replace("{sz}", String(fontSize));
        const cx = curX * targetW;
        const cy = curY * targetH + slideY;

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
            for (const mk of project.masks || []) {
        if (t >= mk.start && t <= mk.end) {
                 let normX = mk.x;
       let normY = mk.y;
                 if (mk.path && mk.path.length > 1) {
            const idx = mk.path.findIndex((pt) => pt.t >= t);
            if (idx === -1) {
              const last = mk.path[mk.path.length - 1];
              normX = last.x;
              normY = last.y;
            } else if (idx === 0) {
              normX = mk.path[0].x;
              normY = mk.path[0].y;
            } else {
              const p0 = mk.path[idx - 1];
              const p1 = mk.path[idx];
              const segP = Math.min(1, Math.max(0, (t - p0.t) / Math.max(0.05, p1.t - p0.t)));
              normX = p0.x + (p1.x - p0.x) * segP;
              normY = p0.y + (p1.y - p0.y) * segP;
            }
       } else {
         const kp = Math.min(1, Math.max(0, (t - mk.start) / Math.max(0.1, mk.end - mk.start)));
         normX = mk.endX !== undefined ? mk.x + (mk.endX - mk.x) * kp : mk.x;
         normY = mk.endY !== undefined ? mk.y + (mk.endY - mk.y) * kp : mk.y;
       }
       const mx = normX * targetW;
       const my = normY * targetH;
          const mw = mk.w * targetW;
          const mh = mk.h * targetH;
          const left = mx - mw / 2;
          const top = my - mh / 2;

          ctx.save();
          if (mk.kind === "blur" && offCtx && mw > 4 && mh > 4) {
            const rx = Math.max(0, Math.min(targetW - 4, left));
            const ry = Math.max(0, Math.min(targetH - 4, top));
            const rw = Math.min(mw, targetW - rx);
            const rh = Math.min(mh, targetH - ry);
            const downW = Math.max(4, Math.round(rw / 14));
            const downH = Math.max(4, Math.round(rh / 14));
            offCanvas.width = downW;
            offCanvas.height = downH;
            offCtx.imageSmoothingEnabled = true;
            offCtx.drawImage(c, rx, ry, rw, rh, 0, 0, downW, downH);
            ctx.imageSmoothingEnabled = true;
            ctx.drawImage(offCanvas, 0, 0, downW, downH, rx, ry, rw, rh);
          } else if (mk.kind === "blackout") {
            ctx.fillStyle = "#000000";
            ctx.beginPath();
            ctx.roundRect(left, top, mw, mh, 10);
            ctx.fill();
          } else if (mk.kind === "spotlight") {
            ctx.fillStyle = "rgba(0, 0, 0, 0.68)";
            ctx.beginPath();
            ctx.rect(0, 0, targetW, targetH);
            ctx.roundRect(left, top, mw, mh, 16);
            ctx.fill("evenodd");
          }
          ctx.restore();
        }
      }

            for (const sh of project.shapes || []) {
        if (t >= sh.start && t <= sh.end) {
          const p = Math.min(1, Math.max(0, (t - sh.start) / Math.max(0.25, (sh.end - sh.start) * 0.45)));
          const sx = sh.x1 * targetW;
          const sy = sh.y1 * targetH;
          const ex = sh.x2 * targetW;
          const ey = sh.y2 * targetH;
          const cx = sx + (ex - sx) * p;
          const cy = sy + (ey - sy) * p;

          ctx.save();
          ctx.strokeStyle = sh.color || "#ffb300";
          if (sh.glow !== false) {
            ctx.shadowColor = sh.color || "#ffb300";
            ctx.shadowBlur = 18;
          }
          ctx.lineWidth = 6;
          ctx.lineCap = "round";

          if (sh.kind === "circle") {
            const rad = Math.max(24, Math.hypot(ex - sx, ey - sy));
            ctx.beginPath();
            ctx.arc(sx, sy, rad * p, 0, Math.PI * 2);
            ctx.stroke();
          } else if (sh.kind === "box") {
            ctx.strokeRect(Math.min(sx, cx), Math.min(sy, cy), Math.abs(cx - sx), Math.abs(cy - sy));
          } else if (sh.kind === "crosshair") {
            ctx.beginPath();
            ctx.arc(sx, sy, 26, 0, Math.PI * 2);
            ctx.moveTo(sx - 36, sy);
            ctx.lineTo(sx + 36, sy);
            ctx.moveTo(sx, sy - 36);
            ctx.lineTo(sx, sy + 36);
            ctx.stroke();
          } else if (sh.kind === "curve") {
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.quadraticCurveTo((sx + ex) / 2, Math.min(sy, ey) - targetH * 0.14, cx, cy);
            ctx.stroke();
          } else {
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.lineTo(cx, cy);
            ctx.stroke();
            if (sh.kind === "arrow" && p > 0.2) {
              const ang = Math.atan2(cy - sy, cx - sx);
              ctx.beginPath();
              ctx.moveTo(cx, cy);
              ctx.lineTo(cx - 20 * Math.cos(ang - 0.5), cy - 20 * Math.sin(ang - 0.5));
              ctx.moveTo(cx, cy);
              ctx.lineTo(cx - 20 * Math.cos(ang + 0.5), cy - 20 * Math.sin(ang + 0.5));
              ctx.stroke();
            }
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
    <div style={{ background: "#05070c", borderRadius: 18, overflow: "hidden", border: "1px solid rgba(255,255,255,0.1)", display: "flex", justifyContent: "center" }}>
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={() => (dragRef.current = null)}
        style={{ maxHeight: "36vh", maxWidth: "100%", objectFit: "contain", touchAction: "none", cursor: "move" }}
      />
    </div>
  );
}

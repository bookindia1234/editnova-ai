export type TrackPoint = { t: number; x: number; y: number };

export type TrackResult = {
  start: number;
  end: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  w: number;
  h: number;
  path: Array<TrackPoint>;
};

export async function trackSubjectInVideo(
  videoFile: File,
  startTime = 0,
  trackDuration = 5,
  anchorX = 0.5,
  anchorY = 0.42
): Promise<TrackResult> {
  const fallback: TrackResult = {
    start: startTime,
    end: startTime + trackDuration,
    x1: anchorX,
    y1: anchorY,
    x2: anchorX,
    y2: anchorY,
    w: 0.28,
    h: 0.28,
    path: [{ t: startTime, x: anchorX, y: anchorY }],
  };

  return new Promise((resolve) => {
    try {
      const video = document.createElement("video");
      video.src = URL.createObjectURL(videoFile);
      video.muted = true;
      video.playsInline = true;

      video.onloadedmetadata = async () => {
        const dur = isFinite(video.duration) ? video.duration : 0;
        const endT = Math.min(dur, startTime + trackDuration);
        if (endT - startTime < 0.3) {
          URL.revokeObjectURL(video.src);
          return resolve({ ...fallback, end: Math.max(0.5, endT) });
        }

        const cw = 96;
        const ch = 54;
        const c = document.createElement("canvas");
        c.width = cw;
        c.height = ch;
        const ctx = c.getContext("2d", { willReadFrequently: true });
        if (!ctx) return resolve(fallback);

        const seekTo = async (t: number) => {
          video.currentTime = t;
          await new Promise<void>((r) => {
            video.onseeked = () => r();
            setTimeout(r, 180);
          });
          ctx.drawImage(video, 0, 0, cw, ch);
        };

        await seekTo(startTime);

        let startX = anchorX;
        let startY = anchorY;
        let boxW = 0.26;
        let boxH = 0.28;

        if (typeof window !== "undefined" && "FaceDetector" in window) {
          try {
            const detector = new (window as any).FaceDetector({ fastMode: true, maxDetectedFaces: 1 });
            const faces = await detector.detect(c);
            if (faces && faces[0]?.boundingBox) {
              const b = faces[0].boundingBox;
              startX = (b.x + b.width / 2) / cw;
              startY = (b.y + b.height / 2) / ch;
              boxW = Math.max(0.18, (b.width / cw) * 1.35);
              boxH = Math.max(0.18, (b.height / ch) * 1.35);
            }
          } catch {}
        }

        const patchR = 6;
        const sx0 = Math.max(patchR, Math.min(cw - patchR - 1, Math.round(startX * cw)));
        const sy0 = Math.max(patchR, Math.min(ch - patchR - 1, Math.round(startY * ch)));
        const refImg = ctx.getImageData(sx0 - patchR, sy0 - patchR, patchR * 2 + 1, patchR * 2 + 1).data;

        let curPx = sx0;
        let curPy = sy0;
        const path: Array<TrackPoint> = [
          { t: Number(startTime.toFixed(2)), x: Number((sx0 / cw).toFixed(3)), y: Number((sy0 / ch).toFixed(3)) },
        ];

        const steps = Math.max(4, Math.round((endT - startTime) / 0.35));
        for (let s = 1; s <= steps; s++) {
          const t = startTime + ((endT - startTime) * s) / steps;
          await seekTo(t);
          const frame = ctx.getImageData(0, 0, cw, ch).data;

          let bestX = curPx;
          let bestY = curPy;
          let bestErr = Infinity;
          const searchR = 14;

          for (let dy = -searchR; dy <= searchR; dy += 2) {
            for (let dx = -searchR; dx <= searchR; dx += 2) {
              const cx = curPx + dx;
              const cy = curPy + dy;
              if (cx < patchR || cx >= cw - patchR || cy < patchR || cy >= ch - patchR) continue;

              let err = 0;
              for (let py = -patchR; py <= patchR; py += 2) {
                for (let px = -patchR; px <= patchR; px += 2) {
                  const fIdx = ((cy + py) * cw + (cx + px)) * 4;
                  const rIdx = ((py + patchR) * (patchR * 2 + 1) + (px + patchR)) * 4;
                  err +=
                    Math.abs(frame[fIdx] - refImg[rIdx]) +
                    Math.abs(frame[fIdx + 1] - refImg[rIdx + 1]) +
                    Math.abs(frame[fIdx + 2] - refImg[rIdx + 2]);
                }
              }
              if (err < bestErr) {
                bestErr = err;
                bestX = cx;
                bestY = cy;
              }
            }
          }
          curPx = bestX;
          curPy = bestY;
          path.push({
            t: Number(t.toFixed(2)),
            x: Number((curPx / cw).toFixed(3)),
            y: Number((curPy / ch).toFixed(3)),
          });
        }

        URL.revokeObjectURL(video.src);
        resolve({
          start: startTime,
          end: endT,
          x1: Number((sx0 / cw).toFixed(3)),
          y1: Number((sy0 / ch).toFixed(3)),
          x2: Number((curPx / cw).toFixed(3)),
          y2: Number((curPy / ch).toFixed(3)),
          w: Number(boxW.toFixed(3)),
          h: Number(boxH.toFixed(3)),
          path,
        });
      };

      video.onerror = () => resolve(fallback);
    } catch {
      resolve(fallback);
    }
  });
}

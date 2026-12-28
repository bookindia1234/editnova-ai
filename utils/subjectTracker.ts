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

let cocoModelPromise: Promise<any> | null = null;

async function getNeuralDetector() {
  if (typeof window === "undefined") return null;
  if (!cocoModelPromise) {
    cocoModelPromise = (async () => {
      try {
        if (!(window as any).tf) {
          await new Promise<void>((res, rej) => {
            const s = document.createElement("script");
            s.src = "https://" + "cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.20.0/dist/tf.min.js";
            s.crossOrigin = "anonymous";
            s.onload = () => res();
            s.onerror = () => rej();
            document.head.appendChild(s);
          });
        }
        if (!(window as any).cocoSsd) {
          await new Promise<void>((res, rej) => {
            const s = document.createElement("script");
            s.src = "https://" + "cdn.jsdelivr.net/npm/@tensorflow-models/coco-ssd@2.2.3/dist/coco-ssd.min.js";
            s.crossOrigin = "anonymous";
            s.onload = () => res();
            s.onerror = () => rej();
            document.head.appendChild(s);
          });
        }
        if ((window as any).cocoSsd) {
          return await (window as any).cocoSsd.load({ base: "lite_mobilenet_v2" });
        }
      } catch {}
      return null;
    })();
  }
  return cocoModelPromise;
}

export async function trackSubjectInVideo(
  videoFile: File,
  startTime = 0,
  trackDuration = 60,
  anchorX = 0.5,
  anchorY = 0.45
): Promise<TrackResult> {
  const fallback: TrackResult = {
    start: startTime,
    end: startTime + trackDuration,
    x1: anchorX,
    y1: anchorY,
    x2: anchorX,
    y2: anchorY,
    w: 0.3,
    h: 0.32,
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

        const cw = 256;
        const ch = 144;
        const c = document.createElement("canvas");
        c.width = cw;
        c.height = ch;
        const ctx = c.getContext("2d", { willReadFrequently: true });
        if (!ctx) return resolve(fallback);

        const seekTo = async (t: number) => {
          video.currentTime = t;
          await new Promise<void>((r) => {
            video.onseeked = () => r();
            setTimeout(r, 200);
          });
          ctx.drawImage(video, 0, 0, cw, ch);
        };

        const model = await getNeuralDetector();
        await seekTo(startTime);

        let curX = anchorX;
        let curY = anchorY;
        let boxW = 0.28;
        let boxH = 0.32;
        let targetClass = "";

        if (model) {
          try {
            const preds = await model.detect(c);
            if (Array.isArray(preds) && preds.length > 0) {
              // Pick detected object closest to anchor
              let best = preds[0];
              let bestDist = Infinity;
              for (const p of preds) {
                const cx = (p.bbox[0] + p.bbox[2] / 2) / cw;
                const cy = (p.bbox[1] + p.bbox[3] / 2) / ch;
                const d = Math.hypot(cx - anchorX, cy - anchorY);
                if (d < bestDist) {
                  bestDist = d;
                  best = p;
                }
              }
              targetClass = best.class;
              curX = (best.bbox[0] + best.bbox[2] / 2) / cw;
              curY = (best.bbox[1] + best.bbox[3] / 2) / ch;
              boxW = Math.max(0.16, Math.min(0.75, best.bbox[2] / cw));
              boxH = Math.max(0.16, Math.min(0.75, best.bbox[3] / ch));
            }
          } catch {}
        }

        const path: Array<TrackPoint> = [
          { t: Number(startTime.toFixed(2)), x: Number(curX.toFixed(3)), y: Number(curY.toFixed(3)) },
        ];

        const stepSec = 0.4;
        const steps = Math.max(3, Math.round((endT - startTime) / stepSec));

        for (let s = 1; s <= steps; s++) {
          const t = startTime + ((endT - startTime) * s) / steps;
          await seekTo(t);

          if (model) {
            try {
              const preds = await model.detect(c);
              const candidates = targetClass ? preds.filter((p: any) => p.class === targetClass) : preds;
              const list = candidates.length ? candidates : preds;
              if (list.length > 0) {
                let best = list[0];
                let bestDist = Infinity;
                for (const p of list) {
                  const cx = (p.bbox[0] + p.bbox[2] / 2) / cw;
                  const cy = (p.bbox[1] + p.bbox[3] / 2) / ch;
                  const d = Math.hypot(cx - curX, cy - curY);
                  if (d < bestDist) {
                    bestDist = d;
                    best = p;
                  }
                }
                if (bestDist < 0.38) {
                  curX = (best.bbox[0] + best.bbox[2] / 2) / cw;
                  curY = (best.bbox[1] + best.bbox[3] / 2) / ch;
                }
              }
            } catch {}
          }

          path.push({
            t: Number(t.toFixed(2)),
            x: Number(curX.toFixed(3)),
            y: Number(curY.toFixed(3)),
          });
        }

        URL.revokeObjectURL(video.src);
        const first = path[0];
        const last = path[path.length - 1];
        resolve({
          start: startTime,
          end: endT,
          x1: first.x,
          y1: first.y,
          x2: last.x,
          y2: last.y,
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

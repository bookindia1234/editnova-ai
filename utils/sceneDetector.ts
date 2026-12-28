export async function detectSceneCuts(videoFile: File, maxSeconds = 90): Promise<Array<number>> {
  return new Promise((resolve) => {
    try {
      const video = document.createElement("video");
      video.src = URL.createObjectURL(videoFile);
      video.muted = true;
      video.playsInline = true;

      video.onloadedmetadata = async () => {
        const dur = Math.min(maxSeconds, isFinite(video.duration) ? video.duration : 0);
        if (dur < 2) {
          URL.revokeObjectURL(video.src);
          return resolve([]);
        }

        const c = document.createElement("canvas");
        c.width = 64;
        c.height = 36;
        const ctx = c.getContext("2d", { willReadFrequently: true });
        if (!ctx) return resolve([]);

        const step = 0.4; // Check every 0.4s
        let prevData: Uint8ClampedArray | null = null;
        const cuts: Array<number> = [];
        let lastCut = 0;

        for (let t = 0.2; t < dur - 0.5; t += step) {
          video.currentTime = t;
          await new Promise<void>((res) => {
            video.onseeked = () => res();
            setTimeout(res, 180);
          });

          ctx.drawImage(video, 0, 0, c.width, c.height);
          const currData = ctx.getImageData(0, 0, c.width, c.height).data;

          if (prevData) {
            let diffSum = 0;
            for (let i = 0; i < currData.length; i += 4) {
              diffSum +=
                Math.abs(currData[i] - prevData[i]) +
                Math.abs(currData[i + 1] - prevData[i + 1]) +
                Math.abs(currData[i + 2] - prevData[i + 2]);
            }
            const avgDiff = diffSum / ((currData.length / 4) * 3);
            // Trigger scene cut when average pixel shift exceeds threshold and is at least 1.5s from last cut
            if (avgDiff > 34 && t - lastCut >= 1.5) {
              cuts.push(Number(t.toFixed(2)));
              lastCut = t;
            }
          }
          prevData = new Uint8ClampedArray(currData);
        }

        URL.revokeObjectURL(video.src);
        resolve(cuts);
      };

      video.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";

export default function LandingPage() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [pct, setPct] = useState(0);
  const [skipped, setSkipped] = useState(false);

  useEffect(() => {
    const t0 = performance.now();
    let rafId: number;
    const tick = (t: number) => {
      const n = Math.min(100, Math.max(0, Math.round((t - t0) / 48)));
      setPct(n);
      if (n < 100 && !skipped) rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [skipped]);
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const x = cv.getContext("2d");
    if (!x) return;

    const cmd = "Make it cinematic with captions";
    const box = (a: number, b: number, w: number, h: number, c: string, r = 12) => {
      x.fillStyle = c;
      x.beginPath();
      x.roundRect(a, b, w, h, r);
      x.fill();
    };
    const txt = (t: string, a: number, b: number, z: number, c: string, al: CanvasTextAlign = "center") => {
      x.font = `800 ${z}px system-ui, sans-serif`;
      x.fillStyle = c;
      x.textAlign = al;
      x.fillText(t, a, b);
    };

    let rafId: number;
    const draw = (ms: number) => {
      const t = (ms / 1000) % 8;
      const done = t > 2.6;
      const z = done ? 1.08 + 0.05 * Math.sin(t * 1.5) : 1;

      x.clearRect(0, 0, 640, 560);
      x.save();
      x.beginPath();
      x.roundRect(0, 0, 640, 360, 18);
      x.clip();
      x.translate(320, 180);
      x.scale(z, z);
      x.translate(-320, -180);

      const g = x.createLinearGradient(0, 0, 0, 360);
      g.addColorStop(0, done ? "#2b1b63" : "#8b95a5");
      g.addColorStop(1, done ? "#ff8a5c" : "#c5cbd3");
      x.fillStyle = g;
      x.fillRect(0, 0, 640, 360);

      x.fillStyle = done ? "#ffd36b" : "#eee";
      x.beginPath();
      x.arc(460, 190 - t * 6, 46, 0, Math.PI * 2);
      x.fill();

      [
        ["#4b3a75", "#7b8494", 250],
        ["#1d1438", "#59616f", 300],
      ].forEach(([a, b, y], i) => {
        x.fillStyle = String(done ? a : b);
        x.beginPath();
        x.moveTo(0, 360);
        for (let k = 0; k <= 640; k += 80) {
          x.lineTo(k, Number(y) + Math.sin(k / 90 + i * 2 + t * 0.4) * 38);
        }
        x.lineTo(640, 360);
        x.fill();
      });
      x.restore();

      if (done) {
        box(0, 0, 640, 34, "#000", 0);
        box(0, 326, 640, 34, "#000", 0);
        const words = ["CHASE", "THE", "GOLDEN", "HOUR"];
        const n = Math.floor(t * 2) % 4;
        box(220, 258, 200, 54, "#000a");
        txt(words[n], 320, 296, 34, "#ffcc4d");
      }

      box(0, 376, 640, 52, "#ffffff14");
      txt(cmd.slice(0, Math.floor(t * 15)) + (t < 2.2 ? "|" : ""), 20, 410, 23, "#fff", "left");
      box(534, 384, 96, 36, done ? "#6fe3c4" : "#8b7bff");
      txt(done ? "Done" : "AI edit", 582, 409, 18, "#08070f");

      const cut = done ? 8 : 0;
      [0, 1, 2, 3].forEach((i) =>
        box(i * 160 + (i ? cut / 2 : 0), 446, 160 - cut, 48, ["#8b7bff", "#6c5ce0", "#a293ff", "#7a68f0"][i], 8)
      );
      box(0, 504, done ? 640 : 0, 20, "#ffcc4d", 6);
      box(0, 532, Math.max(0, Math.min(640, (t - 3) * 300)), 20, "#6fe3c4", 6);
      box((t / 8) * 637, 440, 3, 120, "#fff", 2);

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, []);
  return (
    <div style={{ minHeight: "100vh", background: "#08070f", color: "#f3f1ff", fontFamily: "system-ui, sans-serif", textAlign: "center" }}>
      <style>{`
        @keyframes line { from { width: 0 } to { width: 100% } }
        @keyframes reveal { from { opacity: 0; filter: blur(18px); transform: translateY(24px) } }
        @keyframes curtain { to { transform: translateY(-100%); visibility: hidden } }
        @keyframes flash { 0% { opacity: 0; transform: scale(1.6) } 30%, 75% { opacity: 1; transform: none } 100% { opacity: 0; transform: scale(.9) } }
        @keyframes snap { from { opacity: 0; transform: translateX(-100vw) } to { opacity: 1; transform: none } }
        @keyframes snapr { from { opacity: 0; transform: translateX(100vw) } to { opacity: 1; transform: none } }
        @keyframes gone { to { opacity: 0 } }
        @keyframes draw { to { stroke-dashoffset: 0 } }
        @keyframes fill { to { fill: #fff } }
        .en-splash { position: fixed; inset: 0; z-index: 50; background: #08070f; overflow: hidden; animation: curtain .8s 5s cubic-bezier(.8,0,.15,1) forwards; cursor: pointer; }
        .en-splash > * { position: absolute; left: 0; right: 0; margin: auto; }
        .en-w { top: 42%; font-size: clamp(3rem, 17vw, 7rem); font-weight: 900; opacity: 0; animation: flash .5s forwards; }
        .en-c { top: 34%; width: 240px; height: 18px; border-radius: 5px; background: #8b7bff; opacity: 0; animation: snap .6s 1.5s cubic-bezier(.3,1.5,.5,1) forwards, gone .3s 2.4s forwards; }
        .en-c2 { margin-top: 26px; background: #6fe3c4; animation-name: snapr, gone; animation-delay: 1.65s, 2.4s; }
        .en-c3 { margin-top: 52px; background: #ff8fab; animation-delay: 1.8s, 2.4s; }
        .en-svg { top: 30%; width: min(92vw, 520px); filter: drop-shadow(0 0 14px #8b7bff); }
        .en-svg text { font: 900 52px system-ui, sans-serif; fill: transparent; stroke: #fff; stroke-width: 1.2; stroke-dasharray: 320; stroke-dashoffset: 320; animation: draw 1.6s 2.5s forwards, fill .5s 3.8s forwards; }
        .en-bar { top: 58%; width: 220px; height: 4px; background: #ffffff22; }
        .en-bar i { display: block; height: 100%; width: 0; background: #6fe3c4; animation: line 4.8s linear forwards; }
        .en-pct { top: 61%; font-size: 14px; font-weight: 700; color: #94a3b8; }
        .en-h1 { font-size: clamp(2rem, 7vw, 3.2rem); margin-bottom: 24px; animation: reveal .9s 5.2s cubic-bezier(.2,.8,.2,1) both; }
        .en-demo { padding: 12px; border-radius: 24px; background: #ffffff0d; border: 1px solid #ffffff1f; box-shadow: 0 30px 90px #6b55ff40; animation: reveal .9s 5.35s both; }
        .en-go { display: inline-block; margin-top: 28px; padding: 16px 40px; border-radius: 40px; background: linear-gradient(90deg, #8b7bff, #6fe3c4); color: #08070f; font-weight: 800; text-decoration: none; animation: reveal .9s 5.6s both; }
        .en-now .en-h1, .en-now .en-demo, .en-now .en-go { animation-delay: 0s; }
      `}</style>

      {!skipped && (
        <div className="en-splash" onClick={() => setSkipped(true)} title="Tap to skip intro">
          <div className="en-w" style={{ animationDelay: "0s" }}>CUT</div>
          <div className="en-w" style={{ animationDelay: ".5s" }}>EDIT</div>
          <div className="en-w" style={{ animationDelay: "1s" }}>CREATE</div>
          <div className="en-c" />
          <div className="en-c en-c2" />
          <div className="en-c en-c3" />
          <svg className="en-svg" viewBox="0 0 400 80">
            <text x="200" y="58" textAnchor="middle">EditNova AI</text>
          </svg>
          <div className="en-bar"><i /></div>
          <div className="en-pct">{pct}%</div>
        </div>
      )}

      <main className={skipped ? "en-now" : ""} style={{ maxWidth: 720, margin: "auto", padding: "40px 20px" }}>
        <h1 className="en-h1">Type it. Watch it edit.</h1>
        <div className="en-demo">
          <canvas ref={canvasRef} width={640} height={560} style={{ display: "block", width: "100%", height: "auto" }} />
        </div>
        <Link className="en-go" href="/dashboard">
          Get started
        </Link>

        <footer style={{ marginTop: 48, paddingTop: 20, borderTop: "1px solid rgba(255,255,255,0.08)", fontSize: 12, color: "#94a3b8", display: "flex", justifyContent: "center", gap: 18, flexWrap: "wrap" }}>
          <Link href="/pricing" style={{ color: "#cbd5e1", textDecoration: "none" }}>Pricing</Link>
          <Link href="/legal" style={{ color: "#cbd5e1", textDecoration: "none" }}>Privacy, Terms & Refunds</Link>
          <span>© {new Date().getFullYear()} EditNova AI</span>
        </footer>
      </main>
    </div>
  );
}

import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "EditNova AI — Universal AI Video Editor",
  description: "Edit long videos, viral Shorts & brand reels in simple English or Hinglish.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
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
          .en-splash { position: fixed; inset: 0; z-index: 9999; background: #08070f; overflow: hidden; animation: curtain .8s 5s cubic-bezier(.8,0,.15,1) forwards; cursor: pointer; }
          .en-splash > * { position: absolute; left: 0; right: 0; margin: auto; }
          .en-w { top: 42%; font-size: clamp(3rem, 17vw, 7rem); font-weight: 900; color: #fff; text-align: center; opacity: 0; animation: flash .5s forwards; }
          .en-c { top: 34%; width: 240px; height: 18px; border-radius: 5px; background: #8b7bff; opacity: 0; animation: snap .6s 1.5s cubic-bezier(.3,1.5,.5,1) forwards, gone .3s 2.4s forwards; }
          .en-c2 { margin-top: 26px; background: #6fe3c4; animation-name: snapr, gone; animation-delay: 1.65s, 2.4s; }
          .en-c3 { margin-top: 52px; background: #ff8fab; animation-delay: 1.8s, 2.4s; }
          .en-svg { top: 30%; width: min(92vw, 520px); filter: drop-shadow(0 0 14px #8b7bff); }
          .en-svg text { font: 900 52px system-ui, sans-serif; fill: transparent; stroke: #fff; stroke-width: 1.2; stroke-dasharray: 320; stroke-dashoffset: 320; animation: draw 1.6s 2.5s forwards, fill .5s 3.8s forwards; }
          .en-bar { top: 58%; width: 220px; height: 4px; background: #ffffff22; }
          .en-bar i { display: block; height: 100%; width: 0; background: #6fe3c4; animation: line 4.8s linear forwards; }
          .en-pct { top: 61%; font-size: 14px; font-weight: 700; color: #94a3b8; text-align: center; }
          .en-h1 { font-size: clamp(2rem, 7vw, 3.2rem); margin-bottom: 24px; animation: reveal .9s 5.2s cubic-bezier(.2,.8,.2,1) both; }
          .en-demo { padding: 12px; border-radius: 24px; background: #ffffff0d; border: 1px solid #ffffff1f; box-shadow: 0 30px 90px #6b55ff40; animation: reveal .9s 5.35s both; }
          .en-go { display: inline-block; margin-top: 28px; padding: 16px 40px; border-radius: 40px; background: linear-gradient(90deg, #8b7bff, #6fe3c4); color: #08070f; font-weight: 800; text-decoration: none; animation: reveal .9s 5.6s both; }
          .en-now .en-h1, .en-now .en-demo, .en-now .en-go { animation-delay: 0s; }
        `}</style>
      </head>
      <body style={{ margin: 0, background: "#08070f" }}>{children}</body>
    </html>
  );
}

"use client";

import React, { useRef, useState } from "react";
import { MemeAsset, ProjectState } from "@/app/types";

type Props = {
  project: ProjectState;
  duration: number;
  currentTime: number;
  thumbs: Array<string>;
  memeLib: Array<MemeAsset>;
  selectedSegId: string | null;
  onSelectSeg: (id: string | null) => void;
  onCycleTransition: (segId: string) => void;
  onScrub: (t: number) => void;
  onUpdateClipTime: (
    kind: "caption" | "overlay" | "music",
    id: string,
    newStart: number,
    newEnd: number
  ) => void;
  onTapAddTrack: (kind: "meme" | "caption" | "music") => void;
};

export default function MultiTrackTimeline({
  project,
  duration,
  currentTime,
  thumbs,
  memeLib,
  selectedSegId,
  onSelectSeg,
  onCycleTransition,
  onScrub,
  onUpdateClipTime,
  onTapAddTrack,
}: Props) {
  const [zoom, setZoom] = useState(1);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const dragState = useRef<{
    kind: "caption" | "overlay" | "music";
    id: string;
    mode: "move" | "left" | "right";
    startX: number;
    origStart: number;
    origEnd: number;
  } | null>(null);

  const safeDur = duration || 1;
  const formatTime = (s: number) => `${Math.floor(s / 60)}:${Math.floor(s % 60).toString().padStart(2, "0")}`;

  const handleTrackPointerDown = (
    e: React.PointerEvent,
    kind: "caption" | "overlay" | "music",
    id: string,
    mode: "move" | "left" | "right",
    origStart: number,
    origEnd: number
  ) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragState.current = { kind, id, mode, startX: e.clientX, origStart, origEnd };
  };

  const handleTrackPointerMove = (e: React.PointerEvent) => {
    const d = dragState.current;
    if (!d || !duration) return;
    e.stopPropagation();
    const container = scrollRef.current?.firstElementChild as HTMLElement | null;
    const totalW = container?.getBoundingClientRect().width || 300;
    const deltaSec = ((e.clientX - d.startX) / totalW) * duration;

    if (d.mode === "move") {
      const len = d.origEnd - d.origStart;
      const nextStart = Math.max(0, Math.min(duration - len, d.origStart + deltaSec));
      onUpdateClipTime(d.kind, d.id, nextStart, nextStart + len);
    } else if (d.mode === "left") {
      const nextStart = Math.max(0, Math.min(d.origEnd - 0.3, d.origStart + deltaSec));
      onUpdateClipTime(d.kind, d.id, nextStart, d.origEnd);
    } else {
      const nextEnd = Math.max(d.origStart + 0.3, Math.min(duration, d.origEnd + deltaSec));
      onUpdateClipTime(d.kind, d.id, d.origStart, nextEnd);
    }
  };
  const renderDraggableBar = (
    kind: "caption" | "overlay" | "music",
    id: string,
    label: string,
    start: number,
    end: number,
    bg: string
  ) => (
    <div
      key={id}
      style={{
        position: "relative",
        height: 28,
        background: "rgba(255,255,255,0.03)",
        borderRadius: 6,
        marginTop: 4,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => handleTrackPointerDown(e, kind, id, "move", start, end)}
        onPointerMove={handleTrackPointerMove}
        onPointerUp={() => (dragState.current = null)}
        style={{
          position: "absolute",
          top: 1,
          bottom: 1,
          left: `${(start / safeDur) * 100}%`,
          width: `${Math.max(6, ((end - start) / safeDur) * 100)}%`,
          background: bg,
          borderRadius: 6,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          cursor: "grab",
          touchAction: "none",
          overflow: "hidden",
        }}
      >
        <span
          onPointerDown={(e) => handleTrackPointerDown(e, kind, id, "left", start, end)}
          style={{ width: 18, height: "100%", background: "#ffffff", cursor: "ew-resize", flexShrink: 0 }}
        />
        <span style={{ fontSize: 10, fontWeight: 700, color: "#fff", padding: "0 4px", overflow: "hidden", whiteSpace: "nowrap" }}>
          {label}
        </span>
        <span
          onPointerDown={(e) => handleTrackPointerDown(e, kind, id, "right", start, end)}
          style={{ width: 18, height: "100%", background: "#ffffff", cursor: "ew-resize", flexShrink: 0 }}
        />
      </div>
    </div>
  );

  return (
    <div style={{ background: "#0e131f", padding: 12, borderRadius: 16, border: "1px solid #1e293b" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12, color: "#94a3b8", marginBottom: 8 }}>
        <strong style={{ color: "#f8fafc" }}>
          {formatTime(currentTime)} <span style={{ color: "#64748b" }}>/ {formatTime(duration)}</span>
        </strong>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <button onClick={() => setZoom((z) => Math.max(1, +(z - 0.5).toFixed(1)))} style={zoomBtn}>−</button>
          <span style={{ minWidth: 38, textAlign: "center" }}>{Math.round(zoom * 100)}%</span>
          <button onClick={() => setZoom((z) => Math.min(8, +(z + 0.5).toFixed(1)))} style={zoomBtn}>+</button>
        </div>
      </div>

      <div ref={scrollRef} style={{ overflowX: "auto", paddingBottom: 6 }}>
                <div
          onPointerDown={(e) => {
            if (!duration) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            const rect = e.currentTarget.getBoundingClientRect();
            onScrub(Math.max(0, Math.min(duration, ((e.clientX - rect.left) / rect.width) * duration)));
          }}
          onPointerMove={(e) => {
            if (!e.currentTarget.hasPointerCapture(e.pointerId) || !duration || dragState.current) return;
            const rect = e.currentTarget.getBoundingClientRect();
            onScrub(Math.max(0, Math.min(duration, ((e.clientX - rect.left) / rect.width) * duration)));
          }}
          onPointerUp={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
          }}
          style={{
            position: "relative",
            width: `${zoom * 100}%`,
            minHeight: 150,
            background: "#070a12",
            borderRadius: 10,
            padding: "8px 0",
            cursor: "ew-resize",
            touchAction: "none",
          }}
        >
          <div style={{ position: "relative", height: 50, background: "#0f172a", borderRadius: 6 }}>
            {project.segs.map((seg, idx) => (
              <div
                key={seg.id}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectSeg(seg.id === selectedSegId ? null : seg.id);
                }}
                style={{
                  position: "absolute",
                  top: 0,
                  height: 50,
                  left: `${(seg.start / safeDur) * 100}%`,
                  width: `${((seg.end - seg.start) / safeDur) * 100}%`,
                  border: seg.id === selectedSegId ? "2px solid #f59e0b" : "1px solid #334155",
                  borderRadius: 6,
                  overflow: "visible",
                  display: "flex",
                }}
              >
                <div style={{ width: "100%", height: "100%", display: "flex", overflow: "hidden", borderRadius: 5 }}>
                  {thumbs.map((src, i) => (
                    <img key={i} src={src} alt="" style={{ width: `${100 / (thumbs.length || 1)}%`, height: "100%", objectFit: "cover" }} />
                  ))}
                </div>

                {idx > 0 && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onCycleTransition(seg.id);
                    }}
                    title={`Transition: ${seg.transition}`}
                    style={{
                      position: "absolute",
                      left: -13,
                      top: 12,
                      width: 26,
                      height: 26,
                      borderRadius: "50%",
                      background: seg.transition === "none" ? "#1e293b" : "#f59e0b",
                      color: seg.transition === "none" ? "#fff" : "#000",
                      border: "2px solid #070a12",
                      fontSize: 12,
                      fontWeight: 900,
                      cursor: "pointer",
                      zIndex: 5,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {seg.transition === "none" ? "+" : "⇄"}
                  </button>
                )}
              </div>
            ))}
          </div>
          {project.captions.map((c) =>
            renderDraggableBar("caption", c.id, `T: ${c.text}`, c.start, c.end, "#0284c7")
          )}

          {project.overlays.map((ov) =>
            renderDraggableBar(
              "overlay",
              ov.id,
              memeLib.find((m) => m.id === ov.assetId)?.name || "Meme",
              ov.start,
              ov.end,
              "#9333ea"
            )
          )}

          {project.music.map((m) =>
            renderDraggableBar("music", m.id, `♪ ${m.name}`, m.start, m.end, "#059669")
          )}

          <div style={{ display: "flex", gap: 6, marginTop: 8, padding: "0 6px" }}>
            <button onClick={(e) => { e.stopPropagation(); onTapAddTrack("caption"); }} style={addLaneBtn("#38bdf8")}>
              + Text
            </button>
            <button onClick={(e) => { e.stopPropagation(); onTapAddTrack("meme"); }} style={addLaneBtn("#c084fc")}>
              + Meme / SFX
            </button>
            <button onClick={(e) => { e.stopPropagation(); onTapAddTrack("music"); }} style={addLaneBtn("#34d399")}>
              + Music
            </button>
          </div>

          {duration > 0 && (
            <div
              style={{
                position: "absolute",
                top: 0,
                bottom: 0,
                width: 2,
                background: "#f59e0b",
                boxShadow: "0 0 8px rgba(245,158,11,0.9)",
                left: `${(currentTime / safeDur) * 100}%`,
                pointerEvents: "none",
              }}
            >
              <div style={{ position: "absolute", top: 0, left: -5, width: 12, height: 12, borderRadius: "50%", background: "#f59e0b" }} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const zoomBtn: React.CSSProperties = {
  background: "#1e293b",
  color: "#fff",
  border: 0,
  borderRadius: 6,
  padding: "2px 8px",
  fontWeight: 700,
  cursor: "pointer",
};

const addLaneBtn = (color: string): React.CSSProperties => ({
  background: "rgba(255,255,255,0.05)",
  color,
  border: `1px dashed ${color}`,
  borderRadius: 6,
  padding: "4px 10px",
  fontSize: 11,
  fontWeight: 700,
  cursor: "pointer",
});

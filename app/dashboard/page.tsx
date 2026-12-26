"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Film, Scissors, ShoppingBag, Sparkles, ArrowRight, FolderOpen } from "lucide-react";
import { getUserUsage, listProjectsLocal, SavedProject } from "@/utils/projectStore";
import { syncPlanFromCloud, signOutUser } from "@/utils/supabase";

export default function DashboardPage() {
  const [usage, setUsage] = useState(getUserUsage());
  const [projects, setProjects] = useState<Array<SavedProject>>([]);
  const [userEmail, setUserEmail] = useState("");

  useEffect(() => {
    setUsage(getUserUsage());
    if (typeof window !== "undefined") {
      setUserEmail(localStorage.getItem("editnova_user_email") || "");
    }
    syncPlanFromCloud().then((row) => {
      if (row?.email) setUserEmail(row.email);
      setUsage(getUserUsage());
    });
    listProjectsLocal().then(setProjects);
  }, []);

  const tools = [
    {
      title: "AI Magic Director",
      desc: "Pro cinema camera moves, studio film looks & simple English/Hinglish AI edits.",
      href: "/ai-editor",
      icon: <Sparkles size={20} color="#ffb300" />,
      badge: "2–10 Credits",
      locked: false,
    },
    {
      title: "Multi-Track Studio",
      desc: "Native mobile timeline with Trim, Music, Text, Adjust, Filter, Frame & AI tabs.",
      href: "/studio",
      icon: <Film size={20} color="#ffb300" />,
      badge: "Free Tool",
      locked: false,
    },
    {
      title: "Photo-to-Brand-Reel",
      desc: "Turn 1–5 product photos into an animated 9:16 commercial Reel with AI ad hooks.",
      href: usage.limits.canPhotoReel ? "/brand-reel" : "/pricing",
      icon: <ShoppingBag size={20} color="#ffb300" />,
      badge: usage.limits.canPhotoReel ? "Unlocked" : "Pro & Ultra",
      locked: !usage.limits.canPhotoReel,
    },
    {
      title: "Long-to-Shorts Clipper",
      desc: "Extract viral 30s–60s Shorts from 1–2 hr videos with auto-music & zoom captions.",
      href: usage.limits.canClipper ? "/clipper" : "/pricing",
      icon: <Scissors size={20} color="#ffb300" />,
      badge: usage.limits.canClipper ? "Unlocked" : "Pro & Ultra",
      locked: !usage.limits.canClipper,
    },
  ];
  return (
    <div style={{ minHeight: "100dvh", background: "#131313", color: "#fff", fontFamily: "Inter, system-ui, sans-serif", padding: "16px" }}>
      <div style={{ maxWidth: 520, margin: "0 auto", display: "flex", flexDirection: "column", gap: 16 }}>
        {/* Clean Native Top Bar */}
        <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <Link href="/" style={{ textDecoration: "none", color: "#fff", fontWeight: 700, fontSize: 16 }}>
            EditNova AI
          </Link>

          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            {userEmail ? (
              <button
                onClick={signOutUser}
                style={{ border: 0, background: "#2b2b2b", color: "#ddd", borderRadius: 22, padding: "8px 14px", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
              >
                {userEmail.split("@")[0]} ▾
              </button>
            ) : (
              <Link
                href="/login"
                style={{ textDecoration: "none", background: "#2b2b2b", color: "#fff", borderRadius: 22, padding: "8px 16px", fontSize: 12, fontWeight: 600 }}
              >
                Sign In
              </Link>
            )}

            <Link
              href="/pricing"
              style={{ textDecoration: "none", background: "#ffb300", color: "#000", borderRadius: 22, padding: "8px 18px", fontSize: 12, fontWeight: 700 }}
            >
              Upgrade
            </Link>
          </div>
        </header>

        {/* Clean Plan & Credits Strip */}
        <div style={{ background: "#1d1d1d", borderRadius: 16, padding: "14px 16px", display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 13 }}>
          <div>
            <div style={{ color: "#aaa", fontSize: 11 }}>Current Plan</div>
            <strong style={{ color: "#ffb300", fontSize: 15 }}>{usage.limits.name}</strong>
          </div>
          <div style={{ textAlign: "center" }}>
            <div style={{ color: "#aaa", fontSize: 11 }}>Videos</div>
            <strong>{usage.videosUsed}/{usage.limits.maxVideos > 9000 ? "∞" : usage.limits.maxVideos}</strong>
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={{ color: "#aaa", fontSize: 11 }}>AI Credits</div>
            <strong>{usage.limits.maxCredits - usage.creditsUsed}</strong>
          </div>
        </div>

        {/* 4 Clean Native Studio Cards */}
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {tools.map((t) => (
            <Link
              key={t.title}
              href={t.href}
              style={{
                background: "#1d1d1d",
                borderRadius: 16,
                padding: 16,
                textDecoration: "none",
                color: "#fff",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 14,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                <div style={{ width: 48, height: 48, borderRadius: 12, background: "#2b2b2b", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  {t.icon}
                </div>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                    <strong style={{ fontSize: 15 }}>{t.title}</strong>
                    <span style={{ background: t.locked ? "#333" : "#2b2b2b", color: t.locked ? "#ffb300" : "#aaa", fontSize: 10, fontWeight: 700, padding: "3px 8px", borderRadius: 99 }}>
                      {t.badge}
                    </span>
                  </div>
                  <p style={{ margin: 0, fontSize: 12, color: "#aaa", lineHeight: 1.4 }}>{t.desc}</p>
                </div>
              </div>
              <ArrowRight size={18} color="#ffb300" style={{ flexShrink: 0 }} />
            </Link>
          ))}
        </div>

        {/* Saved Projects */}
        <div style={{ background: "#1d1d1d", borderRadius: 16, padding: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10, fontSize: 14, fontWeight: 700 }}>
            <FolderOpen size={16} color="#ffb300" /> Recent Projects
          </div>
          {projects.length === 0 ? (
            <div style={{ fontSize: 12, color: "#777" }}>No saved projects yet. Tap any tool above to start.</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {projects.map((p) => (
                <Link
                  key={p.id}
                  href={`/studio?projectId=${p.id}`}
                  style={{ background: "#2b2b2b", borderRadius: 12, padding: "10px 14px", textDecoration: "none", color: "#fff", display: "flex", justifyContent: "space-between", fontSize: 13 }}
                >
                  <strong>{p.name}</strong>
                  <span style={{ color: "#aaa", fontSize: 11 }}>{new Date(p.updatedAt).toLocaleDateString()}</span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

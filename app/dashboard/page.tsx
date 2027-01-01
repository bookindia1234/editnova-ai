"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Sparkles, Scissors, ShoppingBag, Film, Crown, LogIn, UserCheck } from "lucide-react";
import { getUserUsage } from "@/utils/projectStore";
import { supabase, signOutUser, syncPlanFromCloud } from "@/utils/supabase";

export default function EditNovaDashboardPage() {
  const [usage, setUsage] = useState<ReturnType<typeof getUserUsage> | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);

  useEffect(() => {
    setUsage(getUserUsage());
    supabase?.auth.getUser().then(({ data }) => setUserEmail(data.user?.email || null));
    syncPlanFromCloud().then(() => setUsage(getUserUsage()));
  }, []);

  const creditsLeft = usage ? Math.max(0, usage.limits.maxCredits - usage.creditsUsed) : 0;

  return (
    <div style={{ maxWidth: 460, minHeight: "100dvh", margin: "0 auto", padding: "16px 14px 32px", color: "#ececee", fontFamily: "'Inter', system-ui, sans-serif" }}>
      {/* Top Bar */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 17, fontWeight: 700, letterSpacing: "-0.02em" }}>EditNova</span>
          <span style={{ fontSize: 11, color: "#8b93ff", background: "#141724", border: "1px solid rgba(139,147,255,0.25)", padding: "2px 8px", borderRadius: 6 }}>
            AI Studio
          </span>
        </div>

        <div style={{ display: "flex", gap: 6 }}>
          {userEmail ? (
            <button
              onClick={async () => {
                await signOutUser();
                setUserEmail(null);
                setUsage(getUserUsage());
              }}
              className="en-btn"
              style={{ minHeight: 32, padding: "4px 10px" }}
            >
              <UserCheck size={14} color="#8b93ff" /> Sign Out
            </button>
          ) : (
            <Link href="/login" className="en-btn" style={{ minHeight: 32, padding: "4px 12px" }}>
              <LogIn size={14} color="#8b93ff" /> Sign In
            </Link>
          )}
          <Link href="/pricing" className="en-btn en-btn-primary" style={{ minHeight: 32, padding: "4px 12px" }}>
            <Crown size={14} /> Upgrade
          </Link>
        </div>
      </div>

      {/* Plan & Credits Card */}
      <div className="en-card" style={{ padding: 16, marginBottom: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          <div>
            <div style={{ fontSize: 11, color: "#83858f" }}>ACTIVE PLAN</div>
            <div style={{ fontSize: 16, fontWeight: 700, color: "#fff" }}>{usage?.limits.name || "Free Trial"}</div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: 11, color: "#83858f" }}>AI CREDITS</div>
            <div style={{ fontSize: 16, fontWeight: 700, color: "#8b93ff" }}>{creditsLeft}</div>
          </div>
        </div>
        {userEmail && <div style={{ fontSize: 11, color: "#83858f" }}>Signed in as {userEmail}</div>}
      </div>

      {/* 4 Studio Launch Cards */}
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <Link href="/studio" className="en-card" style={{ padding: 16, textDecoration: "none", color: "inherit", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ width: 40, height: 40, borderRadius: 10, background: "linear-gradient(160deg, #8b93ff, #4b55e8)", display: "grid", placeItems: "center" }}>
              <Film size={20} color="#fff" />
            </div>
            <div>
              <div style={{ fontSize: 14, fontWeight: 700 }}>Multi-Track Video Studio</div>
              <div style={{ fontSize: 12, color: "#83858f" }}>Filmstrip trim, text, music, AI subs & beat sync</div>
            </div>
          </div>
          <span className="en-btn en-btn-primary" style={{ minHeight: 32, padding: "4px 12px" }}>Open</span>
        </Link>

        <Link href="/ai-editor" className="en-card" style={{ padding: 16, textDecoration: "none", color: "inherit", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ width: 40, height: 40, borderRadius: 10, background: "#232739", border: "1px solid rgba(255,255,255,0.1)", display: "grid", placeItems: "center" }}>
              <Sparkles size={20} color="#8b93ff" />
            </div>
            <div>
              <div style={{ fontSize: 14, fontWeight: 700 }}>AI Magic Director</div>
              <div style={{ fontSize: 12, color: "#83858f" }}>1-prompt camera moves, hooks & cinema looks</div>
            </div>
          </div>
          <span className="en-btn" style={{ minHeight: 32, padding: "4px 12px" }}>Open</span>
        </Link>

        <Link href="/clipper" className="en-card" style={{ padding: 16, textDecoration: "none", color: "inherit", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ width: 40, height: 40, borderRadius: 10, background: "#232739", border: "1px solid rgba(255,255,255,0.1)", display: "grid", placeItems: "center" }}>
              <Scissors size={20} color="#8b93ff" />
            </div>
            <div>
              <div style={{ fontSize: 14, fontWeight: 700 }}>Long-to-Shorts Clipper</div>
              <div style={{ fontSize: 12, color: "#83858f" }}>Turn long videos into viral 9:16 Shorts</div>
            </div>
          </div>
          <span className="en-btn" style={{ minHeight: 32, padding: "4px 12px" }}>Open</span>
        </Link>

        <Link href="/brand-reel" className="en-card" style={{ padding: 16, textDecoration: "none", color: "inherit", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ width: 40, height: 40, borderRadius: 10, background: "#232739", border: "1px solid rgba(255,255,255,0.1)", display: "grid", placeItems: "center" }}>
              <ShoppingBag size={20} color="#8b93ff" />
            </div>
            <div>
              <div style={{ fontSize: 14, fontWeight: 700 }}>Photo-to-Brand-Reel</div>
              <div style={{ fontSize: 12, color: "#83858f" }}>Turn product photos into 3D ad Reels</div>
            </div>
          </div>
          <span className="en-btn" style={{ minHeight: 32, padding: "4px 12px" }}>Open</span>
        </Link>
      </div>
    </div>
  );
}


import { createClient } from "@supabase/supabase-js";
import { PlanTier } from "./projectStore";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

export const supabase =
  supabaseUrl && supabaseAnonKey ? createClient(supabaseUrl, supabaseAnonKey) : null;

export async function sendEmailOtp(email: string) {
  if (!supabase) throw new Error("Supabase keys missing in Vercel.");
  const { error } = await supabase.auth.signInWithOtp({
    email: email.trim(),
    options: {
      shouldCreateUser: true,
      emailRedirectTo:
        typeof window !== "undefined"
          ? `${window.location.origin}/dashboard`
          : "https://vercel.app",
    },
  });
  if (error) throw error;
}

export async function verifyEmailOtp(email: string, token: string) {
  if (!supabase) throw new Error("Supabase keys missing in Vercel.");
  const { data, error } = await supabase.auth.verifyOtp({
    email: email.trim(),
    token: token.trim(),
    type: "email",
  });
  if (error) throw error;
  if (data.user) {
    await syncPlanFromCloud(data.user.id, data.user.email || email);
  }
  return data.user;
}

export async function syncPlanFromCloud(userId?: string, email?: string) {
  if (!supabase) return null;
  let uid = userId;
  let userEmail = email;
  if (!uid) {
    const { data } = await supabase.auth.getUser();
    uid = data.user?.id;
    userEmail = data.user?.email;
  }
  if (!uid) return null;

  const { data: row } = await supabase
    .from("user_plans")
    .select("*")
    .eq("user_id", uid)
    .single();

  if (!row) {
    const fresh = {
      user_id: uid,
      email: userEmail || "",
      tier: "trial",
      videos_used: 0,
      credits_used: 0,
    };
    await supabase.from("user_plans").insert(fresh);
    saveLocalMirror("trial", 0, 0, userEmail || "");
    return fresh;
  }

  saveLocalMirror(row.tier as PlanTier, row.videos_used, row.credits_used, row.email || userEmail || "");
  return row;
}

export async function pushUsageToCloud(tier: PlanTier, videosUsed: number, creditsUsed: number) {
  if (!supabase) return;
  const { data } = await supabase.auth.getUser();
  const uid = data.user?.id;
  if (!uid) return;
  await supabase
    .from("user_plans")
    .update({
      tier,
      videos_used: videosUsed,
      credits_used: creditsUsed,
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", uid);
}

function saveLocalMirror(tier: PlanTier, videosUsed: number, creditsUsed: number, email: string) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem("editnova_user_email", email);
    if (localStorage.getItem("editnova_owner") !== "true") {
      localStorage.setItem("editnova_tier", tier);
    }
    localStorage.setItem("editnova_videos_used", String(videosUsed));
    localStorage.setItem("editnova_credits_used", String(creditsUsed));
  } catch {}
}
  export async function requestEmailChange(newEmail: string) {
  if (!supabase) throw new Error("Supabase not configured.");
  const { error } = await supabase.auth.updateUser({ email: newEmail.trim() });
  if (error) throw error;
}

export async function signOutUser() {
  if (supabase) await supabase.auth.signOut();
  if (typeof window !== "undefined") {
    localStorage.removeItem("editnova_user_email");
    localStorage.removeItem("editnova_tier");
    localStorage.removeItem("editnova_videos_used");
    localStorage.removeItem("editnova_credits_used");
    window.location.href = "/login";
  }
}
export async function getAuthHeaders(): Promise<Record<string, string>> {
  if (!supabase) return { "Content-Type": "application/json" };
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token
    ? { "Content-Type": "application/json", Authorization: `Bearer ${token}` }
    : { "Content-Type": "application/json" };
}



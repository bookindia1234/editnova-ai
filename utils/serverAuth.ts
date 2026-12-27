import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";

export function getAdminSupabase() {
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("Server Supabase configuration missing.");
  }
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export async function verifyAndConsumeCredits(req: Request, cost: number) {
  const authHeader = req.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    return { ok: false as const, status: 401, error: "Please sign in to use AI editing." };
  }

  const admin = getAdminSupabase();
  const { data: userData, error: userErr } = await admin.auth.getUser(token);
  if (userErr || !userData?.user) {
    return { ok: false as const, status: 401, error: "Invalid or expired session. Please sign in again." };
  }

  const user = userData.user;
  const ownerEmail = (process.env.OWNER_VIP_EMAIL || "").trim().toLowerCase();
  const isOwner = Boolean(ownerEmail && user.email && user.email.toLowerCase() === ownerEmail);

  // Ensure user_plans row exists
  await admin.from("user_plans").upsert(
    { user_id: user.id, email: user.email || "", tier: isOwner ? "ultra" : "trial" },
    { onConflict: "user_id", ignoreDuplicates: true }
  );

  // Atomically check & deduct credits in PostgreSQL
  const { data: rpcData, error: rpcErr } = await admin.rpc("consume_ai_credits", {
    p_user_id: user.id,
    p_cost: cost,
    p_is_owner: isOwner,
  });

  if (rpcErr || !rpcData?.ok) {
    return {
      ok: false as const,
      status: 402,
      error: rpcData?.error || rpcErr?.message || "Insufficient AI credits.",
    };
  }

  return {
    ok: true as const,
    user,
    isOwner,
    tier: rpcData.tier as string,
    creditsUsed: Number(rpcData.credits_used || 0),
    maxCredits: Number(rpcData.max_credits || 5),
  };
}

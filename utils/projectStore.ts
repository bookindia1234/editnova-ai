import { pushUsageToCloud } from "./supabase";
import { ProjectState } from "@/app/types";
export type PlanTier = "trial" | "starter" | "pro" | "ultra";

export type PlanLimits = {
  tier: PlanTier;
  name: string;
  price: string;
  maxVideos: number;
  maxDurationSec: number;
  maxRes: "720p" | "1080p" | "4k";
  watermark: boolean;
  canClipper: boolean;
  canPhotoReel: boolean;
  maxCredits: number;
};

export const PLAN_CONFIG: Record<PlanTier, PlanLimits> = {
  trial: {
    tier: "trial",
    name: "Free Trial",
    price: "₹0",
    maxVideos: 9999,
    maxDurationSec: 14400,
    maxRes: "1080p",
    watermark: false,
    canClipper: true,
    canPhotoReel: true,
    maxCredits: 200,
  },
  starter: {
    tier: "starter",
    name: "Starter Monthly",
    price: "₹499/mo",
    maxVideos: 15,
    maxDurationSec: 600,
    maxRes: "720p",
    watermark: true,
    canClipper: false,
    canPhotoReel: false,
    maxCredits: 80,
  },
  pro: {
    tier: "pro",
    name: "Pro Creator",
    price: "₹1,499/mo",
    maxVideos: 50,
    maxDurationSec: 3600,
    maxRes: "1080p",
    watermark: false,
    canClipper: true,
    canPhotoReel: true,
    maxCredits: 400,
  },
  ultra: {
    tier: "ultra",
    name: "Ultra Studio",
    price: "₹2,999/mo",
    maxVideos: 999999,
    maxDurationSec: 14400,
    maxRes: "4k",
    watermark: false,
    canClipper: true,
    canPhotoReel: true,
    maxCredits: 1200,
  },
};

export type SavedProject = {
  id: string;
  name: string;
  updatedAt: number;
  project: ProjectState;
};

const DB_NAME = "editnova_v2";
const STORE_NAME = "projects";

function openDB(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE_NAME)) {
          req.result.createObjectStore(STORE_NAME, { keyPath: "id" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveProjectLocal(item: SavedProject): Promise<void> {
  const db = await openDB();
  if (!db) return;
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function listProjectsLocal(): Promise<SavedProject[]> {
  const db = await openDB();
  if (!db) return [];
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => {
      const items = (req.result || []) as SavedProject[];
      resolve(items.sort((a, b) => b.updatedAt - a.updatedAt));
    };
    req.onerror = () => resolve([]);
  });
}

export function getUserUsage() {
  if (typeof window === "undefined") {
    return { limits: PLAN_CONFIG.trial, videosUsed: 0, creditsUsed: 0, canExport: true };
  }
  try {
    const savedTier = (localStorage.getItem("editnova_tier") as PlanTier) || "trial";
    const tier: PlanTier = savedTier || "trial";
    const limits = PLAN_CONFIG[tier] || PLAN_CONFIG.trial;
    const videosUsed = Number(localStorage.getItem("editnova_videos_used") || "0");
    const creditsUsed = Number(localStorage.getItem("editnova_credits_used") || "0");
    return {
      limits,
      videosUsed,
      creditsUsed,
      canExport: videosUsed < limits.maxVideos,
    };
  } catch {
    return { limits: PLAN_CONFIG.trial, videosUsed: 0, creditsUsed: 0, canExport: true };
  }
}

export function recordVideoExport(): void {
  try {
    const { limits, creditsUsed } = getUserUsage();
    const curr = Number(localStorage.getItem("editnova_videos_used") || "0") + 1;
    localStorage.setItem("editnova_videos_used", String(curr));
    pushUsageToCloud(limits.tier, curr, creditsUsed);
  } catch {}
}

export function spendAiCredits(cost: number): boolean {
  const { limits, videosUsed, creditsUsed } = getUserUsage();
  if (creditsUsed + cost > limits.maxCredits) return false;
  try {
    const nextCredits = creditsUsed + cost;
    localStorage.setItem("editnova_credits_used", String(nextCredits));
    pushUsageToCloud(limits.tier, videosUsed, nextCredits);
  } catch {}
  return true;
}

export function activatePlan(tier: PlanTier): void {
  try {
    localStorage.setItem("editnova_tier", tier);
    localStorage.setItem("editnova_videos_used", "0");
    localStorage.setItem("editnova_credits_used", "0");
    pushUsageToCloud(tier, 0, 0);
  } catch {}
}

export function applyServerBilling(billing?: { tier?: PlanTier; creditsUsed?: number }) {
  if (!billing || typeof window === "undefined") return;
  try {
    if (billing.tier) localStorage.setItem("editnova_tier", billing.tier);
    if (typeof billing.creditsUsed === "number") {
      localStorage.setItem("editnova_credits_used", String(billing.creditsUsed));
    }
  } catch {}
}


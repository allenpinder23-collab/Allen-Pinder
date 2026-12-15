import type { NextRequest } from "next/server";
import { createHash, timingSafeEqual } from "crypto";

/**
 * Key for the PPG back office (the PPG project or Claude on Allen's Mac) to pick up new reports
 * and hand back letters and plans. Set PPG_PIPELINE_KEY (32+ random characters). Unset = pipeline off.
 */
export function checkPipelineKey(req: NextRequest): { ok: true } | { ok: false; status: number; error: string } {
  const key = process.env.PPG_PIPELINE_KEY;
  if (!key || key.length < 32) return { ok: false, status: 503, error: "Pipeline is turned off." };
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(key).digest();
  if (!given || !timingSafeEqual(a, b)) return { ok: false, status: 401, error: "Bad key." };
  return { ok: true };
}

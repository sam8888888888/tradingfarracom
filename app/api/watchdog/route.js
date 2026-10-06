/**
 * /api/watchdog — Monitoring & Notifikasi (22 Agu 2026, whitelabel)
 * =================================================================
 * GET  → config + status live (akun mana yang stale, log terakhir)
 * PUT  → simpan config dari dashboard (admin only)
 *
 * Semua path aman untuk user awam: tidak perlu sentuh server/cron.
 */
import { NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/auth";
import {
  getWatchdogConfig,
  getWatchdogConfigFresh,
  updateWatchdogConfig,
} from "@/lib/watchdogStore";
import { getWatchdogLog, getLastCheckAt } from "@/lib/watchdog";
import { getAllAccountsWithId } from "@/lib/accountStore";

const STALE_FIELDS = ["enabled", "chatIds", "staleMinutes", "checkIntervalSec", "alertOnStale", "alertOnRecover", "reAlertMinutes", "dailyPostMortem", "postMortemHour", "postMortemMinute"];

export const dynamic = "force-dynamic";

export async function GET(req) {
  const session = await verifyAdminSession(req);
  if (!session.ok) {
    return NextResponse.json({ ok: false, message: "Unauthorized" }, { status: 401 });
  }

  try {
    const cfg = getWatchdogConfigFresh();
    const accounts = getAllAccountsWithId();
    const now = Date.now();
    const staleMs = (cfg.staleMinutes || 5) * 60 * 1000;

    const accountStatus = accounts.map((a) => {
      const hasData = typeof a.lastUpdate === "number" && a.lastUpdate > 0;
      const isStale = hasData && (now - a.lastUpdate) > staleMs;
      return {
        accountId: String(a.accountId ?? ""),
        label: a.label || a.accountId || "",
        broker: a.broker || "",
        symbol: a.symbol || "",
        netStatus: isStale ? "stale" : (hasData ? a.netStatus : "no-data"),
        lastUpdate: a.lastUpdate ?? null,
        ageMinutes: hasData ? Math.floor((now - a.lastUpdate) / 60000) : null,
        bal: a.bal ?? null,
        flt: a.flt ?? null,
      };
    });

    return NextResponse.json({
      ok: true,
      config: cfg,
      status: {
        lastCheckAt: getLastCheckAt(),
        accounts: accountStatus,
        staleCount: accountStatus.filter((a) => a.netStatus === "stale").length,
      },
      log: getWatchdogLog(50),
    });
  } catch (e) {
    console.error("[watchdog] GET error:", e.message);
    return NextResponse.json({ ok: false, message: e.message }, { status: 500 });
  }
}

export async function PUT(req) {
  const session = await verifyAdminSession(req);
  if (!session.ok) {
    return NextResponse.json({ ok: false, message: "Unauthorized" }, { status: 401 });
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid JSON" }, { status: 400 });
  }

  // Ambil nilai lama sebagai default (partial update), lalu validasi tipe
  const current = getWatchdogConfig();
  const next = { ...current };

  for (const field of STALE_FIELDS) {
    if (!(field in body)) continue;
    const v = body[field];
    switch (field) {
      case "enabled":
      case "alertOnStale":
      case "alertOnRecover":
      case "dailyPostMortem":
        next[field] = v === true || v === "true" || v === 1 || v === "1";
        break;
      case "chatIds":
        // Terima string pisah koma ATAU array — ramah user awam
        if (Array.isArray(v)) {
          next[field] = v.map((s) => String(s).trim()).filter(Boolean);
        } else if (typeof v === "string") {
          next[field] = v.split(",").map((s) => s.trim()).filter(Boolean);
        }
        break;
      case "staleMinutes":
      case "checkIntervalSec":
      case "reAlertMinutes":
        next[field] = Math.max(1, parseInt(v, 10) || 5);
        break;
      case "postMortemHour":
        next[field] = Math.min(23, Math.max(0, parseInt(v, 10) || 5));
        break;
      case "postMortemMinute":
        next[field] = Math.min(59, Math.max(0, parseInt(v, 10) || 0));
        break;
      default:
        next[field] = v;
    }
  }

  try {
    const saved = updateWatchdogConfig(next);
    return NextResponse.json({ ok: true, config: saved });
  } catch (e) {
    console.error("[watchdog] PUT error:", e.message);
    return NextResponse.json({ ok: false, message: e.message }, { status: 400 });
  }
}

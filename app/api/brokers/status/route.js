/**
 * GET /api/brokers/status
 * Path: src/app/api/brokers/status/route.ts
 *
 * Gabungkan data dari:
 * 1. brokers.json — registry broker (label, region, vps, server location)
 * 2. snapshots yang dikirim EA via /api/ingest (balance, posisi, dll)
 *
 * Disesuaikan dengan struktur yang sudah ada di Command Center.
 */

import { NextResponse } from "next/server";
import { getBrokers } from "@/lib/brokerStore";     // sudah ada
import { getSnapshots } from "@/lib/snapshotStore"; // sudah ada
import { getPendingCommands } from "@/lib/commandStore"; // BARU — lihat commandStore.ts
// FIX (11 Agu 2026, audit lanjutan Aaron — temuan H1+): route ini
// SEBELUMNYA TANPA AUTH — data status broker (balance, equity, PnL)
// bisa dibaca ANONIM tanpa login. Sekarang wajib session STAFF
// (admin + sekretaris). UI pemakai: KontrolClient (halaman admin).
import { verifyStaffSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req) {
  // FIX (11 Agu 2026, H1+): blokir anonim & guest — data operasional.
  const session = await verifyStaffSession(req);
  if (!session.ok) {
    return NextResponse.json({ ok: false, message: "Unauthorized" }, { status: 401 });
  }
  try {
    const brokers   = getBrokers();       // dari brokers.json
    const snapshots = getSnapshots();     // snapshot terakhir per broker
    const commands  = getPendingCommands(); // perintah pending per broker

    const result = brokers.map((b) => {
      const snap    = snapshots[b.id] ?? {};
      const pending = commands[b.id]  ?? null;

      // Parse posisi dari snapshot
      const positions = (snap.positions ?? []).map((p) => ({
        ticket:       p.ticket      ?? 0,
        type:         p.type        ?? "BUY",
        lots:         p.lots        ?? 0,
        openPrice:    p.openPrice   ?? 0,
        currentPrice: p.price       ?? 0,
        profit:       p.profit      ?? 0,
        level:        p.comment?.match(/L[0-9]+B?/)?.[0] ?? "L1",
      }));

      // Tentukan status
      let status = "offline";
      if (snap.lastSeen) {
        const age = Date.now() - new Date(snap.lastSeen).getTime();
        if (age < 30_000)        status = snap.engineOn ? "active" : "paused";
        else if (age < 120_000)  status = "standby";
        else                     status = "offline";
      }
      if (snap.lockedReason)     status = "locked";
      if (!snap.engineOn && status !== "offline") status = "paused";

      return {
        id:             b.id,
        label:          b.label,
        region:         b.region,
        // FIX (5 Agu 2026, keputusan Boss): regionLabel (label dari regionStore)
        // ditampilkan di UI — "london" → "LONDON Equinix LD4".
        regionLabel:    b.regionLabel ?? b.region,
        vps:            b.vps,
        serverLocation: b.serverLocation ?? "",
        status,
        mode:           snap.mode       ?? "GANAS",
        balance:        snap.balance    ?? 0,
        equity:         snap.equity     ?? 0,
        floatPnL:       (snap.equity ?? 0) - (snap.balance ?? 0),
        marginLevel:    snap.marginLevel ?? 0,
        todayPnL:       snap.todayPnL   ?? 0,
        positions,
        pendingCommand: pending?.action ?? null,
        lastSeen:       snap.lastSeen   ?? null,
        engineOn:       snap.engineOn   ?? false,
        tpOverride:     snap.tpOverride ?? 0,
        hcOverride:     snap.hcOverride ?? 0,
      };
    });

    return NextResponse.json({ ok: true, brokers: result });
  } catch (err) {
    console.error("[brokers/status]", err);
    return NextResponse.json({ ok: false, brokers: [] }, { status: 500 });
  }
}

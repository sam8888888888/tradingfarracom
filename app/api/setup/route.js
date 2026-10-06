/**
 * POST /api/setup — aksi wizard first-run (PUBLIC, hanya jalan saat
 * instance BELUM setup; kalau sudah setup → ditolak).
 *
 * action "admin": create user admin pertama (hanya kalau belum ada admin)
 * action "name" : simpan nama pemilik (companyName + directorName + headerTitle)
 */
import { NextResponse } from "next/server";
import { getSetupStatus } from "@/lib/setupCheck";
import { createUser } from "@/lib/userStore";
import { updateSettings } from "@/lib/settingsStore";

export const dynamic = "force-dynamic";

export async function POST(req) {
  let body;
  try { body = await req.json(); }
  catch { return NextResponse.json({ ok: false, message: "Invalid request" }, { status: 400 }); }

  const status = getSetupStatus();
  const { action } = body;

  if (action === "admin") {
    // Kalau sudah ada admin, tolak — mencegah pembajakan via wizard
    if (status.hasAdmin) {
      return NextResponse.json({ ok: false, message: "Admin sudah ada — wizard tidak bisa dipakai lagi" }, { status: 400 });
    }
    const username = String(body.username || "").trim();
    const password = String(body.password || "");
    const fullName = String(body.fullName || "").trim();
    if (!username || !password || password.length < 6) {
      return NextResponse.json({ ok: false, message: "Username wajib & password minimal 6 karakter" }, { status: 400 });
    }
    try {
      const user = await createUser({
        username,
        email: `${username}@local`,
        fullName: fullName || username,
        role: "admin",
        password,
      });
      return NextResponse.json({ ok: true, user: { username: user.username }, message: "Akun admin dibuat" });
    } catch (e) {
      return NextResponse.json({ ok: false, message: e.message }, { status: 400 });
    }
  }

  if (action === "name") {
    const name = String(body.name || "").trim();
    if (!name) {
      return NextResponse.json({ ok: false, message: "Nama wajib diisi (nama pribadi atau perusahaan)" }, { status: 400 });
    }
    updateSettings({
      companyName: name,
      directorName: name,
      headerTitle: name.toUpperCase(),
    });
    return NextResponse.json({ ok: true, message: "Nama tersimpan" });
  }

  return NextResponse.json({ ok: false, message: `Action tidak dikenal: ${action}` }, { status: 400 });
}

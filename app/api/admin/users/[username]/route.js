import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySessionToken, SESSION_COOKIE_NAME } from '@/lib/auth';
import { updateUser, deleteUser } from '@/lib/userStore';

async function requireSuperUser() {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session || session.role !== 'admin') return null;
  return session;
}

export const dynamic = "force-dynamic";

export async function PATCH(request, { params }) {
  const session = await requireSuperUser();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  try {
    // FIX (audit Aaron 5 Des 2026, #9): whitelist field — body PATCH tidak
    // boleh menyentuh duaFactorSecret/twoFactorEnabled (bisa melepas 2FA
    // Super User lewat sesi admin yang dicuri) maupun field internal lain.
    const raw = await request.json();
    const ALLOWED = ['email', 'fullName', 'role', 'password', 'suspended'];
    const updates = {};
    for (const k of ALLOWED) if (raw[k] !== undefined) updates[k] = raw[k];
    const user = await updateUser((await params).username, updates);
    return NextResponse.json({ success: true, user });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
}

export async function DELETE(request, { params }) {
  const session = await requireSuperUser();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  try {
    deleteUser((await params).username);
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
}
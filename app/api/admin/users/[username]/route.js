import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySessionToken, SESSION_COOKIE_NAME } from '@/lib/auth';
import { updateUser, deleteUser } from '@/lib/userStore';

async function requireSuperUser() {
  const token = cookies().get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session || session.role !== 'admin') return null;
  return session;
}

export const dynamic = "force-dynamic";

export async function PATCH(request, { params }) {
  const session = await requireSuperUser();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  try {
    const updates = await request.json();
    const user = await updateUser(params.username, updates);
    return NextResponse.json({ success: true, user });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
}

export async function DELETE(request, { params }) {
  const session = await requireSuperUser();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  try {
    deleteUser(params.username);
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
}

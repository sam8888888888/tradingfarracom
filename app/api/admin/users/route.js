import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySessionToken, SESSION_COOKIE_NAME } from '@/lib/auth';
import { getAllUsersPublicView, createUser } from '@/lib/userStore';

async function requireSuperUser() {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session || session.role !== 'admin') return null;
  return session;
}

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await requireSuperUser();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  return NextResponse.json({ users: getAllUsersPublicView() });
}

export async function POST(request) {
  const session = await requireSuperUser();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  try {
    const { username, email, fullName, role, password } = await request.json();
    if (!username || !password || !role) {
      return NextResponse.json({ error: 'username, password, dan role wajib diisi' }, { status: 400 });
    }
    if (password.length < 8) {
      return NextResponse.json({ error: 'password minimal 8 karakter' }, { status: 400 });
    }
    const user = await createUser({ username, email, fullName, role, password });
    return NextResponse.json({ success: true, user }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
}

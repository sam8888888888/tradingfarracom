import { cookies } from 'next/headers';
import { verifySessionToken, SESSION_COOKIE_NAME } from '@/lib/auth';
import { getAllUsers, createUser, updateUser, deleteUser } from '@/lib/userStore';

async function requireAdmin() {
  const token   = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session || session.role !== 'admin') return null;
  return session;
}

// GET — list semua users (tanpa passwordHash)
export const dynamic = "force-dynamic";

export async function GET() {
  const session = await requireAdmin();
  if (!session) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const users = getAllUsers().map(({ passwordHash, salt, ...u }) => u);
  return Response.json({ users });
}

// POST — buat user baru
export async function POST(req) {
  const session = await requireAdmin();
  if (!session) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const { username, password, email, fullName, role } = await req.json();
  if (!username || !password) return Response.json({ error: 'Username and password are required' }, { status: 400 });

  try {
    // FIX (11 Agu 2026, audit lanjutan — bug M6/route): userStore.createUser
    // menerima SATU object {username, password, email, fullName, role},
    // SEBELUMNYA dipanggil createUser(username, password, {...}) 3 argumen
    // → destructuring gagal → error "Username dan password wajib diisi"
    // SELALU muncul walau input benar → tambah user via UI tidak pernah jalan.
    const user = await createUser({ username, password, email, fullName, role: role || 'admin' });
    return Response.json({ status: 'ok', user });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 400 });
  }
}

// PATCH — update user (password atau role)
export async function PATCH(req) {
  const session = await requireAdmin();
  if (!session) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const { username, password, role, email, fullName, suspended } = await req.json();
  if (!username) return Response.json({ error: 'username is required' }, { status: 400 });

  try {
    const updates = {};
    if (password)  updates.password = password;
    if (role)      updates.role     = role;
    if (email !== undefined)    updates.email    = email;
    if (fullName !== undefined) updates.fullName = fullName;
    if (suspended !== undefined) updates.suspended = suspended;

    const user = await updateUser(username, updates);
    return Response.json({ status: 'ok', user });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 400 });
  }
}

// DELETE — hapus user
export async function DELETE(req) {
  const session = await requireAdmin();
  if (!session) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const username = searchParams.get('username');
  if (!username) return Response.json({ error: 'username is required' }, { status: 400 });

  // Tidak bisa hapus diri sendiri
  if (username === session.username) return Response.json({ error: 'Cannot delete your own account' }, { status: 400 });

  try {
    deleteUser(username);
    return Response.json({ status: 'ok' });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 400 });
  }
}

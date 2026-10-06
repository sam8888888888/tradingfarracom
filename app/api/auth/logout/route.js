import { cookies } from 'next/headers';
import { SESSION_COOKIE_NAME } from '@/lib/auth';

export const dynamic = "force-dynamic";

export async function POST() {
  cookies().delete(SESSION_COOKIE_NAME);
  return Response.json({ status: 'ok' });
}

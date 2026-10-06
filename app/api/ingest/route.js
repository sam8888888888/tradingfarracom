import { verifyIngestRequest, validateAccountPayload } from '@/lib/ingestSecurity';
import { upsertAccount } from '@/lib/accountStore';
import { getClientIp } from '@/lib/clientIp';
// FIX (4 Agu 2026, Fitur 3): Threshold Alert Engine — di-import di sini
// supaya modul ter-load saat server start (interval scan otomatis jalan).
import '@/lib/riskAlertEngine';

export const dynamic = "force-dynamic";

export async function POST(req) {
  // PENTING: ambil RAW BODY STRING dulu (bukan req.json() langsung) —
  // signature HMAC dihitung dari string PERSIS SAMA seperti yang
  // dikirim EA, bukan hasil re-serialize object JS.
  const rawBody         = await req.text();
  const timestampHeader = req.headers.get('x-timestamp');
  const signatureHeader = req.headers.get('x-signature');
  // Update 27 Jul 2026: tambah X-API-Key header untuk mode autentikasi baru
  // (Aaron/white-label buyers yang pakai API key dari UI Settings)
  const apiKeyHeader    = req.headers.get('x-api-key')
    || req.headers.get('authorization')?.replace('Bearer ', '');

  const verified = verifyIngestRequest(rawBody, timestampHeader, signatureHeader, apiKeyHeader);
  if (!verified.ok) {
    console.warn(
      `[SECURITY] Ingest ditolak (${verified.error}) dari IP ${getClientIp(req)}`
    );
    return Response.json({ error: 'Unauthorized' }, { status: verified.status });
  }

  const validated = validateAccountPayload(verified.data);
  if (!validated.ok) {
    return Response.json({ error: validated.error }, { status: 400 });
  }

  upsertAccount(validated.data);

  return Response.json({ status: 'ok' });
}

import { cookies } from 'next/headers';
import { verifySessionToken, SESSION_COOKIE_NAME } from '@/lib/auth';
import { getAllAccountsPublicView, subscribeToUpdates, subscribeToRemovals } from '@/lib/accountStore';
import { maskAccountForRole, maskAccountListForRole } from '@/lib/maskForRole';

export const dynamic = 'force-dynamic'; // WAJIB — cegah Next.js cache response SSE

const HEARTBEAT_INTERVAL_MS = 15_000; // kirim heartbeat tiap 15 detik

export async function GET(req) {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session) {
    return new Response('Unauthorized', { status: 401 });
  }
  const role = session.role;

  const encoder = new TextEncoder();
  let unsubscribeUpdate;
  let unsubscribeRemove;
  let heartbeatTimer;
  let closed = false;

  const stream = new ReadableStream({
    start(controller) {
      function safeEnqueue(text) {
        // FIX (stabilitas SSE): controller bisa error kalau client sudah
        // disconnect tapi cleanup belum sempat jalan — bungkus try/catch
        // supaya server TIDAK crash gara-gara 1 client putus koneksi.
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(text));
        } catch (e) {
          cleanup();
        }
      }

      function sendEvent(type, payload) {
        // FIX (14 Jul 2026, atas permintaan Boss -- audit crash berkala):
        // JSON.stringify SEBELUMNYA di LUAR try/catch -- kalau gagal
        // serialize (misal data akun punya nilai tak terduga: BigInt,
        // circular reference, dst), exception LOLOS TIDAK TERTANGKAP,
        // menjalar sinkron balik ke proses upsertAccount() pemanggilnya
        // (dipicu dari /api/ingest), dan bisa MEMATIKAN SELURUH PROSES
        // Node.js. Sekarang seluruh serialisasi dibungkus try/catch penuh.
        if (closed) return;
        let text;
        try {
          text = `data: ${JSON.stringify({ type, ...payload })}\n\n`;
        } catch (e) {
          console.error('[api/stream] Failed to serialize event, skipped:', e.message);
          return;
        }
        safeEnqueue(text);
      }

      // 1. Kirim snapshot penuh begitu client connect
      const allAccounts = getAllAccountsPublicView();
      const masked = maskAccountListForRole(allAccounts, role);
      sendEvent('full_refresh', { accounts: masked });

      // 2. Subscribe ke update selanjutnya
      unsubscribeUpdate = subscribeToUpdates((account) => {
        const maskedAccount = maskAccountForRole(account, role);
        sendEvent('update', { account: maskedAccount });
      });

      // FIX (10 Jul 2026, atas permintaan Boss): subscribe ke penghapusan
      // broker dari Admin Area — begitu dihapus, langsung hilang dari
      // tabel semua browser yang connect (real-time), bukan cuma
      // berhenti nerima data baru ("biar ngotori layar" — kata Boss).
      // Payload cuma "slot" (identifier aman), BUKAN nomor akun asli.
      unsubscribeRemove = subscribeToRemovals((slot) => {
        sendEvent('remove', { slot });
      });

      // 3. Heartbeat berkala — WAJIB untuk stabilitas jangka panjang.
      // Tanpa ini, banyak reverse proxy/load balancer (termasuk
      // beberapa konfigurasi Nginx default) akan menutup koneksi idle
      // setelah beberapa puluh detik tanpa data — heartbeat mencegah
      // koneksi dianggap "mati" walau tidak ada update akun baru.
      heartbeatTimer = setInterval(() => {
        safeEnqueue(`: heartbeat\n\n`); // baris comment SSE, browser abaikan tapi koneksi tetap "hidup"
      }, HEARTBEAT_INTERVAL_MS);
    },

    cancel() {
      // Dipanggil otomatis saat client disconnect (tutup tab, refresh, dst)
      cleanup();
    },
  });

  function cleanup() {
    if (closed) return;
    closed = true;
    if (unsubscribeUpdate) unsubscribeUpdate();
    if (unsubscribeRemove) unsubscribeRemove();
    if (heartbeatTimer) clearInterval(heartbeatTimer);
  }

  // Jaga-jaga tambahan: kalau request di-abort dari sisi client
  req.signal?.addEventListener('abort', cleanup);

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no', // penting untuk Nginx — cegah buffering yang bikin SSE tidak real-time
    },
  });
}

import { headers } from 'next/headers';
import AnalyticsClient from './AnalyticsClient';

/**
 * ANALYTICS — halaman fitur baru hasil audit 23 Agu 2026:
 * Risk metrics institusional, stress test, slippage trend,
 * broker health score, trade journal, laporan terjadwal.
 */
export default function AnalyticsPage() {
  const role = headers().get('x-user-role') || 'guest';
  return <AnalyticsClient role={role} />;
}

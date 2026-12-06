import { headers } from 'next/headers';
import AnalyticsClient from './AnalyticsClient';

/**
 * ANALYTICS — halaman fitur baru hasil audit 23 Agu 2026:
 * Risk metrics institusional, stress test, slippage trend,
 * broker health score, trade journal, laporan terjadwal.
 */
export default async function AnalyticsPage() {
  const role = (await headers()).get('x-user-role') || 'guest';
  return <AnalyticsClient role={role} />;
}

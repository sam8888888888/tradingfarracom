import { headers } from "next/headers";
import AuditTradingClient from "./AuditTradingClient";

export const metadata = {
  title: "Audit Trading",
  description:
    "Riwayat per-transaksi EA: alasan close (SL/TP/EA/HC), slippage per order, dan profit per transaksi. Untuk forensik dan evaluasi eksekusi.",
  robots: { index: false, follow: false },
};

/**
 * AUDIT TRADING — halaman riwayat per-transaksi EA (11 Agu 2026, Boss).
 * Staff (admin + sekretaris) saja. Bedakan dengan "Audit Trail" di Risk
 * Center: Risk = log aksi ADMIN; Audit Trading = riwayat TRANSAKSI EA.
 */
export default async function AuditTradingPage() {
  const role = (await headers()).get("x-user-role") || "guest";
  return <AuditTradingClient role={role} />;
}

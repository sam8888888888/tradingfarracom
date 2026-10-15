"use client";

import { useEffect, useState, useCallback } from "react";
import Sidebar from "@/components/Sidebar";
import GlobalFooter from "@/components/GlobalFooter";
// FIX (24 Agu 2026, permintaan Boss): tab Crypto Wallet Tracker.
import CryptoWalletsTab from "./CryptoWalletsTab";
// FIX (2 Sep 2026, KOREKSI Boss — Wealth jadi TAB Vault, bukan menu
// terpisah): WealthClient dipakai embedded (tanpa header ganda).
import WealthClient from "../wealth/WealthClient";
// FIX (2 Sep 2026, KOREKSI Boss — Presentasi jadi TAB Vault, bukan item
// dropdown INVESTOR): PresentationClient dipakai embedded (mode slide).
import PresentationClient from "../presentasi/PresentationClient";

/**
 * PEMBUKUAN WITHDRAW / PROFIT VAULT — v2 (5 Agu 2026, permintaan Boss)
 * ================================================================
 * Tiga tab:
 *  1. 📒 PEMBUKUAN — area BELUM ditarik (atas) & SUDAH ditarik (bawah),
 *     form tambah entri (pilih metode → field dinamis), total WD hari ini.
 *  2. 🧰 METODE — master metode penarikan (default + custom sendiri).
 *  3. 📄 LAPORAN — laporan penarikan (broker, no account, jumlah,
 *     mata uang, via, alamat) + export CSV.
 */

function fmtUsd(v) {
  if (v === null || v === undefined) return "—";
  return `$${Number(v).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
}
function fmtIdr(v) {
  if (v === null || v === undefined) return "—";
  return `Rp${Number(v).toLocaleString("id-ID", { maximumFractionDigits: 0 })}`;
}
function fmtDate(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("id-ID", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });
  } catch { return "—"; }
}
function fmtAmount(e) {
  if (e.currency === "IDR" && e.amountIdr) return fmtIdr(e.amountIdr);
  return fmtUsd(e.profitUsd);
}

const METHOD_TYPE_LABEL = {
  crypto: "🪙 Kripto",
  qris: "📱 QRIS",
  bank: "🏦 Bank Lokal",
  ewallet: "💳 E-Wallet",
  card: "💳 Credit Card",
};

// OPTIMASI 1A (5 Agu 2026, permintaan Boss — sinkronisasi menu):
// 15 tab dikelompokkan jadi 3 grup supaya mudah dipahami.
// Grup TAB tidak bisa pindah — pindah hanya label/urutan tampil.
const VAULT_GROUPS = [
  { id: "transaksi", label: "📒 Transactions", tabs: ["book", "kas", "methods", "report"] },
  { id: "analisis", label: "📊 Analysis", tabs: ["nav", "harvest", "friction", "swap", "hwm"] },
  { id: "manajemen", label: "🏢 Manajemen", tabs: ["finance", "portfolio", "fee", "reconcile"] },
  // FIX (24 Agu 2026, permintaan Boss — pantau 58+ wallet penarikan
  // crypto dari Vault tanpa buka blockchain tracker): grup baru Crypto.
  // FIX (2 Sep 2026, KOREKSI Boss — Wealth & Presentasi jadi TAB Vault):
  // tab Wealth + Presentasi ditaruh di grup yang sama, DI SEBELAH Crypto
  // Wallets. SEMUA tab di sini = anak Vault (tidak ada dropdown).
  { id: "crypto", label: "🪙 Crypto", tabs: ["crypto", "wealth", "presentasi"] },
];
const TAB_DEFS = [
  { id: "book", label: "📒 Ledger" },
  // FIX (24 Agu 2026, permintaan Boss): tab baru Crypto Wallet Tracker.
  { id: "crypto", label: "🪙 Crypto Wallets" },
  // FIX (2 Sep 2026, KOREKSI Boss): Wealth = tab Vault (anak Vault,
  // bukan halaman/menu terpisah). Dulu di /wealth — sekarang di sini.
  { id: "wealth", label: "💎 Wealth" },
  // FIX (2 Sep 2026, KOREKSI Boss): Presentasi = tab Vault (bukan item
  // dropdown INVESTOR). Dulu di /presentasi — sekarang mode slide di sini.
  { id: "presentasi", label: "🎤 Presentasi" },
  { id: "kas", label: "🏦 Cash" },
  { id: "nav", label: "🧮 NAV" },
  { id: "harvest", label: "🪓 Harvest" },
  { id: "finance", label: "📊 Financial Report" },
  { id: "portfolio", label: "📁 Portofolio" },
  { id: "fee", label: "💸 Fee" },
  { id: "reconcile", label: "🔍 Rekonsiliasi" },
  { id: "friction", label: "📉 Efisiensi" },
  { id: "swap", label: "🔄 Swap" },
  { id: "hwm", label: "📈 HWM" },
  { id: "methods", label: "🧰 Metode" },
  { id: "report", label: "📄 Reports" },
];
function groupOf(tab) {
  return (VAULT_GROUPS.find((g) => g.tabs.includes(tab)) || VAULT_GROUPS[0]).id;
}

export default function VaultClient({ role, initialTab }) {
  const isAdmin = role === "admin";
  const validInitial = TAB_DEFS.some((t) => t.id === initialTab) ? initialTab : "book";
  // FIX (2 Sep 2026, KOREKSI Boss): /wealth redirect ke /vault?tab=wealth
  // → VaultClient terima initialTab untuk langsung buka tab Wealth.
  const [tab, setTab] = useState(validInitial); // book | methods | report | ... | wealth
  const [vg, setVg] = useState(groupOf(validInitial)); // grup aktif (OPTIMASI 1A)
  const selectTab = (id) => { setTab(id); setVg(groupOf(id)); };
  const [pending, setPending] = useState([]);
  const [withdrawn, setWithdrawn] = useState([]);
  const [methods, setMethods] = useState([]);
  const [stats, setStats] = useState({});
  const [today, setToday] = useState({ count: 0, usd: 0 });
  const [byMethod, setByMethod] = useState([]);
  const [report, setReport] = useState([]);
  const [ledger, setLedger] = useState([]);
  const [cashStats, setCashStats] = useState({ depositCount: 0, depositUsd: 0, withdrawCount: 0, withdrawUsd: 0, netUsd: 0 });
  const [nav, setNav] = useState({ totalUnit: 0, totalEquityUsd: 0, withdrawUsd: 0, navPortfolio: 0, navPerUnit: null, returnPct: null });
  const [harvest, setHarvest] = useState({ totalEquity: 0, totalMargin: 0, targetMarginPct: 300, harvestableUsd: 0, recommendedUsd: 0, topRooms: [] });
  const [harvestTarget, setHarvestTarget] = useState("300");
  // FITUR 4: multi-currency toggle
  const [viewCurrency, setViewCurrency] = useState("USD");
  const [fx, setFx] = useState({ USD: 1, IDR: 0, MYR: 0, updatedAt: null, source: null });
  // FITUR 5: laporan keuangan
  const [balanceSheet, setBalanceSheet] = useState(null);
  const [pnl, setPnl] = useState({ month: null, days: [], totalPnL: 0, avgWinRate: null });
  const [financeMonth, setFinanceMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [financeLoading, setFinanceLoading] = useState(false);
  // FITUR A: portfolio grouping
  const [pfFolders, setPfFolders] = useState([]);
  const [pfAccountFolder, setPfAccountFolder] = useState({});
  const [pfSummary, setPfSummary] = useState({ folders: [], unassigned: { accountCount: 0, equity: 0, todayPnl: 0, navPortfolio: 0 } });
  const [pfAccounts, setPfAccounts] = useState([]);
  const [pfName, setPfName] = useState("");
  const [pfDesc, setPfDesc] = useState("");
  const [pfAssignAcc, setPfAssignAcc] = useState("");
  const [pfAssignFolder, setPfAssignFolder] = useState("");
  // ITEM 4: investor pada deposit
  const [dInvestor, setDInvestor] = useState("");
  // FITUR C: fee accrual
  const [feeAccrual, setFeeAccrual] = useState(null);
  const [feeMgmt, setFeeMgmt] = useState("2");
  const [feePerf, setFeePerf] = useState("20");
  // FITUR B: rekonsiliasi
  const [reconEntries, setReconEntries] = useState([]);
  // FITUR D: friction / true net profit
  const [friction, setFriction] = useState(null);
  // A4: broker expense historis bulanan
  const [beMonthly, setBeMonthly] = useState({ month: null, daysRecorded: 0, brokers: [], totalFriction: 0 });
  const [beMonth, setBeMonth] = useState(() => new Date().toISOString().slice(0, 7));
  // ITEM 1: swap tracker
  const [swapHist, setSwapHist] = useState({ entries: [], totalSwapUsd: 0, avgPerDayUsd: 0, daysCount: 0, projected30dUsd: 0 });
  // ITEM 5: hwm mingguan
  const [hwmData, setHwmData] = useState({ weeks: [], current: { totalHwm: 0, totalEquity: 0, ddFromHwm: null, accountsWithHwm: 0, totalAccounts: 0 } });
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState(null);

  // ── Form deposit (top-up modal) ──
  const [dSlot, setDSlot] = useState("");
  const [dLabel, setDLabel] = useState("");
  const [dBroker, setDBroker] = useState("");
  const [dAccNo, setDAccNo] = useState("");
  const [dAmount, setDAmount] = useState("");
  const [dCurrency, setDCurrency] = useState("USD");
  const [dMethod, setDMethod] = useState("");
  const [dAddress, setDAddress] = useState("");
  const [dNote, setDNote] = useState("");

  // ── Form tambah ──
  const [fSlot, setFSlot] = useState("");
  const [fLabel, setFLabel] = useState("");
  const [fBroker, setFBroker] = useState("");
  const [fAccNo, setFAccNo] = useState("");
  const [fProfit, setFProfit] = useState("");
  const [fCurrency, setFCurrency] = useState("USD");
  const [fMethod, setFMethod] = useState("");
  const [fAddress, setFAddress] = useState("");
  const [fNote, setFNote] = useState("");

  // ── Form metode custom ──
  const [mName, setMName] = useState("");
  const [mType, setMType] = useState("crypto");
  const [mAddrLabel, setMAddrLabel] = useState("");
  const [mAddrPh, setMAddrPh] = useState("");
  // FIX (5 Agu 2026, keputusan Boss): metode bisa DIEDIT — id metode yang
  // sedang diedit. null = mode tambah.
  const [editingMethodId, setEditingMethodId] = useState(null);
  // FIX (5 Agu 2026): settings branding untuk header CSV laporan.
  const [settings, setSettings] = useState(null);

  // ── Filter laporan ──
  const [rFrom, setRFrom] = useState("");
  const [rTo, setRTo] = useState("");
  const [rStatus, setRStatus] = useState("all");

    useEffect(() => { fetch("/api/settings").then((r) => r.json()).then((d) => setSettings(d)).catch(() => {}); }, []);

const fetchData = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (rStatus !== "all") params.set("status", rStatus);
      if (rFrom) params.set("from", rFrom);
      if (rTo) params.set("to", rTo);
      if (harvestTarget) params.set("targetMargin", harvestTarget);
      const res = await fetch(`/api/vault?${params.toString()}`);
      const data = await res.json();
      if (data.ok) {
        setPending(data.pending || []);
        setWithdrawn(data.withdrawn || []);
        setMethods(data.methods || []);
        setStats(data.stats || {});
        setToday(data.today || { count: 0, usd: 0 });
        setByMethod(data.byMethod || []);
        setReport(data.report || []);
        setLedger(data.ledger || []);
        setCashStats(data.cashStats || { depositCount: 0, depositUsd: 0, withdrawCount: 0, withdrawUsd: 0, netUsd: 0 });
        setNav(data.nav || { totalUnit: 0, totalEquityUsd: 0, withdrawUsd: 0, navPortfolio: 0, navPerUnit: null, returnPct: null });
        setHarvest(data.harvest || { totalEquity: 0, totalMargin: 0, targetMarginPct: 300, harvestableUsd: 0, recommendedUsd: 0, topRooms: [] });
        setFx(data.fx || { USD: 1, IDR: 0, MYR: 0, updatedAt: null, source: null });
      }
    } catch { /* diam */ } finally {
      setLoading(false);
    }
  }, [rStatus, rFrom, rTo]);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Re-fetch saat target margin harvest diubah
  useEffect(() => {
    if (tab === "harvest") fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [harvestTarget]);

  // FITUR 5: fetch laporan keuangan saat tab finance dibuka / bulan berubah
  const fetchFinance = useCallback(async () => {
    if (tab !== "finance") return;
    setFinanceLoading(true);
    try {
      const res = await fetch(`/api/finance?month=${financeMonth}`);
      const data = await res.json();
      if (data.ok) {
        setBalanceSheet(data.balanceSheet);
        setPnl(data.pnl);
      }
    } catch { /* diam */ } finally {
      setFinanceLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [financeMonth, tab]);

  useEffect(() => { fetchFinance(); }, [fetchFinance]);

  // FITUR A: fetch portfolio saat tab portfolio dibuka
  const fetchPortfolios = useCallback(async () => {
    if (tab !== "portfolio") return;
    try {
      const res = await fetch("/api/portfolios");
      const data = await res.json();
      if (data.ok) {
        setPfFolders(data.portfolios?.folders || []);
        setPfAccountFolder(data.portfolios?.accountFolder || {});
        setPfSummary(data.summary || { folders: [], unassigned: { accountCount: 0 } });
        setPfAccounts(data.accountOptions || []);
      }
    } catch { /* diam */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  useEffect(() => { fetchPortfolios(); }, [fetchPortfolios]);

  // FITUR C: fetch fee saat tab fee dibuka
  const fetchFees = useCallback(async () => {
    if (tab !== "fee") return;
    try {
      const res = await fetch("/api/fees");
      const data = await res.json();
      if (data.ok) {
        setFeeAccrual(data.accrual);
        setFeeMgmt(String(data.accrual?.config?.managementFeePct ?? 2));
        setFeePerf(String(data.accrual?.config?.performanceFeePct ?? 20));
      }
    } catch { /* diam */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  useEffect(() => { fetchFees(); }, [fetchFees]);

  // FITUR B: fetch rekonsiliasi saat tab reconcile dibuka
  const fetchRecon = useCallback(async () => {
    if (tab !== "reconcile") return;
    try {
      const res = await fetch("/api/reconcile");
      const data = await res.json();
      if (data.ok) setReconEntries(data.entries || []);
    } catch { /* diam */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  useEffect(() => { fetchRecon(); }, [fetchRecon]);

  // FITUR D: fetch friction saat tab friction dibuka
  const fetchFriction = useCallback(async () => {
    if (tab !== "friction") return;
    try {
      const res = await fetch("/api/friction");
      const data = await res.json();
      if (data.ok) setFriction(data.report);
    } catch { /* diam */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  useEffect(() => { fetchFriction(); }, [fetchFriction]);

  // A4: fetch broker expense historis saat tab friction / bulan berubah
  const fetchBeMonthly = useCallback(async () => {
    if (tab !== "friction") return;
    try {
      const res = await fetch(`/api/broker-expense?month=${beMonth}`);
      const data = await res.json();
      if (data.ok) setBeMonthly(data.monthly);
    } catch { /* diam */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, beMonth]);

  useEffect(() => { fetchBeMonthly(); }, [fetchBeMonthly]);

  // ITEM 1: fetch swap tracker saat tab swap dibuka
  const fetchSwap = useCallback(async () => {
    if (tab !== "swap") return;
    try {
      const res = await fetch("/api/swap-tracker");
      const data = await res.json();
      if (data.ok) setSwapHist(data.history);
    } catch { /* diam */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  useEffect(() => { fetchSwap(); }, [fetchSwap]);

  // ITEM 5: fetch hwm saat tab hwm dibuka
  const fetchHwm = useCallback(async () => {
    if (tab !== "hwm") return;
    try {
      const res = await fetch("/api/hwm");
      const data = await res.json();
      if (data.ok) setHwmData(data.hwm);
    } catch { /* diam */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  useEffect(() => { fetchHwm(); }, [fetchHwm]);

  const showMsg = (text, ok) => { setMsg({ text, ok }); setTimeout(() => setMsg(null), 4000); };

  const doAction = async (payload, thenReset) => {
    try {
      const res = await fetch("/api/vault", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const data = await res.json();
      if (data.ok) { showMsg(data.message || "OK", true); fetchData(); if (thenReset) thenReset(); }
      else showMsg(data.message || "Failed", false);
    } catch { showMsg("Server connection failed", false); }
  };

  // FITUR A: action portfolio (route terpisah /api/portfolios)
  const pfAction = async (payload, thenReset) => {
    try {
      const res = await fetch("/api/portfolios", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const data = await res.json();
      if (data.ok) { showMsg(data.message || "OK", true); fetchPortfolios(); if (thenReset) thenReset(); }
      else showMsg(data.message || "Failed", false);
    } catch { showMsg("Server connection failed", false); }
  };

  const selectedMethod = methods.find((m) => m.id === fMethod);

  // FITUR 4: format uang sesuai toggle mata uang (USD default, bisa IDR/MYR)
  const fmtMoney = (usd) => {
    if (usd === null || usd === undefined) return "—";
    const v = Number(usd);
    if (viewCurrency === "IDR" && fx.IDR > 0) return `Rp${Math.round(v * fx.IDR).toLocaleString("id-ID")}`;
    if (viewCurrency === "MYR" && fx.MYR > 0) return `RM${Math.round(v * fx.MYR).toLocaleString("en-US")}`;
    return fmtUsd(v);
  };

  const resetForm = () => {
    setFSlot(""); setFLabel(""); setFBroker(""); setFAccNo(""); setFProfit("");
    setFCurrency("USD"); setFMethod(""); setFAddress(""); setFNote("");
  };

  const resetDepositForm = () => {
    setDSlot(""); setDLabel(""); setDBroker(""); setDAccNo(""); setDAmount("");
    setDCurrency("USD"); setDMethod(""); setDAddress(""); setDNote("");
  };

  const handleDeposit = () => {
    const amt = Number(dAmount);
    if (!dAmount || !Number.isFinite(amt) || amt <= 0) return showMsg("Amount deposit wajib angka > 0", false);
    doAction({
      action: "deposit",
      slot: dSlot ? Number(dSlot) : null,
      label: dLabel || (dSlot ? `Slot ${dSlot}` : "Capital top-up"),
      brokerName: dBroker || null,
      accountNo: dAccNo || null,
      amountUsd: amt,
      currency: dCurrency,
      amountIdr: dCurrency === "IDR" ? (Number(dAmount) || 0) : null,
      method: dMethod || null,
      address: dAddress || null,
      investor: dInvestor || null,   // ITEM 4: pemilik dana (unit per investor)
      note: dNote || null,
    }, resetDepositForm);
  };

  const handleAdd = () => {
    const profit = Number(fProfit);
    if (!fProfit || !Number.isFinite(profit) || profit <= 0) return showMsg("Amount WD wajib angka > 0", false);
    if (!fMethod) return showMsg("Pilih metode penarikan dulu", false);
    if (!fAddress.trim()) return showMsg("Enter destination address/ID dulu", false);
    doAction({
      action: "add",
      slot: fSlot ? Number(fSlot) : null,
      label: fLabel || (fSlot ? `Slot ${fSlot}` : "Manual"),
      brokerName: fBroker || null,
      accountNo: fAccNo || null,
      profitUsd: profit,
      method: fMethod,
      address: fAddress.trim(),
      currency: fCurrency,
      amountIdr: fCurrency === "IDR" ? (Number(fProfit) || 0) : null,
      note: fNote,
    }, resetForm);
  };

  const handleMethodAdd = () => {
    if (!mName.trim()) return showMsg("Method name is required", false);
    if (editingMethodId) {
      doAction({
        action: "method_edit", id: editingMethodId,
        name: mName.trim(), type: mType,
        addressLabel: mAddrLabel || null, addressPlaceholder: mAddrPh || null,
      }, () => { setMName(""); setMType("crypto"); setMAddrLabel(""); setMAddrPh(""); setEditingMethodId(null); });
    } else {
      doAction({
        action: "method_add",
        name: mName.trim(), type: mType,
        addressLabel: mAddrLabel || null, addressPlaceholder: mAddrPh || null,
      }, () => { setMName(""); setMType("crypto"); setMAddrLabel(""); setMAddrPh(""); });
    }
  };

  // ── Modal tandai ditarik ──
  const [markId, setMarkId] = useState(null);
  const [markMethod, setMarkMethod] = useState("");
  const [markAddress, setMarkAddress] = useState("");
  const [markCurrency, setMarkCurrency] = useState("USD");
  const [markAmountIdr, setMarkAmountIdr] = useState("");
  const [markNote, setMarkNote] = useState("");
  const markTarget = pending.find((e) => e.id === markId);

  const openMark = (e) => {
    setMarkId(e.id);
    setMarkMethod(e.method || "");
    setMarkAddress(e.address || "");
    setMarkCurrency(e.currency || "USD");
    setMarkAmountIdr(e.amountIdr ? String(e.amountIdr) : "");
    setMarkNote(e.note || "");
  };
  const confirmMark = () => {
    doAction({
      action: "mark", id: markId,
      method: markMethod, address: markAddress, currency: markCurrency,
      amountIdr: markCurrency === "IDR" ? (Number(markAmountIdr) || 0) : null,
      note: markNote,
    });
    setMarkId(null); setMarkMethod(""); setMarkAddress(""); setMarkCurrency("USD"); setMarkAmountIdr(""); setMarkNote("");
  };

  // ── Export CSV laporan ──
  const exportCsv = () => {
    // FIX (5 Agu 2026, keputusan Boss): header perusahaan white label sebelum data laporan.
    const comp = (settings && settings.settings) ? settings.settings : {};
    const pre = [String(comp.companyName || "Command Center").toUpperCase()];
    if (comp.companyAddress) pre.push(String(comp.companyAddress));
    if (comp.companyCity) pre.push(String(comp.companyCity) + (comp.companyCountry ? ", " + String(comp.companyCountry) : ""));
    if (comp.website) pre.push(String(comp.website));
    if (comp.email) pre.push(String(comp.email));
    if (comp.phone) pre.push(String(comp.phone));
    pre.push("");
    const header = ["Date", "Broker/Account", "No. Account", "Amount", "Currency", "Via (Method)", "Destination Address", "Status"];
    const rows = report.map((r) => [r.tanggal, r.broker, r.accountNo, r.jumlah, r.mataUang, r.via, r.alamat, r.status]);
    const csv = [pre, header, ...rows].map((row) => row.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `withdrawal_report_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const inputCls = "bg-[#080E1C] border border-[#1E3A5F] text-white placeholder-slate-600 rounded px-3 py-2 text-sm font-mono outline-none focus:border-emerald-400/40";
  const labelCls = "block text-[10px] text-white/50 uppercase tracking-wide mb-1";

  const renderPendingRow = (e) => (
    <div key={e.id} className="flex flex-wrap items-center gap-3 px-4 py-3 border-b border-[#0d1420] last:border-0">
      <span className="w-8 h-8 rounded-lg bg-red-500/15 text-red-400 flex items-center justify-center font-mono text-[10px] font-bold shrink-0">#{e.slot ?? "?"}</span>
      <div className="flex-1 min-w-[160px]">
        <div className="text-xs font-mono text-white/85">{e.label || `Slot ${e.slot}`}</div>
        <div className="text-[10px] text-white/50 font-mono">
          {e.brokerName ? `${e.brokerName}${e.accountNo ? ` · ${e.accountNo}` : ""} · ` : ""}{e.source === "auto" ? "⚡ Auto" : "✍️ Manual"} · {fmtDate(e.createdAt)}
        </div>
        <div className="text-[10px] font-mono mt-0.5">
          {e.method ? <span className="text-sky-400">{e.method}</span> : <span className="text-white/50">method not selected</span>}
          {e.address ? <span className="text-white/50"> → <span className="break-all">{e.address}</span></span> : ""}
        </div>
      </div>
      <div className="text-right">
        <div className="text-sm font-mono font-bold text-amber-400">+{fmtAmount(e)}</div>
        <div className="text-[10px] text-white/50 font-mono uppercase tracking-wide">{e.currency || "USD"}</div>
      </div>
      {isAdmin ? (
        <>
          <button onClick={() => openMark(e)} className="border border-emerald-500/60 text-emerald-300 hover:bg-emerald-600/20 px-3 py-1.5 rounded-md text-[11px] font-mono font-bold transition">✅ Already withdrawn</button>
          <button onClick={() => { if (window.confirm("Hapus entri ini?")) doAction({ action: "delete", id: e.id }); }} className="border border-slate-700 text-slate-500 hover:text-red-400 px-2 py-1.5 rounded-md text-[10px] font-mono transition" title="Hapus (pending saja)">✕</button>
        </>
      ) : <span className="text-[10px] text-slate-600 font-mono">🔒 read-only</span>}
    </div>
  );

  const renderWithdrawnRow = (e) => (
    <div key={e.id} className="flex flex-wrap items-center gap-3 px-4 py-3 border-b border-[#0d1420] last:border-0 opacity-80">
      <span className="w-8 h-8 rounded-lg bg-emerald-500/15 text-emerald-400 flex items-center justify-center font-mono text-[10px] font-bold shrink-0">✓</span>
      <div className="flex-1 min-w-[160px]">
        <div className="text-xs font-mono text-white/70 line-through decoration-emerald-500/50">{e.label || `Slot ${e.slot}`}</div>
        <div className="text-[10px] text-white/35 font-mono">
          withdrawn {fmtDate(e.withdrawnAt)} · by {e.withdrawnBy || "—"}
          {e.brokerName ? ` · ${e.brokerName}${e.accountNo ? ` (${e.accountNo})` : ""}` : ""}
        </div>
        <div className="text-[10px] font-mono mt-0.5">
          <span className="text-sky-400/80">{e.method || "-"}</span>
          {e.address ? <span className="text-white/50"> → <span className="break-all">{e.address}</span></span> : ""}
        </div>
      </div>
      <div className="text-right">
        <div className="text-sm font-mono font-bold text-emerald-400">{fmtAmount(e)}</div>
        <div className="text-[10px] text-white/50 font-mono uppercase tracking-wide">{e.currency || "USD"}</div>
      </div>
      {isAdmin && (
        <button onClick={() => { if (window.confirm("Batalkan status withdrawn (kembali ke pending)?")) doAction({ action: "revert", id: e.id }); }} className="border border-slate-700 text-slate-500 hover:text-amber-400 px-2 py-1.5 rounded-md text-[10px] font-mono transition" title="Koreksi — kembalikan ke pending">↩</button>
      )}
    </div>
  );

  return (
    <div className="isi-sidebar min-h-screen bg-[#05080F] flex flex-col">
      <Sidebar role={role} activeItem={tab === "wealth" ? "wealth" : tab === "presentasi" ? "presentasi" : "vault"} />
      <div className="flex-1 p-4 md:p-6 max-w-7xl mx-auto w-full">
        <h1 className="text-white text-lg md:text-xl font-bold font-mono mb-1">💰 Withdrawal Ledger — Profit Vault</h1>
        <p className="text-white/50 text-xs font-mono mb-4">
          Profit withdrawal checklist: items NOT yet withdrawn on top, ALREADY withdrawn below. Choose a withdrawal method (crypto/QRIS/bank/e-wallet) & record the destination address.
        </p>

        {/* ── TAB NAVIGASI BERGRUP + TOGGLE MATA UANG (OPTIMASI 1A) ── */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div className="flex flex-col gap-2 w-full lg:w-auto">
            {/* Baris 1: grup */}
            <div className="flex flex-wrap gap-1.5">
              {VAULT_GROUPS.map((g) => (
                <button key={g.id} onClick={() => { setVg(g.id); setTab(g.tabs[0]); }}
                  className={`px-3 py-1.5 rounded-t-lg text-[11px] font-mono font-bold transition border-b-2 ${vg === g.id ? "bg-[#0E1526] border-emerald-500 text-emerald-300" : "bg-[#080E1C] border-transparent text-white/50 hover:text-white/70"}`}>
                  {g.label}
                </button>
              ))}
            </div>
            {/* Baris 2: tab dalam grup aktif */}
            <div className="flex gap-2 flex-wrap">
              {TAB_DEFS.filter((t) => (VAULT_GROUPS.find((g) => g.id === vg) || {}).tabs?.includes(t.id)).map((t) => (
                <button key={t.id} onClick={() => selectTab(t.id)}
                  className={`px-4 py-2 rounded-lg text-xs font-mono font-bold transition border ${tab === t.id ? "bg-emerald-600/20 border-emerald-500/60 text-emerald-300" : "bg-[#0A0F1A] border-[#1a2332] text-white/50 hover:text-white/80"}`}>
                  {t.label}
                  {/* OPTIMASI 1B: badge pending di tab Laporan — sinkron dengan Pembukuan */}
                  {t.id === "report" && pending.length > 0 && (
                    <span className="ml-1.5 bg-amber-500/20 text-amber-300 border border-amber-500/40 rounded-full px-1.5 py-0.5 text-[10px]">
                      {pending.length}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 font-mono">
            <span className="text-[10px] text-white/50 uppercase tracking-wide">View In:</span>
            {["USD", "IDR", "MYR"].map((c) => (
              <button key={c} onClick={() => setViewCurrency(c)}
                className={`px-3 py-1.5 rounded-md text-xs font-bold transition border ${viewCurrency === c ? "bg-sky-600/20 border-sky-500/60 text-sky-300" : "bg-[#0A0F1A] border-[#1a2332] text-white/50 hover:text-white/80"}`}>
                {c === "USD" ? "$" : c === "IDR" ? "Rp" : "RM"} {c}
              </button>
            ))}
            {fx.source && (
              <span className="text-[10px] text-white/50 hidden md:inline" title={`Kurs ${fx.source} · ${fx.updatedAt ? new Date(fx.updatedAt).toLocaleString("id-ID") : ""}`}>
                {viewCurrency !== "USD" ? `1 USD = ${viewCurrency === "IDR" ? fmtUsd(1 * (fx.IDR || 0)).replace("$", "Rp") : "RM" + Math.round(fx.MYR || 0)}` : ""}
              </span>
            )}
          </div>
        </div>

        {msg && (
          <div className={`mb-4 px-4 py-2 rounded text-xs font-mono ${msg.ok ? "bg-emerald-500/10 border border-emerald-500/30 text-emerald-300" : "bg-red-500/10 border border-red-500/30 text-red-300"}`}>
            {msg.text}
          </div>
        )}

        {/* ═══════════════ TAB CRYPTO: WALLET TRACKER (24 Agu 2026) ═══════════════ */}
        {tab === "crypto" && <CryptoWalletsTab />}

        {/* ═══════════════ TAB WEALTH: TOTAL WEALTH (2 Sep 2026 — KOREKSI Boss,
            Wealth jadi TAB Vault, bukan menu/halaman terpisah) ═══════════════ */}
        {tab === "wealth" && <WealthClient role={role} embedded />}

        {/* ═══════════════ TAB PRESENTASI: MODE SLIDE (2 Sep 2026 — KOREKSI
            Boss, Presentasi jadi TAB Vault — dulu item dropdown INVESTOR,
            sekarang slide kiosk embedded di sini) ═══════════════ */}
        {tab === "presentasi" && <PresentationClient role={role} embedded />}

        {/* ═══════════════ TAB 1: PEMBUKUAN ═══════════════ */}
        {tab === "book" && (          <>
            {/* OPTIMASI 1B: link silang ke tab Laporan (satu sumber withdraw_log) */}
            <div className="flex items-center justify-between mb-4">
              <div className="text-[11px] text-white/50 font-mono">Withdrawal checklist — details & filters are in the 📄 Reports tab</div>
              <button onClick={() => selectTab("report")}
                className="border border-sky-500/50 text-sky-300 hover:bg-sky-600/20 px-3 py-1.5 rounded text-[11px] font-mono font-bold transition">
                📄 Buka Laporan {pending.length > 0 ? `(${pending.length} pending)` : ""}
              </button>
            </div>
            {/* Summary + total hari ini */}
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-5">
              <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg p-3">
                <div className="text-lg font-mono font-bold text-amber-400">{stats.pendingCount ?? 0}</div>
                <div className="text-[10px] text-white/50 uppercase tracking-wide mt-1">Not yet withdrawn</div>
              </div>
              <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg p-3">
                <div className="text-lg font-mono font-bold text-amber-400">{fmtMoney(stats.pendingUsd)}</div>
                <div className="text-[10px] text-white/50 uppercase tracking-wide mt-1">Profit pending</div>
              </div>
              <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg p-3">
                <div className="text-lg font-mono font-bold text-emerald-400">{stats.withdrawnCount ?? 0}</div>
                <div className="text-[10px] text-white/50 uppercase tracking-wide mt-1">Already withdrawn</div>
              </div>
              <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg p-3">
                <div className="text-lg font-mono font-bold text-emerald-400">{fmtMoney(stats.withdrawnUsd)}</div>
                <div className="text-[10px] text-white/50 uppercase tracking-wide mt-1">Total Secured</div>
              </div>
              <div className="bg-[#0A0F1A] border border-emerald-500/40 rounded-lg p-3">
                <div className="text-lg font-mono font-bold text-emerald-300">📅 {fmtMoney(today.usd)}</div>
                <div className="text-[10px] text-white/50 uppercase tracking-wide mt-1">Total WD Today ({today.count ?? 0}x)</div>
              </div>
            </div>

            {/* Form tambah — ramah user awam */}
            {isAdmin && (
              <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl p-4 mb-5">
                <div className="text-[11px] font-bold text-white/60 uppercase tracking-widest font-mono mb-3">➕ Add Withdrawal (manual / partial)</div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className={labelCls}>Slot / Account</label>
                    <input value={fSlot} onChange={(e) => setFSlot(e.target.value)} placeholder="e.g. 12" className={`${inputCls} w-full`} />
                  </div>
                  <div>
                    <label className={labelCls}>Account Label</label>
                    <input value={fLabel} onChange={(e) => setFLabel(e.target.value)} placeholder="e.g. MT5 DEMO" className={`${inputCls} w-full`} />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className={labelCls}>Broker</label>
                      <input value={fBroker} onChange={(e) => setFBroker(e.target.value)} placeholder="e.g. ACTIVETRADES" className={`${inputCls} w-full`} />
                    </div>
                    <div>
                      <label className={labelCls}>No. Account</label>
                      <input value={fAccNo} onChange={(e) => setFAccNo(e.target.value)} placeholder="e.g. 109881663" className={`${inputCls} w-full`} />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className={labelCls}>WD Amount *</label>
                      <input value={fProfit} onChange={(e) => setFProfit(e.target.value)} placeholder="e.g. 1000" type="number" min="1" className={`${inputCls} w-full`} />
                    </div>
                    <div>
                      <label className={labelCls}>Currency</label>
                      <select value={fCurrency} onChange={(e) => setFCurrency(e.target.value)} className={`${inputCls} w-full`}>
                        <option value="USD">USD $</option>
                        <option value="IDR">IDR Rp</option>
                        <option value="MYR">MYR RM</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className={labelCls}>Withdrawal Method *</label>
                    <select value={fMethod} onChange={(e) => { setFMethod(e.target.value); setFAddress(""); }} className={`${inputCls} w-full`}>
                      <option value="">— select method —</option>
                      {methods.map((m) => (
                        <option key={m.id} value={m.id}>{m.name} ({METHOD_TYPE_LABEL[m.type] || m.type})</option>
                      ))}
                    </select>
                  </div>
                  <div className="md:col-span-2">
                    <label className={labelCls}>{selectedMethod ? selectedMethod.addressLabel : "Destination Address / ID *"}</label>
                    <input
                      value={fAddress} onChange={(e) => setFAddress(e.target.value)}
                      placeholder={selectedMethod ? selectedMethod.addressPlaceholder || "Enter destination address/ID" : "Select a method first"}
                      className={`${inputCls} w-full`} disabled={!selectedMethod}
                    />
                    {selectedMethod?.type === "bank" && (
                      <div className="text-[10px] text-white/50 mt-1 font-mono">Contoh: BCA · 1234567890 · an. Nama Pemilik — isi di kolom atas (nama bank) + kolom alamat (no. rekening)</div>
                    )}
                  </div>
                  <div>
                    <label className={labelCls}>Note (optional)</label>
                    <input value={fNote} onChange={(e) => setFNote(e.target.value)} placeholder="e.g. Tarik 50%" className={`${inputCls} w-full`} />
                  </div>
                </div>
                <button onClick={handleAdd} className="mt-3 px-4 py-2 rounded text-xs font-bold bg-amber-600/20 border border-amber-500/60 text-amber-300 hover:bg-amber-600/40 transition">💾 Add to List</button>
              </div>
            )}

            {/* ATAS: BELUM DI-WITHDRAW */}
            <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-hidden mb-6">
              <div className="px-5 py-3 border-b border-[#1a2332] flex items-center justify-between">
                <div className="text-xs font-bold tracking-widest font-mono text-amber-400">🕐 NOT YET WITHDRAWN — MUST WITHDRAW ({pending.length})</div>
                <div className="text-[11px] font-mono text-amber-400/70">{fmtMoney(stats.pendingUsd)}</div>
              </div>
              {loading ? <div className="px-5 py-6 text-white/50 text-xs font-mono">Memuat...</div>
                : pending.length === 0 ? <div className="px-5 py-8 text-center text-white/50 text-xs font-mono">✅ No profit to withdraw. All clean!</div>
                : <div>{pending.map(renderPendingRow)}</div>}
            </div>

            {/* BAWAH: SUDAH DI-WITHDRAW */}
            <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-hidden">
              <div className="px-5 py-3 border-b border-[#1a2332] flex items-center justify-between">
                <div className="text-xs font-bold tracking-widest font-mono text-emerald-400">✅ ALREADY WITHDRAWN ({withdrawn.length})</div>
                <div className="text-[11px] font-mono text-emerald-400/70">{fmtMoney(stats.withdrawnUsd)}</div>
              </div>
              {withdrawn.length === 0
                ? <div className="px-5 py-8 text-center text-white/50 text-xs font-mono">No withdrawn entries yet.</div>
                : <div>{withdrawn.map(renderWithdrawnRow)}</div>}
            </div>
          </>
        )}

        {/* ═══════════════ TAB 1.5: KAS (FITUR 1) ═══════════════ */}
        {tab === "kas" && (
          <>
            {/* Summary kas */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
              <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg p-3">
                <div className="text-lg font-mono font-bold text-emerald-400">+{fmtMoney(cashStats.depositUsd)}</div>
                <div className="text-[10px] text-white/50 uppercase tracking-wide mt-1">Total Deposit ({cashStats.depositCount}x)</div>
              </div>
              <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg p-3">
                <div className="text-lg font-mono font-bold text-red-400">-{fmtMoney(cashStats.withdrawUsd)}</div>
                <div className="text-[10px] text-white/50 uppercase tracking-wide mt-1">Total Withdraw ({cashStats.withdrawCount}x)</div>
              </div>
              <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg p-3">
                <div className={`text-lg font-mono font-bold ${cashStats.netUsd >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                  {cashStats.netUsd >= 0 ? "+" : ""}{fmtMoney(cashStats.netUsd)}
                </div>
                <div className="text-[10px] text-white/50 uppercase tracking-wide mt-1">Net Cash Flow</div>
              </div>
              <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg p-3">
                <div className="text-lg font-mono font-bold text-white/80">{ledger.length}</div>
                <div className="text-[10px] text-white/50 uppercase tracking-wide mt-1">Total Transactions</div>
              </div>
            </div>

            {/* Form deposit (admin) */}
            {isAdmin && (
              <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl p-4 mb-5">
                <div className="text-[11px] font-bold text-white/60 uppercase tracking-widest font-mono mb-3">➕ Record Deposit / Capital Top-Up</div>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <div>
                    <label className={labelCls}>Slot</label>
                    <input value={dSlot} onChange={(e) => setDSlot(e.target.value)} placeholder="e.g. 12" className={`${inputCls} w-full`} />
                  </div>
                  <div>
                    <label className={labelCls}>Label</label>
                    <input value={dLabel} onChange={(e) => setDLabel(e.target.value)} placeholder="e.g. Top-up Modal" className={`${inputCls} w-full`} />
                  </div>
                  <div>
                    <label className={labelCls}>Amount *</label>
                    <input value={dAmount} onChange={(e) => setDAmount(e.target.value)} placeholder="e.g. 5000" type="number" min="1" className={`${inputCls} w-full`} />
                  </div>
                  <div>
                    <label className={labelCls}>Currency</label>
                    <select value={dCurrency} onChange={(e) => setDCurrency(e.target.value)} className={`${inputCls} w-full`}>
                      <option value="USD">USD $</option>
                      <option value="IDR">IDR Rp</option>
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>Broker</label>
                    <input value={dBroker} onChange={(e) => setDBroker(e.target.value)} placeholder="e.g. ACTIVETRADES" className={`${inputCls} w-full`} />
                  </div>
                  <div>
                    <label className={labelCls}>No. Account</label>
                    <input value={dAccNo} onChange={(e) => setDAccNo(e.target.value)} placeholder="e.g. 109881663" className={`${inputCls} w-full`} />
                  </div>
                  <div>
                    <label className={labelCls}>Sumber Dana</label>
                    <input value={dMethod} onChange={(e) => setDMethod(e.target.value)} placeholder="e.g. Bank BCA" className={`${inputCls} w-full`} />
                  </div>
                  <div>
                    <label className={labelCls}>Investor / Pemilik Dana</label>
                    <input value={dInvestor} onChange={(e) => setDInvestor(e.target.value)} placeholder="e.g. Investor A (kosong = Umum)" className={`${inputCls} w-full`} />
                  </div>
                  <div>
                    <label className={labelCls}>Note</label>
                    <input value={dNote} onChange={(e) => setDNote(e.target.value)} placeholder="opsional" className={`${inputCls} w-full`} />
                  </div>
                </div>
                <button onClick={handleDeposit} className="mt-3 px-4 py-2 rounded text-xs font-bold bg-emerald-600/20 border border-emerald-500/60 text-emerald-300 hover:bg-emerald-600/40 transition">💾 Record Deposit</button>
              </div>
            )}

            {/* Riwayat ledger kas */}
            <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-hidden">
              <div className="px-5 py-3 border-b border-[#1a2332]">
                <div className="text-xs font-bold tracking-widest font-mono text-white/80">🏦 Cash Flow History (Deposit & Withdraw)</div>
                <div className="text-[11px] text-white/50 font-mono mt-1">All capital deposits in & withdrawals out — the basis for separating Capital vs Profit.</div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="text-[10px] uppercase tracking-wider text-white/50 font-mono border-b border-[#1a2332]">
                      <th className="py-2 px-3">Date</th>
                      <th className="py-2 px-3">Type</th>
                      <th className="py-2 px-3">Account</th>
                      <th className="py-2 px-3">Broker / No.Acc</th>
                      <th className="py-2 px-3 text-right">Amount</th>
                      <th className="py-2 px-3">Currency</th>
                      <th className="py-2 px-3">Via</th>
                      <th className="py-2 px-3">To Address</th>
                      <th className="py-2 px-3">Note</th>
                    </tr>
                  </thead>
                  <tbody className="text-xs font-mono">
                    {ledger.length === 0 ? (
                      <tr><td colSpan={9} className="py-8 text-center text-white/50">No cash transactions yet. Record the first deposit or mark a withdrawal.</td></tr>
                    ) : ledger.map((e, i) => (
                      <tr key={i} className="border-b border-[#121a28]">
                        <td className="py-2 px-3 text-white/60 whitespace-nowrap">{e.tanggal} {e.waktu}</td>
                        <td className="py-2 px-3">
                          <span className={`px-1.5 py-0.5 rounded text-[10px] ${e.kind === "deposit" ? "bg-emerald-900/40 text-emerald-400" : "bg-red-900/40 text-red-400"}`}>
                            {e.kind === "deposit" ? "DEPOSIT" : "WITHDRAW"}
                          </span>
                          <span className="ml-1 text-[10px] text-white/50">{e.category || ""}</span>
                        </td>
                        <td className="py-2 px-3 text-white/80">{e.label}</td>
                        <td className="py-2 px-3 text-white/50">{e.broker ? `${e.broker}${e.accountNo ? ` (${e.accountNo})` : ""}` : "—"}</td>
                        <td className={`py-2 px-3 text-right font-bold ${e.kind === "deposit" ? "text-emerald-400" : "text-red-400"}`}>
                          {e.kind === "deposit" ? "+" : "-"}{e.currency === "IDR" && e.amountIdr ? fmtIdr(e.amountIdr) : fmtUsd(e.jumlahUsd)}
                        </td>
                        <td className="py-2 px-3 text-white/50">{e.currency}</td>
                        <td className="py-2 px-3 text-sky-400">{e.via || "—"}</td>
                        <td className="py-2 px-3 text-white/50 break-all max-w-[180px]">{e.alamat || "—"}</td>
                        <td className="py-2 px-3 text-white/50">{e.note || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {/* ═══════════════ TAB 1.7: NAV (FITUR 2) ═══════════════ */}
        {tab === "nav" && (
          <>
            <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-hidden mb-5">
              <div className="px-5 py-3 border-b border-[#1a2332]">
                <div className="text-xs font-bold tracking-widest font-mono text-purple-400">🧮 NAV / Unitization Engine</div>
                <div className="text-[11px] text-white/50 font-mono mt-1">
                  Nilai per unit ala reksadana — transparan untuk bagi hasil ke investor. 1 unit = $1 modal dasar.
                </div>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 p-4">
                <div className="bg-[#080E1C] border border-[#1a2332] rounded-lg p-3">
                  <div className="text-lg font-mono font-bold text-white/85">{nav.totalUnit ? fmtMoney(nav.totalUnit) : "—"}</div>
                  <div className="text-[10px] text-white/50 uppercase tracking-wide mt-1">Units Outstanding</div>
                </div>
                <div className="bg-[#080E1C] border border-[#1a2332] rounded-lg p-3">
                  <div className="text-lg font-mono font-bold text-emerald-400">{fmtMoney(nav.totalEquityUsd)}</div>
                  <div className="text-[10px] text-white/50 uppercase tracking-wide mt-1">Total Equity (58 accounts)</div>
                </div>
                <div className="bg-[#080E1C] border border-[#1a2332] rounded-lg p-3">
                  <div className="text-lg font-mono font-bold text-red-400">{fmtMoney(nav.withdrawUsd)}</div>
                  <div className="text-[10px] text-white/50 uppercase tracking-wide mt-1">Already Withdrawn</div>
                </div>
                <div className="bg-[#080E1C] border border-purple-500/40 rounded-lg p-3">
                  <div className="text-lg font-mono font-bold text-purple-300">{fmtMoney(nav.navPortfolio)}</div>
                  <div className="text-[10px] text-white/50 uppercase tracking-wide mt-1">NAV Portofolio</div>
                </div>
                <div className="bg-[#080E1C] border border-purple-500/40 rounded-lg p-3">
                  <div className="text-lg font-mono font-bold text-purple-300">{nav.navPerUnit != null ? `$${nav.navPerUnit.toLocaleString("en-US", { minimumFractionDigits: 4 })}` : "—"}</div>
                  <div className="text-[10px] text-white/50 uppercase tracking-wide mt-1">NAV per Unit</div>
                </div>
                <div className="bg-[#080E1C] border border-[#1a2332] rounded-lg p-3">
                  <div className={`text-lg font-mono font-bold ${(nav.returnPct ?? 0) >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                    {nav.returnPct != null ? `${nav.returnPct >= 0 ? "+" : ""}${nav.returnPct}%` : "—"}
                  </div>
                  <div className="text-[10px] text-white/50 uppercase tracking-wide mt-1">Return / Unit</div>
                </div>
              </div>
            </div>

            <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-hidden mb-5">
              <div className="px-5 py-3 border-b border-[#1a2332] text-xs font-bold tracking-widest font-mono text-white/80">👥 Per Investor (Unitization)</div>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="text-[10px] uppercase tracking-wider text-white/50 font-mono border-b border-[#1a2332]">
                      <th className="py-2 px-3">Investor</th>
                      <th className="py-2 px-3 text-right">Unit</th>
                      <th className="py-2 px-3 text-right">Porsi</th>
                      <th className="py-2 px-3 text-right">NAV Value</th>
                    </tr>
                  </thead>
                  <tbody className="text-xs font-mono">
                    {nav.investors?.length ? nav.investors.map((v, i) => (
                      <tr key={i} className="border-b border-[#121a28]">
                        <td className="py-2 px-3 text-white/80">👤 {v.investor}</td>
                        <td className="py-2 px-3 text-right text-white/70">{fmtMoney(v.unit)}</td>
                        <td className="py-2 px-3 text-right text-sky-400">{v.pct}%</td>
                        <td className="py-2 px-3 text-right text-purple-300 font-bold">{v.navValue != null ? fmtMoney(v.navValue) : "—"}</td>
                      </tr>
                    )) : (
                      <tr><td colSpan={4} className="py-6 text-center text-white/50">No deposits yet — record in the 🏦 Cash tab with the investor name.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl p-5">
              <div className="text-xs font-bold text-white/60 font-mono mb-3">📐 How to read (example):</div>
              <div className="text-[11px] text-white/50 font-mono leading-relaxed space-y-1">
                <div>• Total deposits <span className="text-white/70">{fmtMoney(nav.totalUnit)}</span> → investor punya <span className="text-white/70">{nav.totalUnit ? fmtMoney(nav.totalUnit) : "—"}</span> unit.</div>
                <div>• Equity sekarang <span className="text-white/70">{fmtMoney(nav.totalEquityUsd)}</span> + already withdrawn <span className="text-white/70">{fmtMoney(nav.withdrawUsd)}</span> = portfolio value <span className="text-white/70">{fmtMoney(nav.navPortfolio)}</span>.</div>
                <div>• Value per unit <span className="text-white/70">{nav.navPerUnit != null ? `$${nav.navPerUnit.toLocaleString("en-US")}` : "—"}</span> → return <span className={`${(nav.returnPct ?? 0) >= 0 ? "text-emerald-400" : "text-red-400"}`}>{nav.returnPct != null ? `${nav.returnPct >= 0 ? "+" : ""}${nav.returnPct}%` : "—"}</span>.</div>
                <div className="pt-2 text-white/50">⚠️ Catat deposit (tab 🏦 Cash) supaya unit beredar akurat. NAV per unit otomatis terhitung dari semua arus kas.</div>
              </div>
            </div>
          </>
        )}

        {/* ═══════════════ TAB 1.8: HARVEST (FITUR 3) ═══════════════ */}
        {tab === "harvest" && (
          <>
            <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-hidden mb-5">
              <div className="px-5 py-3 border-b border-[#1a2332] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold tracking-widest font-mono text-orange-400">🪓 Profit Harvesting Calculator</div>
                  <div className="text-[11px] text-white/50 font-mono mt-1">
                    Berapa aman ditarik minggu ini tanpa merusak margin level akun. Rekomendasi konservatif 50% dari ruang tarik.
                  </div>
                </div>
                <div className="flex items-center gap-2 font-mono">
                  <label className="text-[10px] text-white/50 uppercase tracking-wide">Target Margin Level (%)</label>
                  <select value={harvestTarget} onChange={(e) => setHarvestTarget(e.target.value)} className="bg-[#080E1C] border border-[#1E3A5F] text-white rounded px-2 py-1.5 text-sm outline-none">
                    <option value="200">200%</option>
                    <option value="300">300%</option>
                    <option value="400">400%</option>
                    <option value="500">500%</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-4">
                <div className="bg-[#080E1C] border border-[#1a2332] rounded-lg p-3">
                  <div className="text-lg font-mono font-bold text-white/85">{fmtMoney(harvest.totalEquity)}</div>
                  <div className="text-[10px] text-white/50 uppercase tracking-wide mt-1">Total Equity</div>
                </div>
                <div className="bg-[#080E1C] border border-[#1a2332] rounded-lg p-3">
                  <div className="text-lg font-mono font-bold text-white/85">{fmtMoney(harvest.totalMargin)}</div>
                  <div className="text-[10px] text-white/50 uppercase tracking-wide mt-1">Margin Used</div>
                </div>
                <div className="bg-[#080E1C] border border-orange-500/40 rounded-lg p-3">
                  <div className="text-lg font-mono font-bold text-orange-300">{fmtMoney(harvest.harvestableUsd)}</div>
                  <div className="text-[10px] text-white/50 uppercase tracking-wide mt-1">Withdraw Room (max)</div>
                </div>
                <div className="bg-[#080E1C] border border-emerald-500/40 rounded-lg p-3">
                  <div className="text-lg font-mono font-bold text-emerald-300">💰 {fmtMoney(harvest.recommendedUsd)}</div>
                  <div className="text-[10px] text-white/50 uppercase tracking-wide mt-1">Recommended Withdrawal (50%)</div>
                </div>
              </div>
            </div>

            <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-hidden">
              <div className="px-5 py-3 border-b border-[#1a2332]">
                <div className="text-xs font-bold tracking-widest font-mono text-white/80">📊 Accounts with the Largest Withdraw Room</div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="text-[10px] uppercase tracking-wider text-white/50 font-mono border-b border-[#1a2332]">
                      <th className="py-2 px-3">Slot</th>
                      <th className="py-2 px-3">Account</th>
                      <th className="py-2 px-3 text-right">Equity</th>
                      <th className="py-2 px-3 text-right">Margin Level</th>
                      <th className="py-2 px-3 text-right">Margin Used</th>
                      <th className="py-2 px-3 text-right">Withdraw Room</th>
                    </tr>
                  </thead>
                  <tbody className="text-xs font-mono">
                    {harvest.topRooms.length === 0 ? (
                      <tr><td colSpan={6} className="py-6 text-center text-white/50">No online account with withdraw room (or all margin levels are tight).</td></tr>
                    ) : harvest.topRooms.map((d, i) => (
                      <tr key={i} className="border-b border-[#121a28]">
                        <td className="py-2 px-3 text-white/60">#{d.slot ?? "?"}</td>
                        <td className="py-2 px-3 text-white/80">{d.label || "—"}{d.broker ? <span className="text-white/50"> · {d.broker}</span> : ""}</td>
                        <td className="py-2 px-3 text-right text-white/70">{fmtMoney(d.equity)}</td>
                        <td className="py-2 px-3 text-right text-sky-400">{d.marginLevel}%</td>
                        <td className="py-2 px-3 text-right text-white/50">{fmtMoney(d.marginUsed)}</td>
                        <td className="py-2 px-3 text-right text-orange-300 font-bold">{fmtMoney(d.room)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {/* ═══════════════ TAB 1.9: LAPORAN KEUANGAN (FITUR 5) ═══════════════ */}
        {tab === "finance" && (
          <>
            <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl p-4 mb-5">
              <div className="flex flex-wrap items-end gap-3 font-mono">
                <div>
                  <label className={labelCls}>Period Bulan</label>
                  <input type="month" value={financeMonth} onChange={(e) => setFinanceMonth(e.target.value)} className={`${inputCls}`} />
                </div>
                <button onClick={fetchFinance} className="px-3 py-2 rounded text-xs border border-sky-500/50 text-sky-300 hover:bg-sky-600/20 transition">🔍 Muat</button>
                <button onClick={() => window.open(`/api/finance?month=${financeMonth}&format=csv`, "_blank")} className="px-3 py-2 rounded text-xs font-bold border border-emerald-500/60 text-emerald-300 hover:bg-emerald-600/20 transition">⬇️ Export CSV</button>
                <button onClick={() => window.open(`/api/finance/pdf?month=${financeMonth}`, "_blank")} className="px-3 py-2 rounded text-xs font-bold border border-red-500/60 text-red-300 hover:bg-red-600/20 transition">⬇️ Export PDF</button>
                {financeLoading && <span className="text-[11px] text-white/50">Memuat...</span>}
              </div>
            </div>

            {balanceSheet && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-5">
                {/* ASET */}
                <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-[#1a2332] text-xs font-bold tracking-widest font-mono text-sky-400">ASSETS</div>
                  <div className="p-4 space-y-2 text-xs font-mono">
                    <div className="flex justify-between"><span className="text-white/50">Total Balance</span><span className="text-white/85">{fmtMoney(balanceSheet.aset.totalBalance)}</span></div>
                    <div className="flex justify-between"><span className="text-white/50">Floating (Unrealized)</span><span className={balanceSheet.aset.totalFloating >= 0 ? "text-emerald-400" : "text-red-400"}>{fmtMoney(balanceSheet.aset.totalFloating)}</span></div>
                    <div className="flex justify-between border-t border-[#1a2332] pt-2"><span className="text-white/60 font-bold">Total Equity</span><span className="text-emerald-400 font-bold">{fmtMoney(balanceSheet.aset.totalEquity)}</span></div>
                    <div className="flex justify-between"><span className="text-white/50">Cash Already Withdrawn</span><span className="text-white/70">{fmtMoney(balanceSheet.aset.kasTerWithdraw)}</span></div>
                    <div className="flex justify-between"><span className="text-white/50">Total Deposit (Capital)</span><span className="text-white/70">{fmtMoney(balanceSheet.aset.totalDeposit)}</span></div>
                  </div>
                </div>
                {/* LIABILITAS */}
                <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-[#1a2332] text-xs font-bold tracking-widest font-mono text-amber-400">LIABILITIES</div>
                  <div className="p-4 space-y-2 text-xs font-mono">
                    <div className="flex justify-between"><span className="text-white/50">Margin Used</span><span className="text-amber-300">{fmtMoney(balanceSheet.liabilitas.marginTerpakai)}</span></div>
                    <div className="flex justify-between"><span className="text-white/50">Average Margin Level</span><span className="text-sky-400">{balanceSheet.liabilitas.avgMarginLevel != null ? `${balanceSheet.liabilitas.avgMarginLevel}%` : "—"}</span></div>
                    <div className="text-[10px] text-white/50 pt-2">Margin = jaminan yang terpakai untuk posisi terbuka. Semakin tinggi margin level, semakin aman.</div>
                  </div>
                </div>
                {/* EKUITAS */}
                <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-[#1a2332] text-xs font-bold tracking-widest font-mono text-purple-400">EQUITY</div>
                  <div className="p-4 space-y-2 text-xs font-mono">
                    <div className="flex justify-between"><span className="text-white/50">NAV Portofolio</span><span className="text-purple-300 font-bold">{fmtMoney(balanceSheet.ekuitas.navPortofolio)}</span></div>
                    <div className="flex justify-between"><span className="text-white/50">Total Units Outstanding</span><span className="text-white/70">{fmtMoney(balanceSheet.ekuitas.totalUnit)}</span></div>
                    <div className="text-[10px] text-white/50 pt-2">NAV = Total Equity + kas yang sudah diamankan (withdraw). Dasar perhitungan bagi hasil investor.</div>
                  </div>
                </div>
              </div>
            )}

            {/* P&L Bulanan */}
            <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-hidden">
              <div className="px-5 py-3 border-b border-[#1a2332] flex items-center justify-between">
                <div className="text-xs font-bold tracking-widest font-mono text-white/80">📈 MONTHLY P&L — {pnl.month || financeMonth}</div>
                <div className="text-right">
                  <div className={`text-sm font-mono font-bold ${pnl.totalPnL >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                    {pnl.totalPnL >= 0 ? "+" : ""}{fmtMoney(pnl.totalPnL)}
                    {pnl.avgWinRate != null && <span className="text-[10px] text-white/50 ml-2">WR {pnl.avgWinRate}%</span>}
                  </div>
                  {pnl.totalRealizedPnL != null && (
                    <div className="text-[10px] font-mono text-white/50">
                      Realized <span className={pnl.totalRealizedPnL >= 0 ? "text-emerald-400" : "text-red-400"}>{pnl.totalRealizedPnL >= 0 ? "+" : ""}{fmtMoney(pnl.totalRealizedPnL)}</span>
                      {" · "}Unrealized <span className={pnl.totalUnrealizedPnL >= 0 ? "text-emerald-400" : "text-red-400"}>{pnl.totalUnrealizedPnL >= 0 ? "+" : ""}{fmtMoney(pnl.totalUnrealizedPnL)}</span>
                    </div>
                  )}
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="text-[10px] uppercase tracking-wider text-white/50 font-mono border-b border-[#1a2332]">
                      <th className="py-2 px-3">Date</th>
                      <th className="py-2 px-3 text-right">P&L Harian</th>
                      <th className="py-2 px-3 text-right">Realized</th>
                      <th className="py-2 px-3 text-right">Unrealized</th>
                      <th className="py-2 px-3 text-right">Total Balance</th>
                      <th className="py-2 px-3 text-right">Win Rate</th>
                    </tr>
                  </thead>
                  <tbody className="text-xs font-mono">
                    {pnl.days.length === 0 ? (
                      <tr><td colSpan={6} className="py-6 text-center text-white/50">Belum ada snapshot harian untuk bulan ini — data EA mulai terkumpul setelah deploy.</td></tr>
                    ) : pnl.days.map((d, i) => (
                      <tr key={i} className="border-b border-[#121a28]">
                        <td className="py-2 px-3 text-white/60">{d.date}</td>
                        <td className={`py-2 px-3 text-right font-bold ${d.totalPnL >= 0 ? "text-emerald-400" : "text-red-400"}`}>{d.totalPnL >= 0 ? "+" : ""}{fmtMoney(d.totalPnL)}</td>
                        <td className={`py-2 px-3 text-right ${d.realizedPnL != null ? (d.realizedPnL >= 0 ? "text-emerald-400/90" : "text-red-400/90") : "text-white/25"}`}>{d.realizedPnL != null ? (d.realizedPnL >= 0 ? "+" : "") + fmtMoney(d.realizedPnL) : "—"}</td>
                        <td className={`py-2 px-3 text-right ${d.unrealizedPnL != null ? (d.unrealizedPnL >= 0 ? "text-sky-400/90" : "text-red-400/90") : "text-white/25"}`}>{d.unrealizedPnL != null ? (d.unrealizedPnL >= 0 ? "+" : "") + fmtMoney(d.unrealizedPnL) : "—"}</td>
                        <td className="py-2 px-3 text-right text-white/70">{fmtMoney(d.totalBalance)}</td>
                        <td className="py-2 px-3 text-right text-white/50">{d.winRate != null ? d.winRate + "%" : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {/* ═══════════════ TAB 1.10: PORTOFOLIO (FITUR A) ═══════════════ */}
        {tab === "portfolio" && (
          <>
            {/* Form buat folder + assign */}
            {isAdmin && (
              <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl p-4 mb-5">
                <div className="text-[11px] font-bold text-white/60 uppercase tracking-widest font-mono mb-3">📁 Manage Account Folders (Own Funds / Investor / Prop Firm)</div>
                <div className="flex flex-wrap items-end gap-3">
                  <div>
                    <label className={labelCls}>New Folder Name *</label>
                    <input value={pfName} onChange={(e) => setPfName(e.target.value)} placeholder='e.g. "Investor X"' className={`${inputCls} w-48`} />
                  </div>
                  <div>
                    <label className={labelCls}>Deskripsi (opsional)</label>
                    <input value={pfDesc} onChange={(e) => setPfDesc(e.target.value)} placeholder="e.g. Dana investor bulanan" className={`${inputCls} w-56`} />
                  </div>
                  <button onClick={() => { if (!pfName.trim()) return showMsg("Nama folder wajib diisi", false); pfAction({ action: "add", name: pfName, description: pfDesc }, () => { setPfName(""); setPfDesc(""); }); }} className="px-3 py-2 rounded text-xs font-bold bg-emerald-600/20 border border-emerald-500/60 text-emerald-300 hover:bg-emerald-600/40 transition">➕ Create Folder</button>
                </div>
                <div className="flex flex-wrap items-end gap-3 mt-4 border-t border-[#1a2332] pt-4">
                  <div>
                    <label className={labelCls}>Select Account</label>
                    <select value={pfAssignAcc} onChange={(e) => setPfAssignAcc(e.target.value)} className={`${inputCls} w-64`}>
                      <option value="">— select account —</option>
                      {pfAccounts.map((a) => (
                        <option key={a.key} value={a.key}>#{a.slot ?? "?"} {a.label} {a.broker ? `(${a.broker})` : ""}{a.folderId ? " · sudah masuk folder" : ""}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>Assign to Folder</label>
                    <select value={pfAssignFolder} onChange={(e) => setPfAssignFolder(e.target.value)} className={`${inputCls} w-52`}>
                      <option value="">— select folder —</option>
                      {pfFolders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                    </select>
                  </div>
                  <button onClick={() => { if (!pfAssignAcc || !pfAssignFolder) return showMsg("Pilih akun & folder dulu", false); pfAction({ action: "assign", key: pfAssignAcc, folderId: pfAssignFolder }, () => { setPfAssignAcc(""); setPfAssignFolder(""); }); }} className="px-3 py-2 rounded text-xs font-bold bg-sky-600/20 border border-sky-500/60 text-sky-300 hover:bg-sky-600/40 transition">↪ Assign</button>
                  {pfAssignAcc && <button onClick={() => { pfAction({ action: "assign", key: pfAssignAcc, folderId: null }); setPfAssignAcc(""); }} className="px-3 py-2 rounded text-xs border border-slate-700 text-slate-400 hover:text-red-300 transition">✕ Detach from folder</button>}
                </div>
              </div>
            )}

            {/* Kartu folder */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
              {pfSummary.folders.map((f) => (
                <div key={f.id} className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-[#1a2332] flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold tracking-widest font-mono text-emerald-400">📁 {f.name}</span>
                      {f.description && <span className="text-[10px] text-white/50 ml-2 font-mono">{f.description}</span>}
                    </div>
                    {isAdmin && (
                      <button onClick={() => { if (window.confirm(`Hapus folder "${f.name}"? Accounts inside will be detached.`)) pfAction({ action: "delete", id: f.id }); }} className="text-red-400/60 hover:text-red-300 text-xs px-1" title="Hapus folder">✕</button>
                    )}
                  </div>
                  <div className="p-4">
                    <div className="text-[10px] text-white/50 font-mono mb-2">{f.accountCount} accounts · NAV {fmtMoney(f.navPortfolio)}</div>
                    <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                      <div className="flex justify-between"><span className="text-white/50">Equity</span><span className="text-white/85">{fmtMoney(f.equity)}</span></div>
                      <div className="flex justify-between"><span className="text-white/50">Today's P/L</span><span className={f.todayPnl >= 0 ? "text-emerald-400" : "text-red-400"}>{f.todayPnl >= 0 ? "+" : ""}{fmtMoney(f.todayPnl)}</span></div>
                      <div className="flex justify-between"><span className="text-white/50">Floating</span><span className={f.floating >= 0 ? "text-emerald-400" : "text-red-400"}>{fmtMoney(f.floating)}</span></div>
                      <div className="flex justify-between"><span className="text-white/50">Already Withdrawn</span><span className="text-white/70">{fmtMoney(f.withdrawUsd)}</span></div>
                    </div>
                  </div>
                </div>
              ))}
              {/* Unassigned */}
              <div className="bg-[#0A0F1A] border border-dashed border-[#1a2332] rounded-xl overflow-hidden">
                <div className="px-4 py-2.5 border-b border-[#1a2332]">
                  <span className="text-xs font-bold tracking-widest font-mono text-white/50">📥 NOT ASSIGNED ({pfSummary.unassigned.accountCount ?? 0} accounts)</span>
                </div>
                <div className="p-4">
                  <div className="text-[10px] text-white/50 font-mono mb-2">Account tanpa folder — NAV {fmtMoney(pfSummary.unassigned.navPortfolio)}</div>
                  <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                    <div className="flex justify-between"><span className="text-white/50">Equity</span><span className="text-white/85">{fmtMoney(pfSummary.unassigned.equity)}</span></div>
                    <div className="flex justify-between"><span className="text-white/50">Today's P/L</span><span className={pfSummary.unassigned.todayPnl >= 0 ? "text-emerald-400" : "text-red-400"}>{pfSummary.unassigned.todayPnl >= 0 ? "+" : ""}{fmtMoney(pfSummary.unassigned.todayPnl)}</span></div>
                  </div>
                  <div className="text-[10px] text-white/50 mt-3 font-mono">Assign accounts in the form above so they land in the correct sub-ledger.</div>
                </div>
              </div>
            </div>
          </>
        )}

        {/* ═══════════════ TAB 1.11: FEE (FITUR C) ═══════════════ */}
        {tab === "fee" && (
          <>
            {/* Konfigurasi fee */}
            {isAdmin && (
              <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl p-4 mb-5">
                <div className="text-[11px] font-bold text-white/60 uppercase tracking-widest font-mono mb-3">⚙️ Fee Configuration (does not change broker balance — record only)</div>
                <div className="flex flex-wrap items-end gap-3">
                  <div>
                    <label className={labelCls}>Management Fee (%/tahun)</label>
                    <input value={feeMgmt} onChange={(e) => setFeeMgmt(e.target.value)} type="number" min="0" max="20" step="0.5" className={`${inputCls} w-28`} />
                  </div>
                  <div>
                    <label className={labelCls}>Performance Fee (% above HWM)</label>
                    <input value={feePerf} onChange={(e) => setFeePerf(e.target.value)} type="number" min="0" max="50" step="5" className={`${inputCls} w-28`} />
                  </div>
                  <button onClick={async () => { try { const res = await fetch("/api/fees", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ managementFeePct: Number(feeMgmt), performanceFeePct: Number(feePerf) }) }); const d = await res.json(); showMsg(d.message || "OK", true); fetchFees(); } catch { showMsg("Failed simpan", false); } }} className="px-3 py-2 rounded text-xs font-bold bg-emerald-600/20 border border-emerald-500/60 text-emerald-300 hover:bg-emerald-600/40 transition">💾 Save Fee</button>
                </div>
              </div>
            )}

            {feeAccrual && (
              <>
                {/* Ringkasan fee */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-5">
                  <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl p-4">
                    <div className="text-lg font-mono font-bold text-sky-400">{fmtMoney(feeAccrual.totalMgmtDailyUsd)}</div>
                    <div className="text-[10px] text-white/50 uppercase tracking-wide mt-1">Management Fee / Hari ({feeAccrual.config.managementFeePct}%/tahun)</div>
                  </div>
                  <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl p-4">
                    <div className="text-lg font-mono font-bold text-purple-400">{fmtMoney(feeAccrual.totalPerfUsd)}</div>
                    <div className="text-[10px] text-white/50 uppercase tracking-wide mt-1">Performance Fee (di atas HWM, {feeAccrual.config.performanceFeePct}%)</div>
                  </div>
                  <div className="bg-[#0A0F1A] border border-amber-500/40 rounded-xl p-4">
                    <div className="text-lg font-mono font-bold text-amber-300">💸 {fmtMoney(feeAccrual.totalDailyUsd)}</div>
                    <div className="text-[10px] text-white/50 uppercase tracking-wide mt-1">Today's Unbilled Fee</div>
                  </div>
                </div>

                {/* Fee per folder */}
                {feeAccrual.byFolder.length > 0 && (
                  <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-hidden mb-5">
                    <div className="px-5 py-3 border-b border-[#1a2332] text-xs font-bold tracking-widest font-mono text-white/80">📁 Fee per Folder</div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left">
                        <thead>
                          <tr className="text-[10px] uppercase tracking-wider text-white/50 font-mono border-b border-[#1a2332]">
                            <th className="py-2 px-3">Folder</th>
                            <th className="py-2 px-3 text-right">NAV</th>
                            <th className="py-2 px-3 text-right">Management / Hari</th>
                          </tr>
                        </thead>
                        <tbody className="text-xs font-mono">
                          {feeAccrual.byFolder.map((f, i) => (
                            <tr key={i} className="border-b border-[#121a28]">
                              <td className="py-2 px-3 text-white/80">📁 {f.name}</td>
                              <td className="py-2 px-3 text-right text-white/70">{fmtMoney(f.nav)}</td>
                              <td className="py-2 px-3 text-right text-sky-400">{fmtMoney(f.mgmtDailyUsd)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Detail per akun */}
                <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-hidden">
                  <div className="px-5 py-3 border-b border-[#1a2332] text-xs font-bold tracking-widest font-mono text-white/80">📋 Fee Detail per Account (HWM)</div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead>
                        <tr className="text-[10px] uppercase tracking-wider text-white/50 font-mono border-b border-[#1a2332]">
                          <th className="py-2 px-3">Account</th>
                          <th className="py-2 px-3 text-right">Equity</th>
                          <th className="py-2 px-3 text-right">HWM</th>
                          <th className="py-2 px-3 text-right">Management/Hari</th>
                          <th className="py-2 px-3 text-right">Performance</th>
                          <th className="py-2 px-3 text-right">Total/Day</th>
                        </tr>
                      </thead>
                      <tbody className="text-xs font-mono">
                        {feeAccrual.rows.length === 0 ? (
                          <tr><td colSpan={6} className="py-6 text-center text-white/50">No recorded accounts.</td></tr>
                        ) : feeAccrual.rows.slice(0, 15).map((r, i) => (
                          <tr key={i} className="border-b border-[#121a28]">
                            <td className="py-2 px-3 text-white/80">{r.label}{r.slot != null ? <span className="text-white/50"> · #{r.slot}</span> : ""}</td>
                            <td className="py-2 px-3 text-right text-white/70">{fmtMoney(r.equity)}</td>
                            <td className="py-2 px-3 text-right text-white/50">{r.hwm > 0 ? fmtMoney(r.hwm) : "—"}</td>
                            <td className="py-2 px-3 text-right text-sky-400">{fmtMoney(r.mgmtDailyUsd)}</td>
                            <td className="py-2 px-3 text-right text-purple-400">{r.hwmMissing ? <span className="text-white/50" title="HWM belum tercatat — data EA belum masuk">—</span> : fmtMoney(r.perfUsd)}</td>
                            <td className="py-2 px-3 text-right text-amber-300 font-bold">{fmtMoney(r.totalDailyUsd)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </>
        )}

        {/* ═══════════════ TAB 1.12: REKONSILIASI (FITUR B) ═══════════════ */}
        {tab === "reconcile" && (
          <>
            <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl p-4 mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold tracking-widest font-mono text-cyan-400">🔍 EOD Automated Reconciliation</div>
                <div className="text-[11px] text-white/50 font-mono mt-1">
                  Balance hari ini = balance kemarin + P&L + deposit − withdraw. Selisih &gt; $1 → DISCREPANCY (perlu audit). Otomatis jalan setiap hari; hari yang cocok terkunci (read-only).
                </div>
              </div>
              {isAdmin && (
                <button onClick={async () => { try { const res = await fetch("/api/reconcile", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "run" }) }); const d = await res.json(); showMsg(d.message || "OK", d.ok); fetchRecon(); } catch { showMsg("Failed", false); } }} className="px-4 py-2 rounded text-xs font-bold bg-cyan-600/20 border border-cyan-500/60 text-cyan-300 hover:bg-cyan-600/40 transition">▶️ Jalankan Rekonsiliasi</button>
              )}
            </div>

            <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-hidden">
              <div className="px-5 py-3 border-b border-[#1a2332] text-xs font-bold tracking-widest font-mono text-white/80">📋 Reconciliation History ({reconEntries.length})</div>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="text-[10px] uppercase tracking-wider text-white/50 font-mono border-b border-[#1a2332]">
                      <th className="py-2 px-3">Date</th>
                      <th className="py-2 px-3 text-right">Balance Awal</th>
                      <th className="py-2 px-3 text-right">Balance Akhir</th>
                      <th className="py-2 px-3 text-right">P&L</th>
                      <th className="py-2 px-3 text-right">Deposit</th>
                      <th className="py-2 px-3 text-right">Withdraw</th>
                      <th className="py-2 px-3 text-right">Expected</th>
                      <th className="py-2 px-3 text-right">Selisih</th>
                      <th className="py-2 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="text-xs font-mono">
                    {reconEntries.length === 0 ? (
                      <tr><td colSpan={9} className="py-6 text-center text-white/50">No reconciliation yet. Click "▶️ Jalankan" atau tunggu EOD otomatis.</td></tr>
                    ) : reconEntries.map((e, i) => (
                      <tr key={i} className="border-b border-[#121a28]">
                        <td className="py-2 px-3 text-white/60">{e.date}</td>
                        <td className="py-2 px-3 text-right text-white/60">{fmtMoney(e.balanceStart)}</td>
                        <td className="py-2 px-3 text-right text-white/85">{fmtMoney(e.balanceEnd)}</td>
                        <td className={`py-2 px-3 text-right ${e.pnl >= 0 ? "text-emerald-400" : "text-red-400"}`}>{e.pnl >= 0 ? "+" : ""}{fmtMoney(e.pnl)}</td>
                        <td className="py-2 px-3 text-right text-emerald-400/80">{e.deposit ? `+${fmtMoney(e.deposit)}` : "—"}</td>
                        <td className="py-2 px-3 text-right text-red-400/80">{e.withdraw ? `-${fmtMoney(e.withdraw)}` : "—"}</td>
                        <td className="py-2 px-3 text-right text-white/50">{fmtMoney(e.expected)}</td>
                        <td className={`py-2 px-3 text-right font-bold ${e.status === "OK" ? "text-emerald-400" : "text-red-400"}`}>{e.discrepancy >= 0 ? "+" : ""}{fmtMoney(e.discrepancy)}</td>
                        <td className="py-2 px-3">
                          <span className={`px-1.5 py-0.5 rounded text-[10px] ${e.status === "OK" ? "bg-emerald-900/40 text-emerald-400" : "bg-red-900/40 text-red-400"}`}>
                            {e.status === "OK" ? "✅ COCOK (terkunci)" : "🚨 DISCREPANCY"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {/* ═══════════════ TAB 1.13: EFISIENSI / FRICTION (FITUR D) ═══════════════ */}
        {tab === "friction" && (
          <>
            <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl p-4 mb-5">
              <div className="text-xs font-bold tracking-widest font-mono text-rose-400">📉 Broker Friction & True Net Profit</div>
              <div className="text-[11px] text-white/50 font-mono mt-1">
                Gross P&L − (Slippage + Swap + Spread) = True Net Profit. Angka <span className="text-amber-400">ESTIMASI</span> dari data EA & konfigurasi — otomatis presisi saat EA v6.11 kirim biaya riil (tplc/sc/cm/sw).
              </div>
            </div>

            {friction && (
              <>
                {/* Ringkasan */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
                  <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg p-3">
                    <div className={`text-lg font-mono font-bold ${friction.totals.grossPnl >= 0 ? "text-emerald-400" : "text-red-400"}`}>{friction.totals.grossPnl >= 0 ? "+" : ""}{fmtMoney(friction.totals.grossPnl)}</div>
                    <div className="text-[10px] text-white/50 uppercase tracking-wide mt-1">Gross P&L</div>
                  </div>
                  <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg p-3">
                    <div className="text-lg font-mono font-bold text-amber-400">-{fmtMoney(friction.totals.slippageCost)}</div>
                    <div className="text-[10px] text-white/50 uppercase tracking-wide mt-1">Slippage (est)</div>
                  </div>
                  <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg p-3">
                    <div className="text-lg font-mono font-bold text-amber-400">-{fmtMoney(friction.totals.swapCost)}</div>
                    <div className="text-[10px] text-white/50 uppercase tracking-wide mt-1">Swap (est)</div>
                  </div>
                  <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg p-3">
                    <div className="text-lg font-mono font-bold text-amber-400">-{fmtMoney(friction.totals.spreadCost)}</div>
                    <div className="text-[10px] text-white/50 uppercase tracking-wide mt-1">Spread (est)</div>
                  </div>
                  <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg p-3">
                    <div className="text-lg font-mono font-bold text-amber-400">-{fmtMoney(friction.totals.commissionCost)}</div>
                    <div className="text-[10px] text-white/50 uppercase tracking-wide mt-1">Commission (real/est)</div>
                  </div>
                  <div className="bg-[#0A0F1A] border border-rose-500/40 rounded-lg p-3">
                    <div className="text-lg font-mono font-bold text-rose-300">-{fmtMoney(friction.totals.frictionTotal)}</div>
                    <div className="text-[10px] text-white/50 uppercase tracking-wide mt-1">Total Friction {friction.totals.frictionPct != null ? `(${friction.totals.frictionPct}% dari gross)` : ""}</div>
                  </div>
                  <div className="bg-[#0A0F1A] border border-emerald-500/40 rounded-lg p-3">
                    <div className={`text-lg font-mono font-bold ${friction.totals.trueNetProfit >= 0 ? "text-emerald-300" : "text-red-300"}`}>{friction.totals.trueNetProfit >= 0 ? "+" : ""}{fmtMoney(friction.totals.trueNetProfit)}</div>
                    <div className="text-[10px] text-white/50 uppercase tracking-wide mt-1">TRUE NET PROFIT</div>
                  </div>
                </div>

                {/* Detail per akun */}
                <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-hidden">
                  <div className="px-5 py-3 border-b border-[#1a2332] text-xs font-bold tracking-widest font-mono text-white/80">📋 Friction Detail per Account</div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead>
                        <tr className="text-[10px] uppercase tracking-wider text-white/50 font-mono border-b border-[#1a2332]">
                          <th className="py-2 px-3">Account</th>
                          <th className="py-2 px-3 text-right">Lot</th>
                          <th className="py-2 px-3 text-right">Gross</th>
                          <th className="py-2 px-3 text-right">Slippage</th>
                          <th className="py-2 px-3 text-right">Swap</th>
                          <th className="py-2 px-3 text-right">Spread</th>
                          <th className="py-2 px-3 text-right">Commission</th>
                          <th className="py-2 px-3 text-right">Friction</th>
                          <th className="py-2 px-3 text-right">Net</th>
                        </tr>
                      </thead>
                      <tbody className="text-xs font-mono">
                        {friction.rows.length === 0 ? (
                          <tr><td colSpan={9} className="py-6 text-center text-white/50">No recorded accounts.</td></tr>
                        ) : friction.rows.slice(0, 20).map((r, i) => (
                          <tr key={i} className="border-b border-[#121a28]">
                            <td className="py-2 px-3 text-white/80">{r.label}{r.symbol && <span className="text-white/50"> · {r.symbol}</span>}</td>
                            <td className="py-2 px-3 text-right text-white/60">{r.totalLot}</td>
                            <td className={`py-2 px-3 text-right ${r.grossPnl >= 0 ? "text-emerald-400" : "text-red-400"}`}>{r.grossPnl >= 0 ? "+" : ""}{fmtMoney(r.grossPnl)}</td>
                            <td className="py-2 px-3 text-right text-amber-400/80">-{fmtMoney(r.slippageCost)}</td>
                            <td className="py-2 px-3 text-right text-amber-400/80">-{fmtMoney(r.swapCost)}</td>
                            <td className="py-2 px-3 text-right text-amber-400/80">-{fmtMoney(r.spreadCost)}</td>
                            <td className="py-2 px-3 text-right text-amber-400/80">-{fmtMoney(r.commissionCost)}</td>
                            <td className="py-2 px-3 text-right text-rose-300">-{fmtMoney(r.frictionTotal)}</td>
                            <td className={`py-2 px-3 text-right font-bold ${r.trueNetProfit >= 0 ? "text-emerald-400" : "text-red-400"}`}>{r.trueNetProfit >= 0 ? "+" : ""}{fmtMoney(r.trueNetProfit)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* ITEM 2: Grafik True Net Profit per hari */}
                <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-hidden mt-5">
                  <div className="px-5 py-3 border-b border-[#1a2332] flex items-center justify-between">
                    <div className="text-xs font-bold tracking-widest font-mono text-white/80">📈 True Net Profit per Hari (14 hari terakhir)</div>
                    <div className="text-[10px] font-mono text-white/50">bar gelap = setelah friction (True Net) · bar terang = Gross</div>
                  </div>
                  {friction.dailySeries?.length ? (
                    <div className="p-4 overflow-x-auto">
                      <div className="flex items-end gap-2 min-w-[700px]" style={{ height: "160px" }}>
                        {(() => {
                          const maxVal = Math.max(...friction.dailySeries.map((d) => Math.max(Math.abs(d.gross), Math.abs(d.net))), 1);
                          return friction.dailySeries.map((d, i) => (
                            <div key={i} className="flex flex-col items-center flex-1" title={`${d.date}: Gross ${fmtMoney(d.gross)} → Net ${fmtMoney(d.net)}`}>
                              <div className="flex items-end gap-0.5 w-full justify-center" style={{ height: "130px" }}>
                                <div className="w-1/2 rounded-t bg-white/15" style={{ height: `${Math.max(Math.abs(d.gross) / maxVal * 100, 2)}%` }} />
                                <div className={`w-1/2 rounded-t ${d.net >= 0 ? "bg-emerald-500/70" : "bg-red-500/70"}`} style={{ height: `${Math.max(Math.abs(d.net) / maxVal * 100, 2)}%` }} />
                              </div>
                              <div className="text-[10px] font-mono text-white/50 mt-1 whitespace-nowrap">{d.date.slice(5)}</div>
                            </div>
                          ));
                        })()}
                      </div>
                    </div>
                  ) : (
                    <div className="py-6 text-center text-white/50 text-xs font-mono">No daily snapshot yet — chart fills after the EA runs & snapshots accumulate.</div>
                  )}
                </div>

                {/* A4: Broker Expense HISTORIS bulanan */}
                <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-hidden mt-5">
                  <div className="px-5 py-3 border-b border-[#1a2332] flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold tracking-widest font-mono text-white/80">🗓️ Broker Expense per Bulan (historis)</div>
                    <div className="flex items-center gap-2 font-mono">
                      <input type="month" value={beMonth} onChange={(e) => setBeMonth(e.target.value)} className="bg-[#080E1C] border border-[#1E3A5F] text-white rounded px-2 py-1 text-[11px] outline-none" />
                      <span className="text-[10px] text-white/50">{beMonthly.daysRecorded} days recorded</span>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead>
                        <tr className="text-[10px] uppercase tracking-wider text-white/50 font-mono border-b border-[#1a2332]">
                          <th className="py-2 px-3">Broker</th>
                          <th className="py-2 px-3 text-right">Hari</th>
                          <th className="py-2 px-3 text-right">Gross</th>
                          <th className="py-2 px-3 text-right">Slippage</th>
                          <th className="py-2 px-3 text-right">Swap</th>
                          <th className="py-2 px-3 text-right">Spread</th>
                          <th className="py-2 px-3 text-right">Commission</th>
                          <th className="py-2 px-3 text-right">Total Cost</th>
                          <th className="py-2 px-3 text-right">True Net</th>
                        </tr>
                      </thead>
                      <tbody className="text-xs font-mono">
                        {beMonthly.brokers.length ? beMonthly.brokers.map((b, i) => (
                          <tr key={i} className="border-b border-[#121a28]">
                            <td className="py-2 px-3 text-white/80 font-bold">{b.broker}</td>
                            <td className="py-2 px-3 text-right text-white/50">{b.days}</td>
                            <td className={`py-2 px-3 text-right ${b.grossPnl >= 0 ? "text-emerald-400" : "text-red-400"}`}>{b.grossPnl >= 0 ? "+" : ""}{fmtMoney(b.grossPnl)}</td>
                            <td className="py-2 px-3 text-right text-amber-400/80">-{fmtMoney(b.slippageCost)}</td>
                            <td className="py-2 px-3 text-right text-amber-400/80">-{fmtMoney(b.swapCost)}</td>
                            <td className="py-2 px-3 text-right text-amber-400/80">-{fmtMoney(b.spreadCost)}</td>
                            <td className="py-2 px-3 text-right text-amber-400/80">-{fmtMoney(b.commissionCost)}</td>
                            <td className="py-2 px-3 text-right text-rose-300 font-bold">-{fmtMoney(b.frictionTotal)}</td>
                            <td className={`py-2 px-3 text-right font-bold ${b.trueNetProfit >= 0 ? "text-emerald-400" : "text-red-400"}`}>{b.trueNetProfit >= 0 ? "+" : ""}{fmtMoney(b.trueNetProfit)}</td>
                          </tr>
                        )) : (
                          <tr><td colSpan={9} className="py-6 text-center text-white/50">Belum ada data bulan ini — tercatat otomatis tiap EOD reconciliation setelah EA jalan.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* ITEM 3: Broker Expense Audit Table */}
                <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-hidden mt-5">
                  <div className="px-5 py-3 border-b border-[#1a2332] text-xs font-bold tracking-widest font-mono text-white/80">🏦 Broker Expense Audit — cost per broker (today)</div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead>
                        <tr className="text-[10px] uppercase tracking-wider text-white/50 font-mono border-b border-[#1a2332]">
                          <th className="py-2 px-3">Broker</th>
                          <th className="py-2 px-3 text-right">Account</th>
                          <th className="py-2 px-3 text-right">Gross</th>
                          <th className="py-2 px-3 text-right">Slippage</th>
                          <th className="py-2 px-3 text-right">Swap</th>
                          <th className="py-2 px-3 text-right">Spread</th>
                          <th className="py-2 px-3 text-right">Commission</th>
                          <th className="py-2 px-3 text-right">Total Cost</th>
                          <th className="py-2 px-3 text-right">True Net</th>
                        </tr>
                      </thead>
                      <tbody className="text-xs font-mono">
                        {friction.brokerExpense?.length ? friction.brokerExpense.map((b, i) => (
                          <tr key={i} className="border-b border-[#121a28]">
                            <td className="py-2 px-3 text-white/80 font-bold">{b.broker}</td>
                            <td className="py-2 px-3 text-right text-white/50">{b.accounts}</td>
                            <td className={`py-2 px-3 text-right ${b.grossPnl >= 0 ? "text-emerald-400" : "text-red-400"}`}>{b.grossPnl >= 0 ? "+" : ""}{fmtMoney(b.grossPnl)}</td>
                            <td className="py-2 px-3 text-right text-amber-400/80">-{fmtMoney(b.slippageCost)}</td>
                            <td className="py-2 px-3 text-right text-amber-400/80">-{fmtMoney(b.swapCost)}</td>
                            <td className="py-2 px-3 text-right text-amber-400/80">-{fmtMoney(b.spreadCost)}</td>
                            <td className="py-2 px-3 text-right text-amber-400/80">-{fmtMoney(b.commissionCost)}</td>
                            <td className="py-2 px-3 text-right text-rose-300 font-bold">-{fmtMoney(b.frictionTotal)}</td>
                            <td className={`py-2 px-3 text-right font-bold ${b.trueNetProfit >= 0 ? "text-emerald-400" : "text-red-400"}`}>{b.trueNetProfit >= 0 ? "+" : ""}{fmtMoney(b.trueNetProfit)}</td>
                          </tr>
                        )) : (
                          <tr><td colSpan={9} className="py-6 text-center text-white/50">No recorded accounts per broker.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </>
        )}

        {/* ═══════════════ TAB 1.14: SWAP TRACKER (ITEM 1) ═══════════════ */}
        {tab === "swap" && (
          <>
            <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl p-4 mb-5">
              <div className="text-xs font-bold tracking-widest font-mono text-yellow-400">🔄 Swap Bleeding Tracker</div>
              <div className="text-[11px] text-white/50 font-mono mt-1">
                Cost "bunga inap" (swap/rollover) posisi yang dibiarkan overnight — terus menggerus ekuitas. Direkam otomatis setiap EOD reconciliation. Riil dari EA v6.11 (a.sw) / estimasi kalau belum.
              </div>
            </div>

            {/* Ringkasan */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
              <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg p-3">
                <div className="text-lg font-mono font-bold text-yellow-300">-{fmtMoney(swapHist.totalSwapUsd)}</div>
                <div className="text-[10px] text-white/50 uppercase tracking-wide mt-1">Total Swap ({swapHist.daysCount} days)</div>
              </div>
              <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg p-3">
                <div className="text-lg font-mono font-bold text-white/85">-{fmtMoney(swapHist.avgPerDayUsd)}</div>
                <div className="text-[10px] text-white/50 uppercase tracking-wide mt-1">Average / Day</div>
              </div>
              <div className="bg-[#0A0F1A] border border-yellow-500/40 rounded-lg p-3">
                <div className="text-lg font-mono font-bold text-yellow-300">-{fmtMoney(swapHist.projected30dUsd)}</div>
                <div className="text-[10px] text-white/50 uppercase tracking-wide mt-1">Proyeksi 30 Hari (kalau berlanjut)</div>
              </div>
              <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg p-3">
                <div className="text-lg font-mono font-bold text-white/85">{swapHist.entries.length}</div>
                <div className="text-[10px] text-white/50 uppercase tracking-wide mt-1">Days Recorded</div>
              </div>
            </div>

            {/* Riwayat */}
            <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-hidden">
              <div className="px-5 py-3 border-b border-[#1a2332] text-xs font-bold tracking-widest font-mono text-white/80">📋 Daily Swap History</div>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="text-[10px] uppercase tracking-wider text-white/50 font-mono border-b border-[#1a2332]">
                      <th className="py-2 px-3">Date</th>
                      <th className="py-2 px-3 text-right">Swap (USD)</th>
                      <th className="py-2 px-3">Accounts with the Largest Swap</th>
                    </tr>
                  </thead>
                  <tbody className="text-xs font-mono">
                    {swapHist.entries.length === 0 ? (
                      <tr><td colSpan={3} className="py-6 text-center text-white/50">Belum ada data swap — tercatat otomatis saat EOD reconciliation (besok pagi) atau setelah EA v6.11 kirim data riil.</td></tr>
                    ) : swapHist.entries.slice().reverse().map((e, i) => (
                      <tr key={i} className="border-b border-[#121a28]">
                        <td className="py-2 px-3 text-white/60">{e.date}</td>
                        <td className="py-2 px-3 text-right text-yellow-300 font-bold">-{fmtMoney(e.totalSwapUsd)}</td>
                        <td className="py-2 px-3 text-white/50">
                          {e.byAccount?.length ? e.byAccount.slice(0, 3).map((a) => `${a.label} (-${fmtMoney(a.swapUsd)})`).join(", ") : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {/* ═══════════════ TAB 1.15: HWM (ITEM 5) ═══════════════ */}
        {tab === "hwm" && (
          <>
            <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl p-4 mb-5">
              <div className="text-xs font-bold tracking-widest font-mono text-indigo-400">📈 Weekly HWM Tracker</div>
              <div className="text-[11px] text-white/50 font-mono mt-1">
                Titik ekuitas tertinggi per minggu — acuan batas aman modal & basis perhitungan profit sharing. Dari snapshot harian (equity = balance + floating).
              </div>
            </div>

            {/* HWM saat ini */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
              <div className="bg-[#0A0F1A] border border-indigo-500/40 rounded-lg p-3">
                <div className="text-lg font-mono font-bold text-indigo-300">{fmtMoney(hwmData.current.totalHwm)}</div>
                <div className="text-[10px] text-white/50 uppercase tracking-wide mt-1">Aggregate HWM ({hwmData.current.accountsWithHwm} accounts with HWM)</div>
              </div>
              <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg p-3">
                <div className="text-lg font-mono font-bold text-white/85">{fmtMoney(hwmData.current.totalEquity)}</div>
                <div className="text-[10px] text-white/50 uppercase tracking-wide mt-1">Equity Sekarang</div>
              </div>
              <div className={`bg-[#0A0F1A] border rounded-lg p-3 ${(hwmData.current.ddFromHwm ?? 0) <= 0 ? "border-emerald-500/40" : "border-red-500/40"}`}>
                <div className={`text-lg font-mono font-bold ${(hwmData.current.ddFromHwm ?? 0) <= 0 ? "text-emerald-300" : "text-red-300"}`}>
                  {hwmData.current.ddFromHwm != null ? `${hwmData.current.ddFromHwm >= 0 ? "+" : ""}${hwmData.current.ddFromHwm}%` : "—"}
                </div>
                <div className="text-[10px] text-white/50 uppercase tracking-wide mt-1">Distance from HWM</div>
              </div>
              <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-lg p-3">
                <div className="text-lg font-mono font-bold text-white/85">{hwmData.weeks.length}</div>
                <div className="text-[10px] text-white/50 uppercase tracking-wide mt-1">Weeks Recorded</div>
              </div>
            </div>

            {/* Tabel mingguan */}
            <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-hidden">
              <div className="px-5 py-3 border-b border-[#1a2332] text-xs font-bold tracking-widest font-mono text-white/80">📋 Weekly HWM (last 12)</div>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="text-[10px] uppercase tracking-wider text-white/50 font-mono border-b border-[#1a2332]">
                      <th className="py-2 px-3">Week (ISO)</th>
                      <th className="py-2 px-3 text-right">Weekly HWM (Highest Equity)</th>
                      <th className="py-2 px-3 text-right">Week-End Equity</th>
                      <th className="py-2 px-3 text-right">Change vs HWM</th>
                      <th className="py-2 px-3 text-right">Hari</th>
                    </tr>
                  </thead>
                  <tbody className="text-xs font-mono">
                    {hwmData.weeks.length === 0 ? (
                      <tr><td colSpan={5} className="py-6 text-center text-white/50">Belum ada snapshot mingguan — terisi setelah EA jalan & snapshot harian terkumpul.</td></tr>
                    ) : hwmData.weeks.map((w, i) => (
                      <tr key={i} className="border-b border-[#121a28]">
                        <td className="py-2 px-3 text-white/60 font-bold">{w.week}</td>
                        <td className="py-2 px-3 text-right text-indigo-300 font-bold">{fmtMoney(w.maxEquity)}</td>
                        <td className="py-2 px-3 text-right text-white/70">{fmtMoney(w.lastEquity)}</td>
                        <td className={`py-2 px-3 text-right font-bold ${w.changePct <= 0 ? "text-emerald-400" : "text-red-400"}`}>{w.changePct <= 0 ? "" : "+"}{w.changePct}%</td>
                        <td className="py-2 px-3 text-right text-white/50">{w.daysCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {/* ═══════════════ TAB 2: METODE ═══════════════ */}
        {tab === "methods" && (
          <>
            <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-hidden mb-5">
              <div className="px-5 py-3 border-b border-[#1a2332]">
                <div className="text-xs font-bold tracking-widest font-mono text-emerald-400">🧰 Withdrawal Methods</div>
                <div className="text-[11px] text-white/50 font-mono mt-1">Click a method in the ledger to fill in the destination address. Add, edit or delete methods freely — each broker has different deposit/withdrawal methods.</div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 p-4">
                {methods.map((m) => (
                  <div key={m.id} className="bg-[#080E1C] border border-[#1a2332] rounded-lg p-3 flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-mono font-bold text-white/85">{m.name}</div>
                      <div className="text-[10px] text-white/50 font-mono mt-0.5">{METHOD_TYPE_LABEL[m.type] || m.type}{m.default ? " · default" : " · custom"}</div>
                      <div className="text-[10px] text-white/50 font-mono mt-0.5">{m.addressLabel}</div>
                    </div>
                    {isAdmin && (
                      <div className="flex flex-col gap-1">
                        <button onClick={() => { setEditingMethodId(m.id); setMName(m.name); setMType(m.type); setMAddrLabel(m.addressLabel || ""); setMAddrPh(m.addressPlaceholder || ""); }}
                          className="text-sky-400/70 hover:text-sky-300 text-xs px-1" title="Edit method">✏️</button>
                        <button onClick={() => { if (window.confirm(`Delete method "${m.name}"?`)) doAction({ action: "method_del", id: m.id }); }}
                          className="text-red-400/60 hover:text-red-300 text-xs px-1" title="Delete method">✕</button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {isAdmin && (
              <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl p-4">
                <div className="text-[11px] font-bold text-white/60 uppercase tracking-widest font-mono mb-3">{editingMethodId ? "✏️ Edit Method" : "➕ Add Custom Method"}</div>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <div>
                    <label className={labelCls}>Method Name *</label>
                    <input value={mName} onChange={(e) => setMName(e.target.value)} placeholder='e.g. "QRIS SeaBank"' className={`${inputCls} w-full`} />
                  </div>
                  <div>
                    <label className={labelCls}>Type</label>
                    <select value={mType} onChange={(e) => setMType(e.target.value)} className={`${inputCls} w-full`}>
                      <option value="crypto">🪙 Crypto</option>
                      <option value="qris">📱 QRIS</option>
                      <option value="bank">🏦 Local Bank</option>
                      <option value="ewallet">💳 E-Wallet</option>
                      <option value="card">💳 Credit Card</option>
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>Address Label (optional)</label>
                    <input value={mAddrLabel} onChange={(e) => setMAddrLabel(e.target.value)} placeholder='e.g. "Wallet Address (SOL)"' className={`${inputCls} w-full`} />
                  </div>
                  <div>
                    <label className={labelCls}>Placeholder (optional)</label>
                    <input value={mAddrPh} onChange={(e) => setMAddrPh(e.target.value)} placeholder="e.g. 0x... / 5..." className={`${inputCls} w-full`} />
                  </div>
                </div>
                <div className="flex items-center gap-2 mt-3">
                  <button onClick={handleMethodAdd} className="px-4 py-2 rounded text-xs font-bold bg-emerald-600/20 border border-emerald-500/60 text-emerald-300 hover:bg-emerald-600/40 transition">{editingMethodId ? "💾 Save Changes" : "➕ Add Method"}</button>
                  {editingMethodId && (
                    <button onClick={() => { setEditingMethodId(null); setMName(""); setMType("crypto"); setMAddrLabel(""); setMAddrPh(""); }}
                      className="px-4 py-2 rounded text-xs font-bold bg-white/5 border border-white/20 text-white/60 hover:text-white transition">Cancel</button>
                  )}
                </div>
              </div>
            )}
          </>
        )}

        {/* ═══════════════ TAB 3: LAPORAN ═══════════════ */}
        {tab === "report" && (
          <>
            <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl p-4 mb-5">
              <div className="flex flex-wrap items-end gap-3 font-mono">
                <div>
                  <label className={labelCls}>From date</label>
                  <input type="date" value={rFrom} onChange={(e) => setRFrom(e.target.value)} className={`${inputCls}`} />
                </div>
                <div>
                  <label className={labelCls}>To date</label>
                  <input type="date" value={rTo} onChange={(e) => setRTo(e.target.value)} className={`${inputCls}`} />
                </div>
                <div>
                  <label className={labelCls}>Status</label>
                  <select value={rStatus} onChange={(e) => setRStatus(e.target.value)} className={`${inputCls}`}>
                    <option value="all">Semua</option>
                    <option value="withdrawn">Already withdrawn</option>
                    <option value="pending">Not yet withdrawn</option>
                  </select>
                </div>
                <button onClick={fetchData} className="px-3 py-2 rounded text-xs border border-sky-500/50 text-sky-300 hover:bg-sky-600/20 transition">🔍 Terapkan</button>
                <button onClick={exportCsv} className="px-3 py-2 rounded text-xs font-bold border border-emerald-500/60 text-emerald-300 hover:bg-emerald-600/20 transition">⬇️ Export CSV</button>
              </div>
            </div>

            <div className="bg-[#0A0F1A] border border-[#1a2332] rounded-xl overflow-hidden">
              <div className="px-5 py-3 border-b border-[#1a2332] flex items-center justify-between">
                <div className="text-xs font-bold tracking-widest font-mono text-emerald-400">📄 Withdrawal Report ({report.length})</div>
                <div className="text-[11px] font-mono text-emerald-400/70">
                  Total: {fmtMoney(report.reduce((s, r) => s + (r.jumlah || 0), 0))}
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="text-[10px] uppercase tracking-wider text-white/50 font-mono border-b border-[#1a2332]">
                      <th className="py-2 px-3">Date</th>
                      <th className="py-2 px-3">Broker / Account</th>
                      <th className="py-2 px-3">No. Account</th>
                      <th className="py-2 px-3 text-right">Amount</th>
                      <th className="py-2 px-3">Currency</th>
                      <th className="py-2 px-3">Withdrawn Via</th>
                      <th className="py-2 px-3">To Address</th>
                      <th className="py-2 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="text-xs font-mono">
                    {report.length === 0 ? (
                      <tr><td colSpan={8} className="py-8 text-center text-white/50">No withdrawal data yet.</td></tr>
                    ) : report.map((r, i) => (
                      <tr key={i} className="border-b border-[#121a28]">
                        <td className="py-2 px-3 text-white/60 whitespace-nowrap">{r.tanggal}</td>
                        <td className="py-2 px-3 text-white/80">{r.broker}</td>
                        <td className="py-2 px-3 text-sky-400">{r.accountNo}</td>
                        <td className="py-2 px-3 text-right text-emerald-400 font-bold">{r.mataUang === "IDR" ? fmtIdr(r.jumlah) : fmtUsd(r.jumlah)}</td>
                        <td className="py-2 px-3 text-white/60">{r.mataUang}</td>
                        <td className="py-2 px-3 text-sky-400">{r.via}</td>
                        <td className="py-2 px-3 text-white/50 break-all max-w-[220px]">{r.alamat}</td>
                        <td className="py-2 px-3">
                          <span className={`px-1.5 py-0.5 rounded text-[10px] ${r.status === "withdrawn" ? "bg-emerald-900/40 text-emerald-400" : "bg-amber-900/40 text-amber-400"}`}>
                            {r.status === "withdrawn" ? "SUDAH" : "PENDING"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>

      {/* ── Modal konfirmasi ditarik ── */}
      {markId && isAdmin && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4" onClick={() => setMarkId(null)}>
          <div className="bg-[#0B1628] border border-[#1E3A5F] rounded-xl p-5 w-full max-w-md font-mono" onClick={(e) => e.stopPropagation()}>
            <div className="text-sm font-bold text-emerald-400 mb-3">✅ Confirm WITHDRAWN</div>
            {markTarget && (
              <div className="text-[11px] text-white/60 mb-3 bg-[#080E1C] border border-[#1a2332] rounded p-2">
                {markTarget.label || `Slot ${markTarget.slot}`} · <span className="text-amber-400">+{fmtAmount(markTarget)}</span>
                {markTarget.brokerName ? ` · ${markTarget.brokerName}` : ""}
              </div>
            )}
            <label className="block text-[10px] text-white/50 uppercase tracking-wide mb-1">Withdrawal Method</label>
            <select value={markMethod} onChange={(e) => setMarkMethod(e.target.value)} className="w-full bg-[#080E1C] border border-[#1E3A5F] text-white rounded px-3 py-2 text-sm mb-3 outline-none">
              <option value="">— select method —</option>
              {methods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
            <label className="block text-[10px] text-white/50 uppercase tracking-wide mb-1">Destination Address / ID *</label>
            <input value={markAddress} onChange={(e) => setMarkAddress(e.target.value)} placeholder="e.g. T... / 0x... / BCA 1234" className="w-full bg-[#080E1C] border border-[#1E3A5F] text-white placeholder-slate-600 rounded px-3 py-2 text-sm mb-3 outline-none" />
            <div className="grid grid-cols-2 gap-2 mb-3">
              <div>
                <label className="block text-[10px] text-white/50 uppercase tracking-wide mb-1">Currency</label>
                <select value={markCurrency} onChange={(e) => setMarkCurrency(e.target.value)} className="w-full bg-[#080E1C] border border-[#1E3A5F] text-white rounded px-3 py-2 text-sm outline-none">
                  <option value="USD">USD $</option>
                  <option value="IDR">IDR Rp</option>
                  <option value="MYR">MYR RM</option>
                </select>
              </div>
              {markCurrency === "IDR" && (
                <div>
                  <label className="block text-[10px] text-white/50 uppercase tracking-wide mb-1">Rupiah Amount</label>
                  <input value={markAmountIdr} onChange={(e) => setMarkAmountIdr(e.target.value)} type="number" min="1" className="w-full bg-[#080E1C] border border-[#1E3A5F] text-white rounded px-3 py-2 text-sm outline-none" />
                </div>
              )}
            </div>
            <label className="block text-[10px] text-white/50 uppercase tracking-wide mb-1">Note (optional)</label>
            <input value={markNote} onChange={(e) => setMarkNote(e.target.value)} placeholder="e.g. Tarik 50%" className="w-full bg-[#080E1C] border border-[#1E3A5F] text-white placeholder-slate-600 rounded px-3 py-2 text-sm mb-4 outline-none" />
            <div className="flex gap-2 justify-end">
              <button onClick={() => setMarkId(null)} className="px-4 py-2 rounded text-xs border border-slate-700 text-slate-400 hover:text-white transition">Batal</button>
              <button onClick={confirmMark} className="px-4 py-2 rounded text-xs font-bold bg-emerald-600/20 border border-emerald-500 text-emerald-300 hover:bg-emerald-600/40 transition">✅ Tandai Already Withdrawn</button>
            </div>
          </div>
        </div>
      )}

      <GlobalFooter />
    </div>
  );
}

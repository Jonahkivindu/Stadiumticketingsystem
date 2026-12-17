import { useEffect, useState } from "react";
import PageHeader from "../../components/common/PageHeader.jsx";
import LoadingSkeleton from "../../components/common/LoadingSkeleton.jsx";
import ErrorState from "../../components/common/ErrorState.jsx";
import { reports } from "../../services/adminOperations.js";

function toCsv(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return "";
  const keys = [...new Set(rows.flatMap((row) => Object.keys(row)))];
  const escape = (value) => `"${String(value ?? "").replaceAll('"', '""')}"`;
  return [keys.join(","), ...rows.map((row) => keys.map((key) => escape(row[key])).join(","))].join("\n");
}

export default function AdminReportsPage() {
  const [summary, setSummary] = useState(null);
  const [financial, setFinancial] = useState(null);
  const [sales, setSales] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [refundRows, setRefundRows] = useState([]);
  const [wallets, setWallets] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      reports.summary({ signal: controller.signal }),
      reports.financial({ signal: controller.signal }).catch((e) => e),
      reports.sales({ signal: controller.signal }),
      reports.attendance({ signal: controller.signal }),
      reports.refunds({ signal: controller.signal }),
      reports.wallets({ signal: controller.signal }).catch((e) => e),
    ]).then(([summaryResponse, financialResponse, salesResponse, attendanceResponse, refundResponse, walletResponse]) => {
      setSummary(summaryResponse);
      setFinancial(financialResponse instanceof Error ? null : financialResponse);
      setSales(Array.isArray(salesResponse) ? salesResponse : []);
      setAttendance(Array.isArray(attendanceResponse) ? attendanceResponse : []);
      setRefundRows(Array.isArray(refundResponse) ? refundResponse : []);
      setWallets(walletResponse instanceof Error ? null : walletResponse);
    }).catch(setError).finally(() => setLoading(false));
    return () => controller.abort();
  }, []);

  function download(name, rows) {
    const csv = toCsv(rows);
    if (!csv) return;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = name;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  if (loading) return <LoadingSkeleton count={4} variant="detail" label="Loading reports" />;
  if (error) return <><PageHeader title="Reports" /><ErrorState title="Reports unavailable" message={error.message} /></>;

  return <>
    <PageHeader eyebrow="REPORTING" title="Reports" description="Backend-generated financial, sales, attendance, refund and wallet reports." />
    {summary && <section className="admin-metrics">{[
      ["Customers", summary.customers],
      ["Matches", summary.matches],
      ["Issued tickets", summary.issuedTickets],
      ["Pending payments", summary.pendingPayments],
      ["Gross payments", summary.grossSuccessfulPaymentsKes],
      ["Net revenue", summary.netRevenueKes],
    ].map(([label, value]) => <article key={label}><p>{label}</p><strong>{value?.toLocaleString?.() ?? value ?? 0}</strong></article>)}</section>}
    {financial && <section className="admin-panel"><p className="eyebrow">FINANCIAL</p><pre>{JSON.stringify(financial, null, 2)}</pre></section>}
    <section className="admin-panel">
      <div className="admin-panel__heading"><h2>Sales</h2><button type="button" className="admin-primary-link" onClick={() => download("sales.csv", sales)}>Export CSV</button></div>
      {sales.length === 0 ? <p className="admin-empty">No sales records.</p> : <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Match</th><th>Issued</th><th>Valid</th><th>Used</th><th>Net revenue</th></tr></thead><tbody>{sales.map((row) => <tr key={row.matchId}><td>{row.matchTitle}</td><td>{row.issuedTickets}</td><td>{row.validTickets}</td><td>{row.usedTickets}</td><td>{row.netRevenueKes}</td></tr>)}</tbody></table></div>}
    </section>
    <section className="admin-panel">
      <div className="admin-panel__heading"><h2>Attendance</h2><button type="button" className="admin-primary-link" onClick={() => download("attendance.csv", attendance)}>Export CSV</button></div>
      {attendance.length === 0 ? <p className="admin-empty">No attendance records.</p> : <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Match</th><th>Validated attendance</th><th>Duplicates</th><th>Denied scans</th></tr></thead><tbody>{attendance.map((row) => <tr key={row.matchId}><td>{row.matchTitle}</td><td>{row.validatedAttendance}</td><td>{row.duplicateScanCount}</td><td>{row.deniedScanCount}</td></tr>)}</tbody></table></div>}
    </section>
    <section className="admin-panel">
      <div className="admin-panel__heading"><h2>Refunds</h2><button type="button" className="admin-primary-link" onClick={() => download("refunds.csv", refundRows)}>Export CSV</button></div>
      {refundRows.length === 0 ? <p className="admin-empty">No refund records.</p> : <pre>{JSON.stringify(refundRows, null, 2)}</pre>}
    </section>
    {wallets && <section className="admin-panel"><p className="eyebrow">WALLET REPORT</p><pre>{JSON.stringify(wallets, null, 2)}</pre></section>}
  </>;
}

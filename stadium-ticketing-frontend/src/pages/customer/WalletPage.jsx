import { useEffect, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Clock3, Wallet as WalletIcon } from "lucide-react";
import ErrorState from "../../components/common/ErrorState.jsx";
import LoadingSkeleton from "../../components/common/LoadingSkeleton.jsx";
import PageHeader from "../../components/common/PageHeader.jsx";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { getCustomerWalletSummary, getCustomerWalletTransactions } from "../../services/wallet.js";

function money(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function formatDate(value) {
  if (!value) return "Not supplied";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
}

function transactionSign(transaction) {
  const type = String(transaction.transactionType || "").toUpperCase();
  if (["CREDIT_USED", "EXPIRY"].includes(type) || money(transaction.amount) < 0) return "debit";
  return "credit";
}

export default function WalletPage() {
  const [summary, setSummary] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  usePageTitle("Ticket wallet");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    Promise.all([
        getCustomerWalletSummary({ signal: controller.signal }),
      getCustomerWalletTransactions({ signal: controller.signal }),
    ])
      .then(([wallet, history]) => {
        if (!wallet || money(wallet.availableCredits) == null) throw new Error("The wallet service returned an unexpected balance.");
        if (!Array.isArray(history)) throw new Error("The wallet transaction service returned an unexpected response.");
        if (!controller.signal.aborted) {
          setSummary(wallet);
          setTransactions(history);
        }
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) setError(requestError);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [attempt]);

  if (loading) return <div className="customer-page-wrap"><LoadingSkeleton count={4} variant="detail" label="Loading ticket wallet" /></div>;

  if (error) {
    return (
      <div className="customer-page-wrap">
        <PageHeader eyebrow="CUSTOMER ACCOUNT" title="Ticket wallet" description="Ticket credit is separate from loyalty points." />
        <ErrorState title="We couldn't load your ticket wallet" message={error.message} onRetry={() => setAttempt((value) => value + 1)} />
      </div>
    );
  }

  const available = money(summary.availableCredits) ?? 0;
  const reserved = money(summary.reservedCredits) ?? 0;
  const total = available + reserved;

  return (
    <div className="customer-page-wrap wallet-page">
      <PageHeader eyebrow="TICKET CREDIT" title="Ticket wallet" description="Wallet credit can only be used under backend rollover and booking rules." />

      <section className="wallet-overview" aria-label="Ticket wallet balance">
        <div className="wallet-overview__main">
          <span><WalletIcon size={23} aria-hidden="true" /></span>
          <p>Available credit</p>
          <strong>{available.toLocaleString("en-KE", { style: "currency", currency: "KES" })}</strong>
        </div>
        <dl className="wallet-overview__details">
          <div><dt>Reserved credit</dt><dd>{reserved.toLocaleString("en-KE", { style: "currency", currency: "KES" })}</dd></div>
          <div><dt>Total credit</dt><dd>{total.toLocaleString("en-KE", { style: "currency", currency: "KES" })}</dd></div>
        </dl>
      </section>

      <section className="wallet-policy">
        <p className="customer-eyebrow">ROLLOVER POLICY</p>
        <h2>Use eligible credit on a later event</h2>
        <p>If an unused ticket rolls over to a cheaper eligible event, the difference becomes time-limited wallet credit. If the next eligible event costs more, you pay the difference under backend rollover rules.</p>
        <p>Do not top up or withdraw wallet credit here: those actions are not exposed by the customer backend.</p>
      </section>

      <section className="transaction-panel">
        <div className="transaction-panel__heading">
          <div><p className="customer-eyebrow">WALLET ACTIVITY</p><h2>Transactions</h2></div>
          <span>{transactions.length} record{transactions.length === 1 ? "" : "s"}</span>
        </div>
        {transactions.length === 0 ? (
          <div className="transaction-empty"><Clock3 size={20} /><p>No wallet transactions have been recorded.</p></div>
        ) : (
          <div className="transaction-list">
            {transactions.map((transaction) => {
              const direction = transactionSign(transaction);
              const amount = money(transaction.amount);
              return (
                <article className="transaction-row" key={transaction.transactionId || `${transaction.transactionType}-${transaction.createdAt}`}>
                  <span className={`transaction-row__icon transaction-row__icon--${direction}`}>
                    {direction === "credit" ? <ArrowDownLeft size={18} /> : <ArrowUpRight size={18} />}
                  </span>
                  <div className="transaction-row__main">
                    <strong>{transaction.transactionType || "Transaction"}</strong>
                    <p>{transaction.description || "No description supplied"}</p>
                    {transaction.relatedTicket?.ticketNumber && <small>Ticket {transaction.relatedTicket.ticketNumber}</small>}
                    {transaction.expiresAt && <small>Expires {formatDate(transaction.expiresAt)}</small>}
                  </div>
                  <div className="transaction-row__value">
                    <strong>{amount == null ? "Amount not supplied" : `${direction === "credit" ? "+" : "−"}${Math.abs(amount).toLocaleString("en-KE", { style: "currency", currency: "KES" })}`}</strong>
                    <span>{formatDate(transaction.createdAt)}</span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

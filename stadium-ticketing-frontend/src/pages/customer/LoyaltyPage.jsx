import { useEffect, useState } from "react";
import { Coins, Gift, RotateCcw, TrendingUp } from "lucide-react";
import ErrorState from "../../components/common/ErrorState.jsx";
import LoadingSkeleton from "../../components/common/LoadingSkeleton.jsx";
import PageHeader from "../../components/common/PageHeader.jsx";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import { getCustomerLoyaltySummary } from "../../services/loyalty.js";

function safeNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export default function LoyaltyPage() {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  usePageTitle("Loyalty");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    getCustomerLoyaltySummary({ signal: controller.signal })
      .then((response) => {
        if (!response || safeNumber(response.availablePoints) == null) {
          throw new Error("The loyalty service returned an unexpected response.");
        }
        if (!controller.signal.aborted) setSummary(response);
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) setError(requestError);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [attempt]);

  if (loading) {
    return <div className="customer-page-wrap"><LoadingSkeleton count={4} variant="detail" label="Loading loyalty balance" /></div>;
  }

  if (error) {
    return (
      <div className="customer-page-wrap">
        <PageHeader eyebrow="CUSTOMER ACCOUNT" title="Loyalty" description="Points and redemption balance." />
        <ErrorState title="We couldn't load your loyalty balance" message={error.message} onRetry={() => setAttempt((value) => value + 1)} />
      </div>
    );
  }

  const available = safeNumber(summary.availablePoints) ?? 0;
  const earned = safeNumber(summary.lifetimePointsEarned) ?? 0;
  const redeemed = safeNumber(summary.lifetimePointsRedeemed) ?? 0;

  return (
    <div className="customer-page-wrap loyalty-page">
      <PageHeader
        eyebrow="LOYALTY ACCOUNT"
        title="Your points"
        description="Loyalty points are separate from ticket-wallet credit."
      />

      <section className="loyalty-overview" aria-label="Loyalty balance">
        <div className="loyalty-overview__main">
          <span className="loyalty-overview__icon"><Coins size={24} aria-hidden="true" /></span>
          <p>Available balance</p>
          <strong>{available.toLocaleString()}</strong>
          <span>LOYALTY POINTS</span>
        </div>
        <div className="loyalty-overview__stats">
          <div><TrendingUp size={18} /><span>Lifetime earned</span><strong>{(safeNumber(summary.totalEarnedPoints) ?? earned).toLocaleString()}</strong></div>
          <div><Gift size={18} /><span>Lifetime redeemed</span><strong>{(safeNumber(summary.totalRedeemedPoints) ?? redeemed).toLocaleString()}</strong></div>
          <div><RotateCcw size={18} /><span>Reversed points</span><strong>{(safeNumber(summary.reversedPoints) ?? 0).toLocaleString()}</strong></div>
        </div>
      </section>

      <section className="customer-info-panel">
        <p className="customer-eyebrow">HOW POINTS WORK</p>
        <h2>Backend-controlled earning and redemption</h2>
        <p>
          Earned and redeemed points are applied only through backend booking and payment rules.
          The loyalty API currently exposes the available, lifetime-earned and lifetime-redeemed balances.
        </p>
        <p>
          The current backend does not expose earning rules, redemption value, tier thresholds,
          redemption limits, transaction history, or adjustment history. This page does not guess those values.
        </p>
      </section>
    </div>
  );
}

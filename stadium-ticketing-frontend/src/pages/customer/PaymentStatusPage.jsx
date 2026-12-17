import { useEffect } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import CheckoutProgress from "../../components/checkout/CheckoutProgress.jsx";
import ErrorState from "../../components/common/ErrorState.jsx";
import LoadingSkeleton from "../../components/common/LoadingSkeleton.jsx";
import PaymentCancelled from "../../components/checkout/PaymentCancelled.jsx";
import PaymentFailed from "../../components/checkout/PaymentFailed.jsx";
import PaymentPending from "../../components/checkout/PaymentPending.jsx";
import { usePageTitle } from "../../hooks/usePageTitle.js";
import usePaymentStatus from "../../hooks/usePaymentStatus.js";
import { getPaymentErrorMessage } from "../../utils/checkout.js";

export default function PaymentStatusPage() {
  const { paymentId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { payment, loading, refreshing, error, refresh } = usePaymentStatus(paymentId);
  usePageTitle(payment ? `Payment ${payment.reference}` : "Payment status");

  useEffect(() => {
    if (payment?.status !== "SUCCESSFUL") return;
    navigate(`/customer/payment-success/${payment.id}`, {
      replace: true,
      state: { ...location.state, payment },
    });
  }, [location.state, navigate, payment]);

  if (loading) {
    return (
      <div className="customer-page-wrap checkout-page">
        <LoadingSkeleton count={1} variant="detail" label="Checking payment status" />
      </div>
    );
  }

  if (!payment) {
    return (
      <div className="customer-page-wrap checkout-page">
        <Link className="customer-back-link" to="/customer/matches">Browse matches</Link>
        <ErrorState
          title="Payment status is unavailable"
          message={getPaymentErrorMessage(error)}
          onRetry={refresh}
        />
      </div>
    );
  }

  const reservationId = payment.reservationId;
  return (
    <div className="checkout-page">
      <div className="customer-page-wrap checkout-page__wrap">
        <Link className="customer-back-link" to={`/customer/reservations/${reservationId}`}>
          Back to reservation
        </Link>
        <CheckoutProgress activeStep="payment" />
        {payment.status === "FAILED" ? (
          <PaymentFailed payment={payment} reservationId={reservationId} />
        ) : payment.status === "CANCELLED" ? (
          <PaymentCancelled payment={payment} reservationId={reservationId} />
        ) : (
          <PaymentPending
            payment={payment}
            reservationId={reservationId}
            onRefresh={refresh}
            refreshing={refreshing}
            error={error ? getPaymentErrorMessage(error) : ""}
          />
        )}
      </div>
    </div>
  );
}

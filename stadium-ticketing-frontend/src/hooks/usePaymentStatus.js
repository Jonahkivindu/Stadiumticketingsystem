import { useCallback, useEffect, useRef, useState } from "react";
import { getPaymentStatus } from "../services/payments.js";
import { isValidPaymentResponse } from "../utils/checkout.js";
import { createPaymentStatusPoller } from "../utils/paymentPolling.js";

export default function usePaymentStatus(paymentId) {
  const [payment, setPayment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const pollerRef = useRef(null);

  useEffect(() => {
    setPayment(null);
    setError(null);
    setLoading(true);
    setRefreshing(true);

    if (!/^\d+$/.test(String(paymentId || ""))) {
      setLoading(false);
      setRefreshing(false);
      setError(new Error("This payment link is not valid."));
      return undefined;
    }

    const poller = createPaymentStatusPoller({
      loadStatus: async (signal) => {
        const result = await getPaymentStatus(paymentId, { signal });
        if (!isValidPaymentResponse(result, paymentId)) {
          throw new Error("The payment status service returned an unexpected response.");
        }
        return result;
      },
      onStatus: (result) => {
        setPayment(result);
        setError(null);
        setLoading(false);
        setRefreshing(false);
      },
      onError: (requestError) => {
        setError(requestError);
        setLoading(false);
        setRefreshing(false);
      },
    });
    pollerRef.current = poller;

    return () => {
      poller.stop();
      pollerRef.current = null;
    };
  }, [paymentId, refreshKey]);

  const refresh = useCallback(() => {
    if (!pollerRef.current) {
      setRefreshKey((key) => key + 1);
      return;
    }
    setRefreshing(true);
    setError(null);
    pollerRef.current.refresh();
  }, []);

  return { payment, loading, refreshing, error, refresh };
}

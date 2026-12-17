import { isTerminalPaymentStatus } from "./checkout.js";

export function createPaymentStatusPoller({
  loadStatus,
  onStatus,
  onError,
  intervalMs = 5000,
  retryIntervalMs = 10000,
}) {
  let stopped = false;
  let requesting = false;
  let timeoutId = null;
  let controller = null;

  function stop() {
    stopped = true;
    if (timeoutId != null) clearTimeout(timeoutId);
    controller?.abort();
  }

  function refresh() {
    if (stopped || requesting) return;
    if (timeoutId != null) clearTimeout(timeoutId);
    timeoutId = null;
    controller = new AbortController();
    requesting = true;

    loadStatus(controller.signal)
      .then((payment) => {
        if (stopped) return;
        onStatus(payment);
        if (!isTerminalPaymentStatus(payment?.status)) {
          timeoutId = setTimeout(refresh, intervalMs);
        }
      })
      .catch((error) => {
        if (stopped || controller.signal.aborted) return;
        onError(error);
        if (![401, 403, 404].includes(error?.status)) {
          timeoutId = setTimeout(refresh, retryIntervalMs);
        }
      })
      .finally(() => {
        requesting = false;
        controller = null;
      });
  }

  refresh();
  return { refresh, stop };
}

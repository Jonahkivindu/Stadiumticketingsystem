import { afterEach, describe, expect, it, vi } from "vitest";
import { createPaymentStatusPoller } from "./paymentPolling.js";

afterEach(() => {
  vi.useRealTimers();
});

describe("payment status polling", () => {
  it("stops automatic polling as soon as the backend reports a terminal status", async () => {
    vi.useFakeTimers();
    const loadStatus = vi.fn().mockResolvedValue({ status: "SUCCESSFUL" });
    const onStatus = vi.fn();
    const poller = createPaymentStatusPoller({ loadStatus, onStatus, onError: vi.fn() });

    await Promise.resolve();
    await Promise.resolve();
    expect(onStatus).toHaveBeenCalledWith({ status: "SUCCESSFUL" });

    await vi.advanceTimersByTimeAsync(15000);
    expect(loadStatus).toHaveBeenCalledOnce();
    poller.stop();
  });

  it("aborts an in-flight status request when the poller is stopped", () => {
    let requestSignal;
    const poller = createPaymentStatusPoller({
      loadStatus: (signal) => {
        requestSignal = signal;
        return new Promise(() => {});
      },
      onStatus: vi.fn(),
      onError: vi.fn(),
    });

    poller.stop();
    expect(requestSignal.aborted).toBe(true);
  });
});

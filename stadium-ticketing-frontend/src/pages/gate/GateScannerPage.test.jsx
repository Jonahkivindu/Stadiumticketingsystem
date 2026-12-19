// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const scannerMocks = vi.hoisted(() => ({
  start: vi.fn(),
  stop: vi.fn(),
  clear: vi.fn(),
  onSuccess: null,
  startArgs: null,
  readerId: null,
}));

vi.mock("html5-qrcode", () => ({
  Html5Qrcode: class {
    constructor(readerId) {
      scannerMocks.readerId = readerId;
    }
    start(camera, config, onSuccess) {
      scannerMocks.startArgs = { camera, config };
      scannerMocks.onSuccess = onSuccess;
      return scannerMocks.start();
    }
    stop() { return scannerMocks.stop(); }
    clear() { return scannerMocks.clear(); }
  },
}));

vi.mock("../../services/tickets.js", () => ({
  verifyTicketQr: vi.fn(),
}));
vi.mock("../../services/matches.js", () => ({
  getPublishedMatches: vi.fn(),
}));
vi.mock("../../hooks/usePageTitle.js", () => ({
  usePageTitle: vi.fn(),
}));

import { verifyTicketQr } from "../../services/tickets.js";
import { getPublishedMatches } from "../../services/matches.js";
import GateScannerPage from "./GateScannerPage.jsx";

const ticketResponse = {
  result: "VALID",
  message: "Valid ticket: admit customer",
  ticketNumber: "TKT-22",
  ticketStatus: "USED",
  matchId: 8,
  match: "City Derby",
  customerName: "Private Customer",
  ticketClass: "VVIP",
  stand: "North Stand",
  section: "A",
  row: "Row 3",
  seatNumber: 17,
};

function renderScanner() {
  return render(<MemoryRouter><GateScannerPage /></MemoryRouter>);
}

async function selectScheduledMatch() {
  const select = await screen.findByLabelText("Match to verify against");
  await waitFor(() => expect(select.querySelector('option[value="8"]')).not.toBeNull());
  fireEvent.change(select, { target: { value: "8" } });
  return select;
}

async function startScanning() {
  await selectScheduledMatch();
  fireEvent.click(screen.getByRole("button", { name: /Start Scanning/i }));
  await screen.findByText("Camera active · rear camera");
}

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  window.isSecureContext = true;
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia: vi.fn() },
  });
  scannerMocks.start.mockResolvedValue(undefined);
  scannerMocks.stop.mockResolvedValue(undefined);
  scannerMocks.clear.mockResolvedValue(undefined);
  scannerMocks.onSuccess = null;
  scannerMocks.startArgs = null;
  scannerMocks.readerId = null;
  getPublishedMatches.mockResolvedValue([
    { id: 8, title: "City Derby", matchStatus: "SCHEDULED", kickoffAt: "2026-12-19T15:00:00Z" },
    { id: 9, title: "Cancelled fixture", matchStatus: "CANCELLED", kickoffAt: "2026-12-20T15:00:00Z" },
  ]);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Gate QR Scanner", () => {
  it("uses the rear camera and a responsive QR box, then displays actual verification details", async () => {
    verifyTicketQr.mockResolvedValue(ticketResponse);
    renderScanner();
    await startScanning();

    expect(scannerMocks.readerId).toBe("gate-qr-reader");
    expect(scannerMocks.startArgs.camera).toEqual({ facingMode: "environment" });
    expect(scannerMocks.startArgs.config.aspectRatio).toBeCloseTo(4 / 3);
    expect(scannerMocks.startArgs.config.qrbox(320, 240)).toEqual({ width: 172, height: 172 });

    scannerMocks.onSuccess("raw-qr-payload");
    expect(await screen.findByText("ENTRY ACCEPTED")).toBeTruthy();
    expect(await screen.findByText("TKT-22")).toBeTruthy();
    expect(screen.getByText("City Derby")).toBeTruthy();
    expect(screen.getByText("VVIP")).toBeTruthy();
    expect(screen.getByText("North Stand · A · Row 3 · 17")).toBeTruthy();
    expect(screen.getByText("USED")).toBeTruthy();
    expect(screen.queryByText("Private Customer")).toBeNull();
    expect(screen.queryByText("raw-qr-payload")).toBeNull();
    expect(verifyTicketQr).toHaveBeenCalledWith({
      qrToken: "raw-qr-payload",
      matchId: 8,
      deviceReference: null,
    }, expect.objectContaining({ signal: expect.any(AbortSignal) }));
    await waitFor(() => expect(scannerMocks.stop).toHaveBeenCalledTimes(1));
  });

  it.each([
    ["ALREADY_USED", "DUPLICATE — ALREADY USED"],
    ["CANCELLED", "CANCELLED"],
    ["INVALID_TICKET", "INVALID TICKET"],
    ["WRONG_MATCH", "WRONG MATCH"],
  ])("renders backend result %s as a non-accepted outcome", async (status, heading) => {
    verifyTicketQr.mockResolvedValue({ result: status, message: `${status} response` });
    renderScanner();
    await startScanning();
    scannerMocks.onSuccess("qr-payload");

    expect(await screen.findByText(heading)).toBeTruthy();
    expect(screen.queryByText("ENTRY ACCEPTED")).toBeNull();
    expect(screen.getByText(status === "ALREADY_USED" ? /Do not admit this ticket again/ : /Do not admit the guest/)).toBeTruthy();
  });

  it("prevents duplicate simultaneous verification and does not retry after an uncertain error", async () => {
    verifyTicketQr.mockRejectedValueOnce(new Error("Network Error"));
    renderScanner();
    await startScanning();

    scannerMocks.onSuccess("same-qr-payload");
    scannerMocks.onSuccess("same-qr-payload");
    expect(await screen.findByText("RESULT UNCONFIRMED")).toBeTruthy();
    scannerMocks.onSuccess("same-qr-payload");

    await waitFor(() => expect(verifyTicketQr).toHaveBeenCalledTimes(1));
    expect(screen.getByText(/Check Scan History before attempting this same ticket again/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Check Scan History" }).getAttribute("href")).toBe("/gate/scan-history");
  });

  it("requires a match before starting and excludes matches the backend would reject for lifecycle", async () => {
    renderScanner();
    const startButton = await screen.findByRole("button", { name: /Start Scanning/i });
    expect(startButton.disabled).toBe(true);

    const matchSelect = await screen.findByLabelText("Match to verify against");
    expect(matchSelect.querySelector('option[value="9"]')).toBeNull();
  });

  it("reports camera permission denial and allows a new explicit start attempt", async () => {
    scannerMocks.start.mockRejectedValueOnce(Object.assign(new Error("denied"), { name: "NotAllowedError" }));
    renderScanner();
    await selectScheduledMatch();
    fireEvent.click(screen.getByRole("button", { name: /Start Scanning/i }));

    expect(await screen.findByText(/Camera permission was denied/)).toBeTruthy();
    expect(verifyTicketQr).not.toHaveBeenCalled();
  });

  it("handles insecure origins and unsupported camera APIs without creating a scanner", async () => {
    window.isSecureContext = false;
    renderScanner();
    await selectScheduledMatch();
    fireEvent.click(screen.getByRole("button", { name: /Start Scanning/i }));

    expect((await screen.findAllByText(/requires HTTPS or localhost/)).length).toBeGreaterThan(0);
    expect(scannerMocks.start).not.toHaveBeenCalled();
  });

  it("reports an unavailable camera API", async () => {
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: undefined });
    renderScanner();
    await selectScheduledMatch();
    fireEvent.click(screen.getByRole("button", { name: /Start Scanning/i }));

    expect(await screen.findByText(/does not support camera access/)).toBeTruthy();
  });

  it("stops and clears the camera when the attendant presses Stop Scanning", async () => {
    renderScanner();
    await startScanning();
    fireEvent.click(screen.getByRole("button", { name: "Stop Scanning" }));

    await screen.findByText("Camera inactive");
    expect(scannerMocks.stop).toHaveBeenCalledTimes(1);
    expect(scannerMocks.clear).toHaveBeenCalledTimes(1);
    expect(verifyTicketQr).not.toHaveBeenCalled();
  });

  it("cleans up an active camera and aborts in-flight verification when unmounted", async () => {
    let rejectVerification;
    verifyTicketQr.mockImplementation((_request, { signal }) => new Promise((_resolve, reject) => {
      rejectVerification = reject;
      signal.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { code: "ERR_CANCELED" })));
    }));
    const view = renderScanner();
    await startScanning();
    scannerMocks.onSuccess("qr-payload");
    await waitFor(() => expect(verifyTicketQr).toHaveBeenCalledTimes(1));

    const requestSignal = verifyTicketQr.mock.calls[0][1].signal;
    view.unmount();
    await waitFor(() => expect(scannerMocks.stop).toHaveBeenCalled());
    expect(requestSignal.aborted).toBe(true);
    rejectVerification?.(new Error("late response"));
  });
});

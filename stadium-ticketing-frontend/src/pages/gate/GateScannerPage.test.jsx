// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const scannerMocks = vi.hoisted(() => ({
  start: vi.fn(),
  stop: vi.fn(),
  clear: vi.fn(),
  onSuccess: null,
}));

vi.mock("html5-qrcode", () => ({
  Html5Qrcode: class {
    start(_camera, _config, onSuccess) {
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

beforeEach(() => {
  sessionStorage.clear();
  window.isSecureContext = true;
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia: vi.fn() },
  });
  scannerMocks.start.mockResolvedValue(undefined);
  scannerMocks.stop.mockResolvedValue(undefined);
  scannerMocks.clear.mockResolvedValue(undefined);
  getPublishedMatches.mockResolvedValue([{ id: 8, title: "City Derby" }]);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

async function selectMatch() {
  const select = await screen.findByLabelText("Current match");
  fireEvent.change(select, { target: { value: "8" } });
}

describe("gate scanner", () => {
  it("starts the camera explicitly and verifies a decoded QR payload", async () => {
    verifyTicketQr.mockResolvedValue({
      result: "VALID",
      message: "Ticket accepted. Entry permitted.",
      ticketReference: "TKT-22",
    });
    render(<MemoryRouter><GateScannerPage /></MemoryRouter>);
    await selectMatch();
    fireEvent.click(screen.getByRole("button", { name: /start scanning/i }));
    await screen.findByRole("button", { name: /stop camera/i });
    scannerMocks.onSuccess("raw-qr-payload");

    expect(await screen.findByText("ENTRY ACCEPTED")).toBeTruthy();
    expect(verifyTicketQr).toHaveBeenCalledWith({
      qrToken: "raw-qr-payload",
      matchId: 8,
      deviceReference: null,
    }, expect.objectContaining({ signal: expect.any(AbortSignal) }));
  });

  it("prevents duplicate submission while verification is in progress", async () => {
    let resolveVerification;
    verifyTicketQr.mockImplementation(() => new Promise((resolve) => { resolveVerification = resolve; }));
    render(<MemoryRouter><GateScannerPage /></MemoryRouter>);
    await selectMatch();
    fireEvent.click(screen.getByRole("button", { name: /start scanning/i }));
    await screen.findByRole("button", { name: /stop camera/i });

    scannerMocks.onSuccess("same-payload");
    scannerMocks.onSuccess("same-payload");
    await waitFor(() => expect(verifyTicketQr).toHaveBeenCalledTimes(1));
    resolveVerification({ result: "ALREADY_USED", message: "Ticket has already been used", ticketNumber: "TKT-22" });
    expect(await screen.findByText("ALREADY USED")).toBeTruthy();
  });

  it("shows duplicate backend rejection without treating it as accepted", async () => {
    verifyTicketQr.mockResolvedValue({
      result: "ALREADY_USED",
      message: "Ticket has already been used",
      ticketReference: "TKT-22",
    });
    render(<MemoryRouter><GateScannerPage /></MemoryRouter>);
    await selectMatch();
    fireEvent.click(screen.getByRole("button", { name: /start scanning/i }));
    await screen.findByRole("button", { name: /stop camera/i });
    scannerMocks.onSuccess("qr-payload");

    expect(await screen.findByText("ALREADY USED")).toBeTruthy();
    expect(screen.queryByText("ENTRY ACCEPTED")).toBeNull();
  });

  it("shows camera permission denial clearly", async () => {
    scannerMocks.start.mockRejectedValue(Object.assign(new Error("denied"), { name: "NotAllowedError" }));
    render(<MemoryRouter><GateScannerPage /></MemoryRouter>);
    await selectMatch();
    fireEvent.click(screen.getByRole("button", { name: /start scanning/i }));

    expect(await screen.findByText(/Camera permission was denied/i)).toBeTruthy();
  });

  it("stops and clears the camera", async () => {
    render(<MemoryRouter><GateScannerPage /></MemoryRouter>);
    await selectMatch();
    fireEvent.click(screen.getByRole("button", { name: /start scanning/i }));
    fireEvent.click(await screen.findByRole("button", { name: /stop camera/i }));

    await waitFor(() => expect(scannerMocks.stop).toHaveBeenCalled());
    expect(scannerMocks.clear).toHaveBeenCalled();
  });
});

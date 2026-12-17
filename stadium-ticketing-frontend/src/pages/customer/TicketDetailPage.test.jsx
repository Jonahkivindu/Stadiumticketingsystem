// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

vi.mock("qrcode.react", () => ({
  QRCodeSVG: ({ value }) => <output data-testid="qr-payload">{value}</output>,
}));
vi.mock("../../services/tickets.js", () => ({
  getTicket: vi.fn(),
}));
vi.mock("../../services/ticketDownloads.js", () => ({
  downloadTicketPdf: vi.fn(),
}));
vi.mock("../../utils/fileDownloads.js", () => ({
  triggerBlobDownload: vi.fn(),
}));
vi.mock("../../hooks/usePageTitle.js", () => ({
  usePageTitle: vi.fn(),
}));

import { getTicket } from "../../services/tickets.js";
import { downloadTicketPdf } from "../../services/ticketDownloads.js";
import { triggerBlobDownload } from "../../utils/fileDownloads.js";
import TicketDetailPage from "./TicketDetailPage.jsx";

const ticket = {
  id: 22,
  ticketNumber: "TKT-22-2026",
  matchId: 8,
  matchTitle: "City Derby",
  kickoffAt: "2026-12-10T18:00:00Z",
  stadium: "National Stadium",
  ticketClass: "WEST",
  status: "VALID",
  seatCode: "W-14",
  finalPrice: "1500.00",
  qrToken: "qr-from-backend",
};

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/customer/tickets/22"]}>
      <Routes>
        <Route path="/customer/tickets/:ticketId" element={<TicketDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("customer ticket detail", () => {
  it("shows a QR only from the backend ticket payload", async () => {
    getTicket.mockResolvedValue(ticket);
    renderPage();

    expect(await screen.findByText("City Derby")).toBeTruthy();
    expect(screen.getByTestId("qr-payload").textContent).toBe("qr-from-backend");
  });

  it("shows the QR unavailable state when the backend has no QR data", async () => {
    getTicket.mockResolvedValue({ ...ticket, qrToken: null });
    renderPage();

    expect(await screen.findByText("QR code unavailable")).toBeTruthy();
    expect(screen.getByText(/no code has been generated/i)).toBeTruthy();
  });

  it("downloads the backend PDF with its supplied filename", async () => {
    const blob = new Blob(["pdf"], { type: "application/pdf" });
    getTicket.mockResolvedValue(ticket);
    downloadTicketPdf.mockResolvedValue({ blob, filename: "ticket-TKT-22-2026.pdf" });
    renderPage();

    fireEvent.click(await screen.findByRole("button", { name: /download official pdf/i }));

    expect(downloadTicketPdf).toHaveBeenCalledWith(22);
    await waitFor(() => {
      expect(triggerBlobDownload).toHaveBeenCalledWith(blob, "ticket-TKT-22-2026.pdf");
    });
  });

  it("reports PDF download failures without creating a file", async () => {
    getTicket.mockResolvedValue(ticket);
    downloadTicketPdf.mockRejectedValue(Object.assign(new Error("Ticket PDF is unavailable"), { status: 410 }));
    renderPage();

    fireEvent.click(await screen.findByRole("button", { name: /download official pdf/i }));

    expect((await screen.findByRole("alert")).textContent).toContain("The ticket PDF is no longer available.");
    expect(triggerBlobDownload).not.toHaveBeenCalled();
  });
});

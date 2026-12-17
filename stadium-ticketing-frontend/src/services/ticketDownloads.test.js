import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./api.js", () => ({
  ApiError: class ApiError extends Error {
    constructor(message, options = {}) {
      super(message);
      this.name = "ApiError";
      Object.assign(this, options);
    }
  },
  apiClient: {
    get: vi.fn(),
  },
}));

import { apiClient } from "./api.js";
import { downloadTicketPdf } from "./ticketDownloads.js";

afterEach(() => vi.clearAllMocks());

describe("ticket PDF download service", () => {
  it("requests the authenticated ticket PDF endpoint as a blob and reads its filename", async () => {
    const blob = new Blob(["pdf"], { type: "application/pdf" });
    apiClient.get.mockResolvedValue({
      status: 200,
      data: blob,
      headers: {
        "content-type": "application/pdf",
        "content-disposition": 'attachment; filename="ticket-TKT-22.pdf"',
      },
    });

    await expect(downloadTicketPdf(22)).resolves.toEqual({
      blob,
      filename: "ticket-TKT-22.pdf",
      contentType: "application/pdf",
    });
    expect(apiClient.get).toHaveBeenCalledWith("/tickets/22/download", {
      headers: { Accept: "application/pdf" },
      responseType: "blob",
    });
  });

  it("rejects a non-PDF response instead of saving it with a PDF extension", async () => {
    apiClient.get.mockResolvedValue({
      status: 200,
      data: new Blob(['{"message":"not a PDF"}'], { type: "application/json" }),
      headers: { "content-type": "application/json" },
    });

    await expect(downloadTicketPdf(22)).rejects.toMatchObject({
      code: "INVALID_PDF_RESPONSE",
      message: "The ticket download did not return a PDF.",
    });
  });
});

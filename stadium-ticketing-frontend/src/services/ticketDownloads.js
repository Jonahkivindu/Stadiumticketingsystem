import { ApiError, apiClient } from "./api.js";

export async function downloadTicketPdf(ticketId) {
  const response = await apiClient.get(`/tickets/${encodeURIComponent(ticketId)}/download`, {
    headers: { Accept: "application/pdf" },
    responseType: "blob",
  });

  const contentType = String(response.headers["content-type"] || "")
    .split(";")[0]
    .trim()
    .toLowerCase();
  if (contentType !== "application/pdf") {
    throw new ApiError("The ticket download did not return a PDF.", {
      status: response.status,
      code: "INVALID_PDF_RESPONSE",
    });
  }

  const disposition = response.headers["content-disposition"] || "";
  const filenameMatch = disposition.match(/filename="([^"]+)"/i);
  const filename = filenameMatch?.[1]
    ?.replace(/[\\/:*?"<>|]/g, "_")
    .replace(/[\u0000-\u001f]/g, "")
    .trim() || null;

  return { blob: response.data, filename, contentType };
}

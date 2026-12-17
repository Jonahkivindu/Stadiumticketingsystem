package com.stadium_ticketing.service;

import com.stadium_ticketing.entity.Ticket;
import com.stadium_ticketing.dto.response.TicketResponse;
import com.stadium_ticketing.repository.TicketRepository;
import com.stadium_ticketing.security.SecurityUser;
import com.stadium_ticketing.util.QrCodeService;
import com.lowagie.text.*;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfWriter;
import com.google.zxing.client.j2se.MatrixToImageWriter;
import com.google.zxing.common.BitMatrix;
import com.google.zxing.BarcodeFormat;
import com.google.zxing.MultiFormatWriter;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.io.ByteArrayOutputStream;
import java.util.List;

@Service
public class TicketService {
    private final TicketRepository tickets;
    private final QrCodeService qrCodes;

    public TicketService(TicketRepository tickets, QrCodeService qrCodes) {
        this.tickets = tickets;
        this.qrCodes = qrCodes;
    }

    @Transactional(readOnly = true)
    public List<TicketResponse> mine(SecurityUser principal) {
        return tickets.findByCustomerIdOrderByIssuedAtDesc(principal.user().getId())
                .stream().map(this::response).toList();
    }

    @Transactional(readOnly = true)
    public TicketResponse getResponse(SecurityUser principal, Long id) {
        return response(getOwned(principal, id));
    }

    private TicketResponse response(Ticket ticket) {
        return TicketResponse.from(ticket, qrCodes.decryptToken(ticket.getQrTokenEncrypted()));
    }

    @Transactional(readOnly = true)
    public Ticket getOwned(SecurityUser principal, Long id) {
        Ticket ticket = tickets.findById(id).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "TICKET_NOT_FOUND"));
        if (!ticket.getCustomer().getId().equals(principal.user().getId())
                && principal.getAuthorities().stream().noneMatch(a ->
                a.getAuthority().equals("ROLE_SUPER_ADMIN"))) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "NOT_AUTHORIZED");
        }
        return ticket;
    }

    @Transactional(readOnly = true)
    public byte[] downloadPdf(SecurityUser principal, Long id) {
        Ticket ticket = getOwned(principal, id);
        try {
            ByteArrayOutputStream output = new ByteArrayOutputStream();
            Document document = new Document(PageSize.A4);
            PdfWriter.getInstance(document, output);
            document.open();

            Font title = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 18);
            document.add(new Paragraph(ticket.getMatch().getStadium().getName(), title));
            document.add(new Paragraph(ticket.getMatchTitleSnapshot() == null
                    ? ticket.getMatch().getTitle() : ticket.getMatchTitleSnapshot()));
            document.add(new Paragraph("Ticket: " + ticket.getTicketNumber()));
            document.add(new Paragraph("Status: " + ticket.getStatus()));
            document.add(new Paragraph("Kickoff: " + ticket.getMatch().getKickoffAt()));

            PdfPTable details = new PdfPTable(2);
            details.setWidthPercentage(100);
            details.addCell(new PdfPCell(new Phrase("Ticket class")));
            details.addCell(ticket.getTicketClass().getName());
            details.addCell(new PdfPCell(new Phrase("Seat code")));
            details.addCell(ticket.getSeatCodeSnapshot() == null
                    ? ticket.getSeat().getSeatCode() : ticket.getSeatCodeSnapshot());
            details.addCell(new PdfPCell(new Phrase("Stand")));
            details.addCell(ticket.getStandNameSnapshot() == null
                    ? ticket.getSeat().getRow().getSection().getStand().getName()
                    : ticket.getStandNameSnapshot());
            details.addCell(new PdfPCell(new Phrase("Section")));
            details.addCell(ticket.getSectionNameSnapshot() == null
                    ? ticket.getSeat().getRow().getSection().getName()
                    : ticket.getSectionNameSnapshot());
            details.addCell(new PdfPCell(new Phrase("Row and seat")));
            String rowLabel = ticket.getRowLabelSnapshot() == null
                    ? ticket.getSeat().getRow().getRowLabel() : ticket.getRowLabelSnapshot();
            Integer seatNumber = ticket.getSeatNumberSnapshot() == null
                    ? ticket.getSeat().getSeatNumber() : ticket.getSeatNumberSnapshot();
            details.addCell(rowLabel + " - " + seatNumber);
            details.addCell(new PdfPCell(new Phrase("Original price")));
            details.addCell("KES " + ticket.getOriginalPrice());
            details.addCell(new PdfPCell(new Phrase("Discount")));
            details.addCell((ticket.getDiscountNameSnapshot() == null ? "" : ticket.getDiscountNameSnapshot() + " - ")
                    + "KES " + ticket.getDiscountAmount());
            details.addCell(new PdfPCell(new Phrase("Final price")));
            details.addCell("KES " + ticket.getFinalPrice());
            details.addCell(new PdfPCell(new Phrase("Customer")));
            details.addCell(ticket.getCustomer().getFullName());
            document.add(details);

            String token = qrCodes.decryptToken(ticket.getQrTokenEncrypted());
            BitMatrix matrix = new MultiFormatWriter().encode(
                    token, BarcodeFormat.QR_CODE, 180, 180);
            java.awt.image.BufferedImage image = MatrixToImageWriter.toBufferedImage(matrix);
            com.lowagie.text.Image qrImage = com.lowagie.text.Image.getInstance(
                    image, null);
            qrImage.scaleToFit(180, 180);
            document.add(qrImage);
            document.add(new Paragraph("Admission instructions: present this ticket to a gate attendant."));
            document.close();
            return output.toByteArray();
        } catch (Exception exception) {
            throw new IllegalStateException("Unable to generate ticket PDF", exception);
        }
    }
}

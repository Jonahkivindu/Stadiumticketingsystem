package com.stadium_ticketing.util;

import org.junit.jupiter.api.Test;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class QrCodeServiceTests {
    private static final String JWT_SECRET =
            "dGVzdC1vbmx5LXN0YWRpdW0tdGlja2V0aW5nLXNlY3JldC1rZXktMzItYnl0ZXM=";
    private static final String QR_KEY =
            Base64.getEncoder().encodeToString("dedicated-qr-encryption-key-32!!".getBytes(StandardCharsets.UTF_8));

    @Test
    void newCiphertextUsesVersionedDedicatedKey() {
        QrCodeService service = new QrCodeService(QR_KEY, JWT_SECRET);

        String encrypted = service.encryptToken("opaque-ticket-token");

        assertTrue(encrypted.startsWith("v2."));
        assertEquals("opaque-ticket-token", service.decryptToken(encrypted));
    }

    @Test
    void decryptsExistingUnversionedCiphertextWithLegacyJwtDerivedKey() throws Exception {
        QrCodeService service = new QrCodeService(QR_KEY, JWT_SECRET);
        String encrypted = encryptLegacy("legacy-ticket-token", JWT_SECRET);

        assertEquals("legacy-ticket-token", service.decryptToken(encrypted));
    }

    @Test
    void versionedCiphertextRequiresTheDedicatedQrKey() {
        QrCodeService writer = new QrCodeService(QR_KEY, JWT_SECRET);
        QrCodeService readerWithDifferentQrKey = new QrCodeService(
                Base64.getEncoder().encodeToString(new byte[32]), JWT_SECRET);
        String encrypted = writer.encryptToken("opaque-ticket-token");

        assertThrows(IllegalStateException.class, () -> readerWithDifferentQrKey.decryptToken(encrypted));
    }

    private String encryptLegacy(String token, String jwtSecret) throws Exception {
        byte[] jwtKeyMaterial = Base64.getDecoder().decode(jwtSecret);
        byte[] key = MessageDigest.getInstance("SHA-256").digest(jwtKeyMaterial);
        byte[] nonce = new byte[12];
        new SecureRandom().nextBytes(nonce);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, nonce));
        byte[] ciphertext = cipher.doFinal(token.getBytes(StandardCharsets.UTF_8));
        byte[] result = new byte[nonce.length + ciphertext.length];
        System.arraycopy(nonce, 0, result, 0, nonce.length);
        System.arraycopy(ciphertext, 0, result, nonce.length, ciphertext.length);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(result);
    }
}

package com.stadium_ticketing.util;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.MultiFormatWriter;
import com.google.zxing.client.j2se.MatrixToImageWriter;
import com.google.zxing.common.BitMatrix;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Arrays;
import java.util.Base64;

@Service
public class QrCodeService {
    private static final String VERSION_PREFIX = "v2.";
    private final SecureRandom secureRandom = new SecureRandom();
    private final SecretKeySpec encryptionKey;
    private final SecretKeySpec legacyEncryptionKey;

    public QrCodeService(@Value("${app.qr.encryption-key}") String encryptionSecret,
                         @Value("${app.qr.legacy-jwt-secret:${app.jwt.secret}}") String legacyJwtSecret) {
        try {
            byte[] key = Base64.getDecoder().decode(encryptionSecret);
            if (key.length != 32) {
                throw new IllegalArgumentException("QR_ENCRYPTION_KEY must decode to exactly 32 bytes");
            }
            this.encryptionKey = new SecretKeySpec(key, "AES");
            byte[] legacyKeyMaterial = Base64.getDecoder().decode(legacyJwtSecret);
            this.legacyEncryptionKey = new SecretKeySpec(
                    MessageDigest.getInstance("SHA-256").digest(legacyKeyMaterial), "AES");
        } catch (Exception exception) {
            throw new IllegalArgumentException("QR encryption and legacy key configuration must be valid Base64",
                    exception);
        }
    }

    public String createOpaqueToken() {
        byte[] bytes = new byte[32];
        secureRandom.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    public String hashToken(String token) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(token.getBytes(StandardCharsets.UTF_8));
            return Base64.getEncoder().encodeToString(digest);
        } catch (Exception exception) {
            throw new IllegalStateException("Unable to hash QR token", exception);
        }
    }

    public String encryptToken(String token) {
        try {
            byte[] nonce = new byte[12];
            secureRandom.nextBytes(nonce);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, encryptionKey, new GCMParameterSpec(128, nonce));
            byte[] ciphertext = cipher.doFinal(token.getBytes(StandardCharsets.UTF_8));
            byte[] result = new byte[nonce.length + ciphertext.length];
            System.arraycopy(nonce, 0, result, 0, nonce.length);
            System.arraycopy(ciphertext, 0, result, nonce.length, ciphertext.length);
            return VERSION_PREFIX + Base64.getUrlEncoder().withoutPadding().encodeToString(result);
        } catch (Exception exception) {
            throw new IllegalStateException("Unable to encrypt QR token", exception);
        }
    }

    public String decryptToken(String encryptedToken) {
        try {
            boolean versioned = encryptedToken.startsWith(VERSION_PREFIX);
            if (!versioned && encryptedToken.contains(".")) {
                throw new IllegalArgumentException("Unsupported encrypted QR token version");
            }
            String encodedData = versioned
                    ? encryptedToken.substring(VERSION_PREFIX.length())
                    : encryptedToken;
            byte[] data = Base64.getUrlDecoder().decode(encodedData);
            if (data.length <= 12) {
                throw new IllegalArgumentException("Invalid encrypted QR token");
            }
            byte[] nonce = Arrays.copyOfRange(data, 0, 12);
            byte[] ciphertext = Arrays.copyOfRange(data, 12, data.length);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, versioned ? encryptionKey : legacyEncryptionKey,
                    new GCMParameterSpec(128, nonce));
            return new String(cipher.doFinal(ciphertext), StandardCharsets.UTF_8);
        } catch (Exception exception) {
            throw new IllegalStateException("Unable to decrypt QR token", exception);
        }
    }

    public byte[] generatePng(String token, int width, int height) {
        try {
            BitMatrix matrix = new MultiFormatWriter().encode(token, BarcodeFormat.QR_CODE, width, height);
            ByteArrayOutputStream output = new ByteArrayOutputStream();
            MatrixToImageWriter.writeToStream(matrix, "PNG", output);
            return output.toByteArray();
        } catch (Exception exception) {
            throw new IllegalStateException("Unable to generate QR code", exception);
        }
    }
}

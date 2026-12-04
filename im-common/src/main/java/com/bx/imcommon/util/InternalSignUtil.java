package com.bx.imcommon.util;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;

/**
 * 内部服务间调用的 HMAC-SHA256 签名工具
 * 签名串: {serviceId}\n{timestamp}\n{METHOD}\n{pathWithQuery}\n{sha256hex(body)}
 */
public final class InternalSignUtil {

    public static final String HEADER_SERVICE_ID = "X-Service-Id";
    public static final String HEADER_TIMESTAMP = "X-Timestamp";
    public static final String HEADER_SIGNATURE = "X-Signature";

    public static final long WINDOW_MILLIS = 300000L;

    private static final String HMAC_ALGORITHM = "HmacSHA256";
    private static final char[] HEX = "0123456789abcdef".toCharArray();

    private InternalSignUtil() {
    }

    public static String sha256Hex(byte[] body) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            return toHex(digest.digest(body == null ? new byte[0] : body));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    public static String sign(String secret, String serviceId, long timestampMillis, String method,
        String pathWithQuery, byte[] body) {
        String payload = String.join("\n", serviceId, String.valueOf(timestampMillis), method, pathWithQuery,
            sha256Hex(body));
        try {
            Mac mac = Mac.getInstance(HMAC_ALGORITHM);
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), HMAC_ALGORITHM));
            return toHex(mac.doFinal(payload.getBytes(StandardCharsets.UTF_8)));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    public static boolean verify(String secret, String serviceId, long timestampMillis, String method,
        String pathWithQuery, byte[] body, String signature, long nowMillis) {
        if (signature == null || Math.abs(nowMillis - timestampMillis) > WINDOW_MILLIS) {
            return false;
        }
        String expected = sign(secret, serviceId, timestampMillis, method, pathWithQuery, body);
        return MessageDigest.isEqual(expected.getBytes(StandardCharsets.UTF_8),
            signature.getBytes(StandardCharsets.UTF_8));
    }

    private static String toHex(byte[] bytes) {
        char[] chars = new char[bytes.length * 2];
        for (int i = 0; i < bytes.length; i++) {
            chars[i * 2] = HEX[(bytes[i] >> 4) & 0xF];
            chars[i * 2 + 1] = HEX[bytes[i] & 0xF];
        }
        return new String(chars);
    }
}

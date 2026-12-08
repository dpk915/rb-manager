package com.rbmanager.security;

import com.rbmanager.model.AppUser;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;

/**
 * Small signed session tokens: base64url("userId:tokenVersion:expiryMillis") + "." + HMAC-SHA256.
 * Changing a PIN, the role or deactivating a user bumps tokenVersion, which signs that user out everywhere.
 */
@Service
public class TokenService {
    private static final long VALIDITY_MS = 30L * 24 * 60 * 60 * 1000; // 30 days
    private final byte[] secret;

    public TokenService(@Value("${app.secret:}") String configured) {
        if (configured == null || configured.isBlank()) {
            byte[] random = new byte[32];
            new SecureRandom().nextBytes(random);
            this.secret = random; // tokens reset on restart; set APP_SECRET in production
        } else {
            this.secret = configured.getBytes(StandardCharsets.UTF_8);
        }
    }

    public String issue(AppUser u) {
        String payload = u.id + ":" + u.tokenVersion + ":" + (System.currentTimeMillis() + VALIDITY_MS);
        String p = b64(payload.getBytes(StandardCharsets.UTF_8));
        return p + "." + b64(sign(p));
    }

    /** @return {userId, tokenVersion} or null when invalid/expired */
    public long[] verify(String token) {
        if (token == null) return null;
        int dot = token.indexOf('.');
        if (dot <= 0) return null;
        String p = token.substring(0, dot);
        byte[] sig;
        try {
            sig = Base64.getUrlDecoder().decode(token.substring(dot + 1));
        } catch (IllegalArgumentException e) {
            return null;
        }
        if (!MessageDigest.isEqual(sig, sign(p))) return null;
        try {
            String[] parts = new String(Base64.getUrlDecoder().decode(p), StandardCharsets.UTF_8).split(":");
            long userId = Long.parseLong(parts[0]);
            long version = Long.parseLong(parts[1]);
            long expiry = Long.parseLong(parts[2]);
            if (expiry < System.currentTimeMillis()) return null;
            return new long[]{userId, version};
        } catch (RuntimeException e) {
            return null;
        }
    }

    private byte[] sign(String data) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret, "HmacSHA256"));
            return mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private static String b64(byte[] b) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(b);
    }
}

package com.rbmanager.security;

import com.rbmanager.model.AppUser;
import com.rbmanager.repo.AppUserRepo;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

/** Checks the Bearer token on every /api/** call except /api/public/**. */
@Component
public class AuthInterceptor implements HandlerInterceptor {
    public static final String ME = "rb.me";
    private final TokenService tokens;
    private final AppUserRepo users;

    public AuthInterceptor(TokenService tokens, AppUserRepo users) {
        this.tokens = tokens;
        this.users = users;
    }

    @Override
    public boolean preHandle(HttpServletRequest req, HttpServletResponse res, Object handler) throws Exception {
        if ("OPTIONS".equalsIgnoreCase(req.getMethod())) return true;
        String header = req.getHeader("Authorization");
        String token = header != null && header.startsWith("Bearer ") ? header.substring(7).trim() : null;
        long[] claims = tokens.verify(token);
        AppUser user = claims == null ? null : users.findById(claims[0]).orElse(null);
        if (user == null || !user.active || user.tokenVersion != claims[1]) {
            res.setStatus(401);
            res.setContentType("application/json");
            res.getWriter().write("{\"error\":\"Please sign in again.\"}");
            return false;
        }
        req.setAttribute(ME, user);
        return true;
    }
}

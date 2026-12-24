package com.kavin.fitness.security;

import com.kavin.fitness.model.User;
import com.kavin.fitness.repository.UserRepository;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.servlet.HandlerExceptionResolver;

@Component
@RequiredArgsConstructor
public class JwtFilter extends OncePerRequestFilter {

    private final JwtUtil jwtUtil;

    private final UserDetailsServiceImpl userDetailsService;

    private final UserRepository userRepository;

    private final HandlerExceptionResolver handlerExceptionResolver;

    @Override
    protected void doFilterInternal(
            HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {

        UserDetails user;
        try {
            user = findUser(request);
        } catch (RuntimeException e) {
            // Couldn't check who it is (say, the database is down). That's not a 401,
            // which signs people out; GlobalExceptionHandler answers instead.
            handlerExceptionResolver.resolveException(request, response, null, e);
            return;
        }

        if (user != null) {
            UsernamePasswordAuthenticationToken authentication =
                    new UsernamePasswordAuthenticationToken(user, null, user.getAuthorities());
            authentication.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));

            SecurityContextHolder.getContext().setAuthentication(authentication);
        }

        filterChain.doFilter(request, response);
    }

    /** Who the request is from, by API key first, then JWT; null when it doesn't say. */
    private UserDetails findUser(HttpServletRequest request) {
        String apiKey = request.getHeader("X-API-Key");
        if (StringUtils.hasText(apiKey)) {
            Optional<User> user = userRepository.findByApiKey(apiKey);
            if (user.isPresent()) {
                return userDetailsService.loadUserByUsername(user.get().getUsername());
            }
        }

        String token = extractToken(request);
        if (!StringUtils.hasText(token) || !jwtUtil.validateToken(token)) return null;
        try {
            return userDetailsService.loadUserByUsername(jwtUtil.extractUsername(token));
        } catch (UsernameNotFoundException e) {
            // Token outlived its account (deleted); stay unauthenticated so it gets a 401.
            return null;
        }
    }

    public static String extractToken(HttpServletRequest request) {
        // 1. Try httpOnly cookie
        Cookie[] cookies = request.getCookies();
        if (cookies != null) {
            for (Cookie cookie : cookies) {
                if (CookieUtil.COOKIE_NAME.equals(cookie.getName())) {
                    return cookie.getValue();
                }
            }
        }
        // 2. Fall back to Authorization header (for external API consumers)
        String header = request.getHeader("Authorization");
        if (StringUtils.hasText(header) && header.startsWith("Bearer ")) {
            return header.substring(7);
        }
        return null;
    }
}

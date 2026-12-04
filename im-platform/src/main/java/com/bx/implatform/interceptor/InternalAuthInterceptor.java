package com.bx.implatform.interceptor;

import cn.hutool.core.util.StrUtil;
import com.alibaba.fastjson.JSON;
import com.bx.imcommon.util.InternalSignUtil;
import com.bx.implatform.config.props.InternalApiProperties;
import com.bx.implatform.enums.ResultCode;
import com.bx.implatform.filter.CacheHttpServletRequestWrapper;
import com.bx.implatform.result.ResultUtils;
import jakarta.servlet.ServletRequest;
import jakarta.servlet.ServletRequestWrapper;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.jetbrains.annotations.NotNull;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

import java.io.IOException;
import java.nio.charset.StandardCharsets;

@Slf4j
@Component
@RequiredArgsConstructor
public class InternalAuthInterceptor implements HandlerInterceptor {

    private static final String INVALID_SIGNATURE_MESSAGE = "invalid internal signature";

    private final InternalApiProperties properties;

    @Override
    public boolean preHandle(@NotNull HttpServletRequest request, @NotNull HttpServletResponse response,
        @NotNull Object handler) throws IOException {
        if (!isSignatureValid(request)) {
            log.warn("内部接口签名校验失败，url:{}", request.getRequestURI());
            writeUnauthorized(response);
            return false;
        }
        return true;
    }

    private boolean isSignatureValid(HttpServletRequest request) throws IOException {
        String secret = properties.getSecret();
        String serviceId = request.getHeader(InternalSignUtil.HEADER_SERVICE_ID);
        String timestamp = request.getHeader(InternalSignUtil.HEADER_TIMESTAMP);
        String signature = request.getHeader(InternalSignUtil.HEADER_SIGNATURE);
        if (StrUtil.hasBlank(secret, serviceId, timestamp, signature)
            || !properties.getAllowedServiceIds().contains(serviceId)) {
            return false;
        }
        long timestampMillis;
        try {
            timestampMillis = Long.parseLong(timestamp);
        } catch (NumberFormatException e) {
            return false;
        }
        return InternalSignUtil.verify(secret, serviceId, timestampMillis, request.getMethod(),
            pathWithQuery(request), readBody(request), signature, System.currentTimeMillis());
    }

    private String pathWithQuery(HttpServletRequest request) {
        String query = request.getQueryString();
        return query == null ? request.getRequestURI() : request.getRequestURI() + "?" + query;
    }

    private byte[] readBody(HttpServletRequest request) throws IOException {
        ServletRequest current = request;
        while (current instanceof ServletRequestWrapper wrapper) {
            if (current instanceof CacheHttpServletRequestWrapper) {
                break;
            }
            current = wrapper.getRequest();
        }
        return current.getInputStream().readAllBytes();
    }

    private void writeUnauthorized(HttpServletResponse response) throws IOException {
        response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
        response.setContentType("application/json;charset=UTF-8");
        response.getOutputStream().write(JSON
            .toJSONString(ResultUtils.error(ResultCode.INVALID_TOKEN, INVALID_SIGNATURE_MESSAGE))
            .getBytes(StandardCharsets.UTF_8));
    }
}

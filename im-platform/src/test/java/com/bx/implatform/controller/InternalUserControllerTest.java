package com.bx.implatform.controller;

import com.bx.imcommon.util.InternalSignUtil;
import com.bx.implatform.config.props.InternalApiProperties;
import com.bx.implatform.entity.User;
import com.bx.implatform.filter.CacheFilter;
import com.bx.implatform.interceptor.InternalAuthInterceptor;
import com.bx.implatform.service.UserService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.nio.charset.StandardCharsets;
import java.util.List;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class InternalUserControllerTest {

    private static final String SECRET = "test-secret";
    private static final String SERVICE_ID = "bot-platform";

    @RestController
    @RequestMapping("/internal/echo")
    static class EchoController {
        @PostMapping
        String echo(@RequestBody String body) {
            return body;
        }
    }

    private UserService userService;
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        userService = Mockito.mock(UserService.class);
        InternalApiProperties properties = new InternalApiProperties();
        properties.setSecret(SECRET);
        properties.setAllowedServiceIds(List.of(SERVICE_ID));
        mockMvc = MockMvcBuilders.standaloneSetup(new InternalUserController(userService), new EchoController())
            .addInterceptors(new InternalAuthInterceptor(properties))
            .addFilters(new CacheFilter())
            .build();
    }

    private MockHttpServletRequestBuilder signed(MockHttpServletRequestBuilder builder, String serviceId,
        long timestamp, String method, String pathWithQuery, byte[] body) {
        String signature = InternalSignUtil.sign(SECRET, SERVICE_ID, timestamp, method, pathWithQuery, body);
        return builder.header(InternalSignUtil.HEADER_SERVICE_ID, serviceId)
            .header(InternalSignUtil.HEADER_TIMESTAMP, String.valueOf(timestamp))
            .header(InternalSignUtil.HEADER_SIGNATURE, signature);
    }

    private User admin() {
        User user = new User();
        user.setId(42L);
        user.setUserName("admin");
        user.setNickName("管理员");
        user.setHeadImage("http://img/a.png");
        user.setPassword("secret-password-hash");
        user.setType(3);
        user.setIsBanned(false);
        return user;
    }

    @Test
    void returnsUserWhenSignatureValid() throws Exception {
        Mockito.when(userService.getById(42L)).thenReturn(admin());
        mockMvc.perform(signed(get("/internal/users/42"), SERVICE_ID, System.currentTimeMillis(), "GET",
                "/internal/users/42", new byte[0]))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.code").value(200))
            .andExpect(jsonPath("$.data.id").value(42))
            .andExpect(jsonPath("$.data.userName").value("admin"))
            .andExpect(jsonPath("$.data.nickName").value("管理员"))
            .andExpect(jsonPath("$.data.headImage").value("http://img/a.png"))
            .andExpect(jsonPath("$.data.type").value(3))
            .andExpect(jsonPath("$.data.isBanned").value(false))
            .andExpect(jsonPath("$.data.password").doesNotExist());
    }

    @Test
    void signsQueryStringIntoPath() throws Exception {
        Mockito.when(userService.getById(42L)).thenReturn(admin());
        mockMvc.perform(signed(get("/internal/users/42").queryParam("x", "1"), SERVICE_ID,
                System.currentTimeMillis(), "GET", "/internal/users/42?x=1", new byte[0]))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.code").value(200));
    }

    @Test
    void rejectsQueryStringNotCoveredBySignature() throws Exception {
        mockMvc.perform(signed(get("/internal/users/42").queryParam("x", "1"), SERVICE_ID,
                System.currentTimeMillis(), "GET", "/internal/users/42", new byte[0]))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.code").value(401));
    }

    @Test
    void acceptsPostWhenBodyMatchesSignature() throws Exception {
        byte[] body = "{\"a\":1}".getBytes(StandardCharsets.UTF_8);
        mockMvc.perform(signed(post("/internal/echo").contentType(MediaType.APPLICATION_JSON).content(body),
                SERVICE_ID, System.currentTimeMillis(), "POST", "/internal/echo", body))
            .andExpect(status().isOk());
    }

    @Test
    void rejectsPostWhenBodyDiffersFromSignature() throws Exception {
        byte[] body = "{\"a\":1}".getBytes(StandardCharsets.UTF_8);
        byte[] signedBody = "{\"a\":2}".getBytes(StandardCharsets.UTF_8);
        mockMvc.perform(signed(post("/internal/echo").contentType(MediaType.APPLICATION_JSON).content(body),
                SERVICE_ID, System.currentTimeMillis(), "POST", "/internal/echo", signedBody))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.code").value(401));
    }

    @Test
    void rejectsMissingSignature() throws Exception {
        mockMvc.perform(get("/internal/users/42"))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.code").value(401))
            .andExpect(jsonPath("$.message").value("invalid internal signature"));
    }

    @Test
    void rejectsUnknownServiceId() throws Exception {
        mockMvc.perform(signed(get("/internal/users/42"), "other", System.currentTimeMillis(), "GET",
                "/internal/users/42", new byte[0]))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.code").value(401));
    }

    @Test
    void rejectsStaleTimestamp() throws Exception {
        long stale = System.currentTimeMillis() - 10 * 60 * 1000L;
        mockMvc.perform(signed(get("/internal/users/42"), SERVICE_ID, stale, "GET", "/internal/users/42",
                new byte[0]))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.code").value(401));
    }

    @Test
    void rejectsNonNumericTimestamp() throws Exception {
        mockMvc.perform(get("/internal/users/42")
                .header(InternalSignUtil.HEADER_SERVICE_ID, SERVICE_ID)
                .header(InternalSignUtil.HEADER_TIMESTAMP, "abc")
                .header(InternalSignUtil.HEADER_SIGNATURE, "00"))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void returnsNotExistForUnknownUser() throws Exception {
        Mockito.when(userService.getById(7L)).thenReturn(null);
        mockMvc.perform(signed(get("/internal/users/7"), SERVICE_ID, System.currentTimeMillis(), "GET",
                "/internal/users/7", new byte[0]))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.code").value(10005));
    }
}

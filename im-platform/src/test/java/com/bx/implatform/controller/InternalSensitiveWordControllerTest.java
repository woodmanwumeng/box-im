package com.bx.implatform.controller;

import com.bx.imcommon.util.InternalSignUtil;
import com.bx.implatform.config.props.InternalApiProperties;
import com.bx.implatform.filter.CacheFilter;
import com.bx.implatform.interceptor.InternalAuthInterceptor;
import com.bx.implatform.service.SensitiveWordService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.List;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class InternalSensitiveWordControllerTest {

    private static final String SECRET = "test-secret";
    private static final String SERVICE_ID = "bot-platform";
    private static final String PATH = "/internal/sensitive-words";

    private SensitiveWordService sensitiveWordService;
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        sensitiveWordService = Mockito.mock(SensitiveWordService.class);
        InternalApiProperties properties = new InternalApiProperties();
        properties.setSecret(SECRET);
        properties.setAllowedServiceIds(List.of(SERVICE_ID));
        mockMvc = MockMvcBuilders.standaloneSetup(new InternalSensitiveWordController(sensitiveWordService))
            .addInterceptors(new InternalAuthInterceptor(properties))
            .addFilters(new CacheFilter())
            .build();
    }

    @Test
    void returnsEnabledWordsWhenSigned() throws Exception {
        Mockito.when(sensitiveWordService.findAllEnabledWords()).thenReturn(List.of("坏词", "违禁"));
        long timestamp = System.currentTimeMillis();
        String signature = InternalSignUtil.sign(SECRET, SERVICE_ID, timestamp, "GET", PATH, new byte[0]);
        mockMvc.perform(get(PATH)
                .header(InternalSignUtil.HEADER_SERVICE_ID, SERVICE_ID)
                .header(InternalSignUtil.HEADER_TIMESTAMP, String.valueOf(timestamp))
                .header(InternalSignUtil.HEADER_SIGNATURE, signature))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.code").value(200))
            .andExpect(jsonPath("$.data[0]").value("坏词"))
            .andExpect(jsonPath("$.data[1]").value("违禁"));
    }

    @Test
    void rejectsUnsignedRequest() throws Exception {
        mockMvc.perform(get(PATH))
            .andExpect(status().isUnauthorized());
        Mockito.verifyNoInteractions(sensitiveWordService);
    }
}

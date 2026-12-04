package com.bx.implatform.controller;

import com.bx.implatform.exception.GlobalExceptionHandler;
import com.bx.implatform.service.PlatformAdminService;
import com.bx.implatform.session.UserSession;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class AdminControllerTest {

    private PlatformAdminService platformAdminService;
    private MockMvc mockMvc;
    private UserSession session;

    @BeforeEach
    void setUp() {
        platformAdminService = Mockito.mock(PlatformAdminService.class);
        mockMvc = MockMvcBuilders.standaloneSetup(new AdminController(platformAdminService))
            .setControllerAdvice(new GlobalExceptionHandler())
            .build();
        session = new UserSession();
        session.setUserId(1L);
        session.setTerminal(0);
    }

    @Test
    void putWithoutReasonReturnsParameterError() throws Exception {
        mockMvc.perform(put("/admin/users/2/platform-admin").requestAttr("session", session)
                .contentType(MediaType.APPLICATION_JSON).content("{\"enabled\":true}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.code").value(500));

        verify(platformAdminService, never()).setPlatformAdmin(anyLong(), anyLong(), anyBoolean(), anyString());
    }

    @Test
    void putWithBlankReasonReturnsParameterError() throws Exception {
        mockMvc.perform(put("/admin/users/2/platform-admin").requestAttr("session", session)
                .contentType(MediaType.APPLICATION_JSON).content("{\"enabled\":true,\"reason\":\"   \"}"))
            .andExpect(jsonPath("$.code").value(500));

        verify(platformAdminService, never()).setPlatformAdmin(anyLong(), anyLong(), anyBoolean(), anyString());
    }

    @Test
    void putWithOverlongReasonReturnsParameterError() throws Exception {
        String reason = "a".repeat(201);
        mockMvc.perform(put("/admin/users/2/platform-admin").requestAttr("session", session)
                .contentType(MediaType.APPLICATION_JSON).content("{\"enabled\":true,\"reason\":\"" + reason + "\"}"))
            .andExpect(jsonPath("$.code").value(500));

        verify(platformAdminService, never()).setPlatformAdmin(anyLong(), anyLong(), anyBoolean(), anyString());
    }

    @Test
    void putWithoutEnabledReturnsParameterError() throws Exception {
        mockMvc.perform(put("/admin/users/2/platform-admin").requestAttr("session", session)
                .contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"x\"}"))
            .andExpect(jsonPath("$.code").value(500));

        verify(platformAdminService, never()).setPlatformAdmin(anyLong(), anyLong(), anyBoolean(), anyString());
    }

    @Test
    void putCallsServiceOnce() throws Exception {
        mockMvc.perform(put("/admin/users/2/platform-admin").requestAttr("session", session)
                .contentType(MediaType.APPLICATION_JSON).content("{\"enabled\":true,\"reason\":\"需要\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.code").value(200));

        verify(platformAdminService).setPlatformAdmin(1L, 2L, true, "需要");
    }

    @Test
    void getPlatformAdminsUsesSessionUser() throws Exception {
        Mockito.when(platformAdminService.listAdmins(1L)).thenReturn(List.of());

        mockMvc.perform(get("/admin/platform-admins").requestAttr("session", session))
            .andExpect(jsonPath("$.code").value(200));

        verify(platformAdminService).listAdmins(1L);
    }

    @Test
    void opLogsUsesDefaultPaging() throws Exception {
        mockMvc.perform(get("/admin/op-logs").requestAttr("session", session))
            .andExpect(jsonPath("$.code").value(200));

        verify(platformAdminService).listOpLogs(1L, 1, 20);
    }

    @Test
    void opLogsCapsSizeAt100() throws Exception {
        mockMvc.perform(get("/admin/op-logs?size=1000").requestAttr("session", session))
            .andExpect(jsonPath("$.code").value(200));

        verify(platformAdminService).listOpLogs(eqLong(1L), eqInt(1), eqInt(100));
    }

    private static long eqLong(long value) {
        return org.mockito.ArgumentMatchers.eq(value);
    }

    private static int eqInt(int value) {
        return org.mockito.ArgumentMatchers.eq(value);
    }
}

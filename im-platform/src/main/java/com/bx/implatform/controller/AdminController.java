package com.bx.implatform.controller;

import com.bx.implatform.dto.PlatformAdminDTO;
import com.bx.implatform.result.Result;
import com.bx.implatform.result.ResultUtils;
import com.bx.implatform.service.PlatformAdminService;
import com.bx.implatform.session.SessionContext;
import com.bx.implatform.vo.AdminOpLogVO;
import com.bx.implatform.vo.PlatformAdminVO;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@Tag(name = "平台管理")
@RestController
@RequestMapping("/admin")
@RequiredArgsConstructor
public class AdminController {

    private static final int MAX_PAGE_SIZE = 100;

    private final PlatformAdminService platformAdminService;

    @GetMapping("/platform-admins")
    @Operation(summary = "平台管理员列表", description = "仅平台管理员可调用")
    public Result<List<PlatformAdminVO>> listPlatformAdmins() {
        return ResultUtils.success(platformAdminService.listAdmins(SessionContext.getSession().getUserId()));
    }

    @PutMapping("/users/{id}/platform-admin")
    @Operation(summary = "授予或撤销平台管理员", description = "仅平台管理员可调用")
    public Result<Void> setPlatformAdmin(@NotNull @PathVariable("id") Long id,
        @Valid @RequestBody PlatformAdminDTO dto) {
        platformAdminService.setPlatformAdmin(SessionContext.getSession().getUserId(), id, dto.getEnabled(),
            dto.getReason());
        return ResultUtils.success();
    }

    @GetMapping("/op-logs")
    @Operation(summary = "平台管理员操作日志", description = "按时间倒序分页，size 上限 100，仅平台管理员可调用")
    public Result<List<AdminOpLogVO>> listOpLogs(@RequestParam(value = "page", defaultValue = "1") int page,
        @RequestParam(value = "size", defaultValue = "20") int size) {
        return ResultUtils.success(platformAdminService.listOpLogs(SessionContext.getSession().getUserId(),
            Math.max(page, 1), Math.min(Math.max(size, 1), MAX_PAGE_SIZE)));
    }
}

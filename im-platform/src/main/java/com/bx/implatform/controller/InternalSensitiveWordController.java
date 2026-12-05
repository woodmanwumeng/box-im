package com.bx.implatform.controller;

import com.bx.implatform.result.Result;
import com.bx.implatform.result.ResultUtils;
import com.bx.implatform.service.SensitiveWordService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@Tag(name = "内部接口")
@RestController
@RequestMapping("/internal/sensitive-words")
@RequiredArgsConstructor
public class InternalSensitiveWordController {

    private final SensitiveWordService sensitiveWordService;

    @GetMapping
    @Operation(summary = "查询敏感词", description = "供内部服务拉取全部启用的敏感词，需要内部签名")
    public Result<List<String>> findAllEnabled() {
        return ResultUtils.success(sensitiveWordService.findAllEnabledWords());
    }
}

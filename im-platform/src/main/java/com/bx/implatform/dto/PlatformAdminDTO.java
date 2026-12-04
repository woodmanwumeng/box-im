package com.bx.implatform.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
@Schema(description = "平台管理员授予/撤销DTO")
public class PlatformAdminDTO {

    @NotNull(message = "enabled不能为空")
    @Schema(description = "true:授予 false:撤销")
    private Boolean enabled;

    @NotBlank(message = "操作原因不能为空")
    @Size(max = 200, message = "操作原因不能大于200字符")
    @Schema(description = "操作原因")
    private String reason;
}

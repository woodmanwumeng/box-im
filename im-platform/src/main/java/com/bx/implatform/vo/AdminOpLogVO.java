package com.bx.implatform.vo;

import io.swagger.v3.oas.annotations.media.Schema;
import lombok.Data;

import java.util.Date;

@Data
@Schema(description = "平台管理员操作日志VO")
public class AdminOpLogVO {

    @Schema(description = "日志id")
    private Long id;

    @Schema(description = "操作人id，0表示系统")
    private Long operatorId;

    @Schema(description = "操作人名称")
    private String operatorName;

    @Schema(description = "被操作用户id")
    private Long targetUserId;

    @Schema(description = "被操作用户名称")
    private String targetUserName;

    @Schema(description = "操作类型 grant_platform_admin|revoke_platform_admin")
    private String action;

    @Schema(description = "操作原因")
    private String reason;

    @Schema(description = "操作时间")
    private Date createdTime;
}

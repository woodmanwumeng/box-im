package com.bx.implatform.vo;

import io.swagger.v3.oas.annotations.media.Schema;
import lombok.Data;

@Data
@Schema(description = "内部用户信息VO")
public class InternalUserVO {

    @Schema(description = "id")
    private Long id;

    @Schema(description = "用户名")
    private String userName;

    @Schema(description = "用户昵称")
    private String nickName;

    @Schema(description = "头像")
    private String headImage;

    @Schema(description = "账号类型 1:普通用户 2:审核账户 3:平台管理员")
    private Integer type;

    @Schema(description = "账号是否被封禁")
    private Boolean isBanned;
}

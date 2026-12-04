package com.bx.implatform.enums;

import lombok.AllArgsConstructor;

@AllArgsConstructor
public enum UserType {

    NORMAL(1, "普通用户"),
    AUDIT(2, "审核账户"),
    PLATFORM_ADMIN(3, "平台管理员");

    private final Integer code;

    private final String desc;

    public Integer code() {
        return this.code;
    }
}

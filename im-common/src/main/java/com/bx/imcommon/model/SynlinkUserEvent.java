package com.bx.imcommon.model;

import lombok.Data;

/**
 * SynLink 用户事件，供 bot-platform 消费
 */
@Data
public class SynlinkUserEvent {

    public static final String TYPE_ROLE_CHANGED = "role_changed";

    /** 账号被封禁：bot-platform 吊销 WeKnora 会话并禁用对应用户 */
    public static final String TYPE_BANNED = "banned";

    /**
     * 事件类型
     */
    private String type;

    /**
     * 被操作用户id
     */
    private Long userId;

    /**
     * 被操作用户的账号类型
     */
    private Integer userType;

    /**
     * 操作人id
     */
    private Long operatorId;

    /**
     * 事件时间戳(毫秒)
     */
    private Long ts;

}

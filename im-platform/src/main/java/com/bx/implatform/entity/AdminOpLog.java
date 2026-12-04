package com.bx.implatform.entity;

import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

import java.util.Date;

@Data
@TableName("im_admin_op_log")
public class AdminOpLog {

    public static final String ACTION_GRANT_PLATFORM_ADMIN = "grant_platform_admin";
    public static final String ACTION_REVOKE_PLATFORM_ADMIN = "revoke_platform_admin";

    @TableId
    private Long id;

    /**
     * 操作人id，0表示系统
     */
    private Long operatorId;

    /**
     * 被操作用户id
     */
    private Long targetUserId;

    /**
     * 操作类型
     */
    private String action;

    /**
     * 操作原因
     */
    private String reason;

    private Date createdTime;
}

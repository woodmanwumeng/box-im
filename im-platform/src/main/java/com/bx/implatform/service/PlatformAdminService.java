package com.bx.implatform.service;

import com.bx.implatform.vo.AdminOpLogVO;
import com.bx.implatform.vo.PlatformAdminVO;

import java.util.List;

public interface PlatformAdminService {

    /**
     * 查询平台管理员列表
     *
     * @param operatorId 调用者id，必须是平台管理员
     */
    List<PlatformAdminVO> listAdmins(Long operatorId);

    /**
     * 授予或撤销平台管理员
     *
     * @param operatorId   调用者id，必须是平台管理员
     * @param targetUserId 目标用户id
     * @param enabled      true:授予 false:撤销
     * @param reason       操作原因
     */
    void setPlatformAdmin(Long operatorId, Long targetUserId, boolean enabled, String reason);

    /**
     * 分页查询操作日志，按创建时间倒序，size 上限 100
     */
    List<AdminOpLogVO> listOpLogs(Long operatorId, int page, int size);
}

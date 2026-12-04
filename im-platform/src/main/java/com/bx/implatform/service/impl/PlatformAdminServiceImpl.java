package com.bx.implatform.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.bx.imclient.IMClient;
import com.bx.imcommon.model.IMSystemMessage;
import com.bx.implatform.annotation.RedisLock;
import com.bx.implatform.contant.RedisKey;
import com.bx.implatform.entity.AdminOpLog;
import com.bx.implatform.entity.User;
import com.bx.implatform.enums.MessageType;
import com.bx.implatform.enums.ResultCode;
import com.bx.implatform.enums.UserType;
import com.bx.implatform.event.UserEventPublisher;
import com.bx.implatform.exception.GlobalException;
import com.bx.implatform.mapper.AdminOpLogMapper;
import com.bx.implatform.mapper.UserMapper;
import com.bx.implatform.service.PlatformAdminService;
import com.bx.implatform.vo.AdminOpLogVO;
import com.bx.implatform.vo.PlatformAdminVO;
import com.bx.implatform.vo.SystemMessageVO;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class PlatformAdminServiceImpl implements PlatformAdminService {

    private static final int MAX_PAGE_SIZE = 100;
    private static final long SYSTEM_OPERATOR_ID = 0L;
    private static final String SYSTEM_OPERATOR_NAME = "系统";

    private final UserMapper userMapper;
    private final AdminOpLogMapper adminOpLogMapper;
    private final UserEventPublisher userEventPublisher;
    private final IMClient imClient;
    private final TransactionTemplate transactionTemplate;

    @Override
    public List<PlatformAdminVO> listAdmins(Long operatorId) {
        requirePlatformAdmin(operatorId);
        List<User> admins = userMapper.selectList(
            new QueryWrapper<User>().eq("type", UserType.PLATFORM_ADMIN.code()).orderByAsc("id"));
        return admins.stream().map(this::toAdminVO).collect(Collectors.toList());
    }

    @RedisLock(prefixKey = RedisKey.IM_LOCK_PLATFORM_ADMIN)
    @Override
    public void setPlatformAdmin(Long operatorId, Long targetUserId, boolean enabled, String reason) {
        requirePlatformAdmin(operatorId);
        if (Objects.equals(operatorId, targetUserId)) {
            throw new GlobalException("不能修改自己的平台管理员身份");
        }
        User target = userMapper.selectById(targetUserId);
        if (target == null) {
            throw new GlobalException(ResultCode.USER_NOT_EXIST);
        }
        if (UserType.AUDIT.code().equals(target.getType())) {
            throw new GlobalException("审核账号不能设为平台管理员");
        }
        boolean isAdmin = UserType.PLATFORM_ADMIN.code().equals(target.getType());
        if (isAdmin == enabled) {
            return;
        }
        if (!enabled && countPlatformAdmins() <= 1) {
            throw new GlobalException("至少保留 1 名平台管理员");
        }
        Integer newType = enabled ? UserType.PLATFORM_ADMIN.code() : UserType.NORMAL.code();
        String action =
            enabled ? AdminOpLog.ACTION_GRANT_PLATFORM_ADMIN : AdminOpLog.ACTION_REVOKE_PLATFORM_ADMIN;
        transactionTemplate.execute(status -> {
            User update = new User();
            update.setId(targetUserId);
            update.setType(newType);
            userMapper.updateById(update);
            AdminOpLog opLog = new AdminOpLog();
            opLog.setOperatorId(operatorId);
            opLog.setTargetUserId(targetUserId);
            opLog.setAction(action);
            opLog.setReason(reason);
            adminOpLogMapper.insert(opLog);
            return null;
        });
        notifyRoleChanged(targetUserId, newType, operatorId);
    }

    @Override
    public List<AdminOpLogVO> listOpLogs(Long operatorId, int page, int size) {
        requirePlatformAdmin(operatorId);
        int safePage = Math.max(page, 1);
        int safeSize = Math.min(Math.max(size, 1), MAX_PAGE_SIZE);
        long offset = (long)(safePage - 1) * safeSize;
        List<AdminOpLog> logs = adminOpLogMapper.selectList(
            new QueryWrapper<AdminOpLog>().orderByDesc("created_time", "id").last("limit " + offset + "," + safeSize));
        if (logs.isEmpty()) {
            return List.of();
        }
        Set<Long> userIds = logs.stream().flatMap(opLog -> java.util.stream.Stream.of(opLog.getOperatorId(),
            opLog.getTargetUserId())).filter(id -> id != null && id != SYSTEM_OPERATOR_ID).collect(Collectors.toSet());
        Map<Long, User> users = userMapper.selectBatchIds(userIds).stream()
            .collect(Collectors.toMap(User::getId, Function.identity()));
        return logs.stream().map(opLog -> toOpLogVO(opLog, users)).collect(Collectors.toList());
    }

    private void requirePlatformAdmin(Long operatorId) {
        User operator = userMapper.selectById(operatorId);
        if (operator == null || !UserType.PLATFORM_ADMIN.code().equals(operator.getType())) {
            throw new GlobalException(ResultCode.NO_PERMISSION);
        }
    }

    private long countPlatformAdmins() {
        Long count = userMapper.selectCount(new QueryWrapper<User>().eq("type", UserType.PLATFORM_ADMIN.code()));
        return count == null ? 0 : count;
    }

    private void notifyRoleChanged(Long targetUserId, Integer newType, Long operatorId) {
        try {
            userEventPublisher.publishRoleChanged(targetUserId, newType, operatorId);
        } catch (Exception e) {
            log.error("发布角色变更事件失败，用户id:{}，类型:{}", targetUserId, newType, e);
        }
        try {
            SystemMessageVO data = new SystemMessageVO();
            data.setType(MessageType.PROFILE_CHANGED.code());
            data.setContent("");
            data.setSendTime(new Date());
            IMSystemMessage<SystemMessageVO> message = new IMSystemMessage<>();
            message.setRecvIds(List.of(targetUserId));
            message.setData(data);
            imClient.sendSystemMessage(message);
        } catch (Exception e) {
            log.error("推送资料变更消息失败，用户id:{}", targetUserId, e);
        }
    }

    private PlatformAdminVO toAdminVO(User user) {
        PlatformAdminVO vo = new PlatformAdminVO();
        vo.setId(user.getId());
        vo.setUserName(user.getUserName());
        vo.setNickName(user.getNickName());
        vo.setHeadImage(user.getHeadImage());
        return vo;
    }

    private AdminOpLogVO toOpLogVO(AdminOpLog opLog, Map<Long, User> users) {
        AdminOpLogVO vo = new AdminOpLogVO();
        vo.setId(opLog.getId());
        vo.setOperatorId(opLog.getOperatorId());
        vo.setOperatorName(opLog.getOperatorId() == SYSTEM_OPERATOR_ID ? SYSTEM_OPERATOR_NAME
            : userName(users, opLog.getOperatorId()));
        vo.setTargetUserId(opLog.getTargetUserId());
        vo.setTargetUserName(userName(users, opLog.getTargetUserId()));
        vo.setAction(opLog.getAction());
        vo.setReason(opLog.getReason());
        vo.setCreatedTime(opLog.getCreatedTime());
        return vo;
    }

    private String userName(Map<Long, User> users, Long userId) {
        User user = users.get(userId);
        return user == null ? null : user.getUserName();
    }
}

package com.bx.implatform.service;

import com.baomidou.mybatisplus.core.conditions.Wrapper;
import com.bx.imclient.IMClient;
import com.bx.imcommon.model.IMSystemMessage;
import com.bx.implatform.annotation.RedisLock;
import com.bx.implatform.contant.RedisKey;
import com.bx.implatform.entity.AdminOpLog;
import com.bx.implatform.entity.User;
import com.bx.implatform.enums.MessageType;
import com.bx.implatform.enums.ResultCode;
import com.bx.implatform.event.UserEventPublisher;
import com.bx.implatform.exception.GlobalException;
import com.bx.implatform.mapper.AdminOpLogMapper;
import com.bx.implatform.mapper.UserMapper;
import com.bx.implatform.service.impl.PlatformAdminServiceImpl;
import com.bx.implatform.vo.AdminOpLogVO;
import com.bx.implatform.vo.PlatformAdminVO;
import com.bx.implatform.vo.SystemMessageVO;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.mockito.Mockito;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.TransactionCallback;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.Date;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class PlatformAdminServiceImplTest {

    private static final long OPERATOR_ID = 1L;
    private static final long TARGET_ID = 2L;

    private UserMapper userMapper;
    private AdminOpLogMapper adminOpLogMapper;
    private UserEventPublisher userEventPublisher;
    private IMClient imClient;
    private PlatformAdminServiceImpl service;

    @BeforeEach
    void setUp() {
        userMapper = Mockito.mock(UserMapper.class);
        adminOpLogMapper = Mockito.mock(AdminOpLogMapper.class);
        userEventPublisher = Mockito.mock(UserEventPublisher.class);
        imClient = Mockito.mock(IMClient.class);
        TransactionTemplate transactionTemplate = Mockito.mock(TransactionTemplate.class);
        when(transactionTemplate.execute(any())).thenAnswer(invocation -> {
            TransactionCallback<?> callback = invocation.getArgument(0);
            return callback.doInTransaction(Mockito.mock(TransactionStatus.class));
        });
        service = new PlatformAdminServiceImpl(userMapper, adminOpLogMapper, userEventPublisher, imClient,
            transactionTemplate);
    }

    private User user(long id, int type) {
        User user = new User();
        user.setId(id);
        user.setUserName("user" + id);
        user.setNickName("nick" + id);
        user.setHeadImage("http://img/" + id + ".png");
        user.setType(type);
        return user;
    }

    private void givenOperatorAndTarget(int operatorType, int targetType) {
        when(userMapper.selectById(OPERATOR_ID)).thenReturn(user(OPERATOR_ID, operatorType));
        when(userMapper.selectById(TARGET_ID)).thenReturn(user(TARGET_ID, targetType));
        when(userMapper.selectCount(any())).thenReturn(2L);
    }

    @Test
    void grantSetsTypeWritesLogPublishesAndPushes() {
        givenOperatorAndTarget(3, 1);

        service.setPlatformAdmin(OPERATOR_ID, TARGET_ID, true, "需要管理平台");

        ArgumentCaptor<User> userCaptor = ArgumentCaptor.forClass(User.class);
        verify(userMapper).updateById(userCaptor.capture());
        assertEquals(TARGET_ID, userCaptor.getValue().getId());
        assertEquals(3, userCaptor.getValue().getType());
        ArgumentCaptor<AdminOpLog> logCaptor = ArgumentCaptor.forClass(AdminOpLog.class);
        verify(adminOpLogMapper).insert(logCaptor.capture());
        assertEquals(OPERATOR_ID, logCaptor.getValue().getOperatorId());
        assertEquals(TARGET_ID, logCaptor.getValue().getTargetUserId());
        assertEquals("grant_platform_admin", logCaptor.getValue().getAction());
        assertEquals("需要管理平台", logCaptor.getValue().getReason());
        verify(userEventPublisher).publishRoleChanged(TARGET_ID, 3, OPERATOR_ID);
        @SuppressWarnings("unchecked")
        ArgumentCaptor<IMSystemMessage<SystemMessageVO>> messageCaptor = ArgumentCaptor.forClass(IMSystemMessage.class);
        verify(imClient).sendSystemMessage(messageCaptor.capture());
        IMSystemMessage<SystemMessageVO> message = messageCaptor.getValue();
        assertEquals(List.of(TARGET_ID), message.getRecvIds());
        assertEquals(MessageType.PROFILE_CHANGED.code(), message.getData().getType());
        assertEquals(300, message.getData().getType());
        assertEquals("", message.getData().getContent());
    }

    @Test
    void revokeSetsTypeToNormal() {
        givenOperatorAndTarget(3, 3);

        service.setPlatformAdmin(OPERATOR_ID, TARGET_ID, false, "离职");

        ArgumentCaptor<User> userCaptor = ArgumentCaptor.forClass(User.class);
        verify(userMapper).updateById(userCaptor.capture());
        assertEquals(1, userCaptor.getValue().getType());
        ArgumentCaptor<AdminOpLog> logCaptor = ArgumentCaptor.forClass(AdminOpLog.class);
        verify(adminOpLogMapper).insert(logCaptor.capture());
        assertEquals("revoke_platform_admin", logCaptor.getValue().getAction());
        verify(userEventPublisher).publishRoleChanged(TARGET_ID, 1, OPERATOR_ID);
        verify(imClient).sendSystemMessage(any());
    }

    @Test
    void rejectsCallerNotAdminReadFromDb() {
        givenOperatorAndTarget(1, 1);

        GlobalException error = assertThrows(GlobalException.class,
            () -> service.setPlatformAdmin(OPERATOR_ID, TARGET_ID, true, "x"));

        assertEquals(ResultCode.NO_PERMISSION.getCode(), error.getCode());
        verify(userMapper, never()).updateById(any(User.class));
        verifyNoInteractions(adminOpLogMapper, userEventPublisher, imClient);
    }

    @Test
    void rejectsMissingOperator() {
        when(userMapper.selectById(OPERATOR_ID)).thenReturn(null);

        GlobalException error = assertThrows(GlobalException.class,
            () -> service.setPlatformAdmin(OPERATOR_ID, TARGET_ID, true, "x"));

        assertEquals(ResultCode.NO_PERMISSION.getCode(), error.getCode());
    }

    @Test
    void rejectsRevokingLastAdmin() {
        givenOperatorAndTarget(3, 3);
        when(userMapper.selectCount(any())).thenReturn(1L);

        GlobalException error = assertThrows(GlobalException.class,
            () -> service.setPlatformAdmin(OPERATOR_ID, TARGET_ID, false, "x"));

        assertEquals("至少保留 1 名平台管理员", error.getMessage());
        verify(userMapper, never()).updateById(any(User.class));
        verifyNoInteractions(adminOpLogMapper, userEventPublisher, imClient);
    }

    @Test
    void rejectsSelfChange() {
        when(userMapper.selectById(OPERATOR_ID)).thenReturn(user(OPERATOR_ID, 3));

        GlobalException error = assertThrows(GlobalException.class,
            () -> service.setPlatformAdmin(OPERATOR_ID, OPERATOR_ID, false, "x"));

        assertEquals("不能修改自己的平台管理员身份", error.getMessage());
        verifyNoInteractions(adminOpLogMapper, userEventPublisher, imClient);
    }

    @Test
    void rejectsAuditAccount() {
        givenOperatorAndTarget(3, 2);

        GlobalException error = assertThrows(GlobalException.class,
            () -> service.setPlatformAdmin(OPERATOR_ID, TARGET_ID, true, "x"));

        assertEquals("审核账号不能设为平台管理员", error.getMessage());
        verifyNoInteractions(adminOpLogMapper, userEventPublisher, imClient);
    }

    @Test
    void rejectsMissingTarget() {
        when(userMapper.selectById(OPERATOR_ID)).thenReturn(user(OPERATOR_ID, 3));
        when(userMapper.selectById(TARGET_ID)).thenReturn(null);

        GlobalException error = assertThrows(GlobalException.class,
            () -> service.setPlatformAdmin(OPERATOR_ID, TARGET_ID, true, "x"));

        assertEquals(ResultCode.USER_NOT_EXIST.getCode(), error.getCode());
    }

    @Test
    void idempotentWhenAlreadyInState() {
        givenOperatorAndTarget(3, 3);

        service.setPlatformAdmin(OPERATOR_ID, TARGET_ID, true, "x");

        verify(userMapper, never()).updateById(any(User.class));
        verifyNoInteractions(adminOpLogMapper, userEventPublisher, imClient);
    }

    @Test
    void idempotentWhenRevokingNonAdmin() {
        givenOperatorAndTarget(3, 1);

        service.setPlatformAdmin(OPERATOR_ID, TARGET_ID, false, "x");

        verify(userMapper, never()).updateById(any(User.class));
        verifyNoInteractions(adminOpLogMapper, userEventPublisher, imClient);
    }

    @Test
    void noEventWhenTransactionFails() {
        givenOperatorAndTarget(3, 1);
        when(adminOpLogMapper.insert(any(AdminOpLog.class))).thenThrow(new IllegalStateException("db down"));

        assertThrows(IllegalStateException.class, () -> service.setPlatformAdmin(OPERATOR_ID, TARGET_ID, true, "x"));

        verifyNoInteractions(userEventPublisher, imClient);
    }

    @Test
    void pushFailureAfterCommitDoesNotFailRequest() {
        givenOperatorAndTarget(3, 1);
        Mockito.doThrow(new IllegalStateException("redis down")).when(userEventPublisher)
            .publishRoleChanged(any(), any(), any());

        service.setPlatformAdmin(OPERATOR_ID, TARGET_ID, true, "x");

        verify(imClient).sendSystemMessage(any());
    }

    @Test
    void setPlatformAdminIsGuardedByGlobalLock() throws Exception {
        RedisLock lock = PlatformAdminServiceImpl.class
            .getMethod("setPlatformAdmin", Long.class, Long.class, boolean.class, String.class)
            .getAnnotation(RedisLock.class);

        assertNotNull(lock);
        assertEquals(RedisKey.IM_LOCK_PLATFORM_ADMIN, lock.prefixKey());
        assertEquals("im:lock:platform-admin", lock.prefixKey());
    }

    @Test
    void listAdminsRequiresAdminCaller() {
        when(userMapper.selectById(OPERATOR_ID)).thenReturn(user(OPERATOR_ID, 1));

        GlobalException error = assertThrows(GlobalException.class, () -> service.listAdmins(OPERATOR_ID));

        assertEquals(ResultCode.NO_PERMISSION.getCode(), error.getCode());
        verify(userMapper, never()).selectList(any());
    }

    @Test
    void listAdminsReturnsPublicFieldsOnly() {
        when(userMapper.selectById(OPERATOR_ID)).thenReturn(user(OPERATOR_ID, 3));
        when(userMapper.selectList(any())).thenReturn(List.of(user(OPERATOR_ID, 3), user(TARGET_ID, 3)));

        List<PlatformAdminVO> admins = service.listAdmins(OPERATOR_ID);

        assertEquals(2, admins.size());
        assertEquals(TARGET_ID, admins.get(1).getId());
        assertEquals("user2", admins.get(1).getUserName());
        assertEquals("nick2", admins.get(1).getNickName());
        assertEquals("http://img/2.png", admins.get(1).getHeadImage());
    }

    @Test
    void listOpLogsResolvesNamesInOneBatchAndMapsSystemOperator() {
        when(userMapper.selectById(OPERATOR_ID)).thenReturn(user(OPERATOR_ID, 3));
        AdminOpLog systemLog = log(10L, 0L, TARGET_ID, "grant_platform_admin", "初始化");
        AdminOpLog userLog = log(9L, OPERATOR_ID, TARGET_ID, "revoke_platform_admin", "离职");
        when(adminOpLogMapper.selectList(any())).thenReturn(List.of(systemLog, userLog));
        when(userMapper.selectBatchIds(anyCollection())).thenReturn(List.of(user(OPERATOR_ID, 3), user(TARGET_ID, 3)));

        List<AdminOpLogVO> logs = service.listOpLogs(OPERATOR_ID, 1, 20);

        assertEquals(2, logs.size());
        assertEquals("系统", logs.get(0).getOperatorName());
        assertEquals(0L, logs.get(0).getOperatorId());
        assertEquals("user2", logs.get(0).getTargetUserName());
        assertEquals("user1", logs.get(1).getOperatorName());
        assertEquals("revoke_platform_admin", logs.get(1).getAction());
        verify(userMapper, Mockito.times(1)).selectBatchIds(anyCollection());
    }

    @Test
    void listOpLogsRequiresAdminCaller() {
        when(userMapper.selectById(OPERATOR_ID)).thenReturn(user(OPERATOR_ID, 1));

        GlobalException error = assertThrows(GlobalException.class, () -> service.listOpLogs(OPERATOR_ID, 1, 20));

        assertEquals(ResultCode.NO_PERMISSION.getCode(), error.getCode());
        verifyNoInteractions(adminOpLogMapper);
    }

    @Test
    void listOpLogsClampsPaging() {
        when(userMapper.selectById(OPERATOR_ID)).thenReturn(user(OPERATOR_ID, 3));
        when(adminOpLogMapper.selectList(any())).thenReturn(List.of());

        service.listOpLogs(OPERATOR_ID, 0, 1000);

        @SuppressWarnings("rawtypes")
        ArgumentCaptor<Wrapper> captor = ArgumentCaptor.forClass(Wrapper.class);
        verify(adminOpLogMapper).selectList(captor.capture());
        String sql = captor.getValue().getSqlSegment();
        org.junit.jupiter.api.Assertions.assertTrue(sql.contains("ORDER BY created_time DESC"), sql);
        org.junit.jupiter.api.Assertions.assertTrue(sql.contains("limit 0,100"), sql);
    }

    private AdminOpLog log(Long id, Long operatorId, Long targetId, String action, String reason) {
        AdminOpLog log = new AdminOpLog();
        log.setId(id);
        log.setOperatorId(operatorId);
        log.setTargetUserId(targetId);
        log.setAction(action);
        log.setReason(reason);
        log.setCreatedTime(new Date());
        return log;
    }
}

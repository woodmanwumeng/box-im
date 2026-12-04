package com.bx.implatform.event;

import com.bx.imcommon.contant.SynlinkRedisKey;
import com.bx.imcommon.model.SynlinkUserEvent;
import com.bx.imcommon.mq.RedisMQTemplate;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class UserEventPublisher {

    private final RedisMQTemplate redisMQTemplate;

    public void publishRoleChanged(Long userId, Integer userType, Long operatorId) {
        SynlinkUserEvent event = new SynlinkUserEvent();
        event.setType(SynlinkUserEvent.TYPE_ROLE_CHANGED);
        event.setUserId(userId);
        event.setUserType(userType);
        event.setOperatorId(operatorId);
        event.setTs(System.currentTimeMillis());
        redisMQTemplate.opsForList().rightPush(SynlinkRedisKey.USER_EVENT_QUEUE, event);
    }
}

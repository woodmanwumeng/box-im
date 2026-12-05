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
        SynlinkUserEvent event = event(SynlinkUserEvent.TYPE_ROLE_CHANGED, userId);
        event.setUserType(userType);
        event.setOperatorId(operatorId);
        redisMQTemplate.opsForList().rightPush(SynlinkRedisKey.USER_EVENT_QUEUE, event);
    }

    public void publishBanned(Long userId) {
        redisMQTemplate.opsForList().rightPush(SynlinkRedisKey.USER_EVENT_QUEUE,
            event(SynlinkUserEvent.TYPE_BANNED, userId));
    }

    private static SynlinkUserEvent event(String type, Long userId) {
        SynlinkUserEvent event = new SynlinkUserEvent();
        event.setType(type);
        event.setUserId(userId);
        event.setTs(System.currentTimeMillis());
        return event;
    }
}

package com.bx.implatform.event;

import com.bx.imcommon.contant.SynlinkRedisKey;
import com.bx.imcommon.model.SynlinkUserEvent;
import com.bx.imcommon.mq.RedisMQTemplate;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.mockito.Mockito;
import org.springframework.data.redis.core.ListOperations;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class UserEventPublisherTest {

    @Test
    @SuppressWarnings("unchecked")
    void publishesRoleChangedToSynlinkQueue() {
        RedisMQTemplate template = Mockito.mock(RedisMQTemplate.class);
        ListOperations<String, Object> listOperations = Mockito.mock(ListOperations.class);
        when(template.opsForList()).thenReturn(listOperations);

        new UserEventPublisher(template).publishRoleChanged(2L, 3, 1L);

        ArgumentCaptor<Object> captor = ArgumentCaptor.forClass(Object.class);
        verify(listOperations).rightPush(Mockito.eq(SynlinkRedisKey.USER_EVENT_QUEUE), captor.capture());
        SynlinkUserEvent event = (SynlinkUserEvent) captor.getValue();
        assertEquals(SynlinkUserEvent.TYPE_ROLE_CHANGED, event.getType());
        assertEquals(2L, event.getUserId());
        assertEquals(3, event.getUserType());
        assertEquals(1L, event.getOperatorId());
        assertNotNull(event.getTs());
    }

    @Test
    @SuppressWarnings("unchecked")
    void publishesBannedToSynlinkQueue() {
        RedisMQTemplate template = Mockito.mock(RedisMQTemplate.class);
        ListOperations<String, Object> listOperations = Mockito.mock(ListOperations.class);
        when(template.opsForList()).thenReturn(listOperations);

        new UserEventPublisher(template).publishBanned(7L);

        ArgumentCaptor<Object> captor = ArgumentCaptor.forClass(Object.class);
        verify(listOperations).rightPush(Mockito.eq(SynlinkRedisKey.USER_EVENT_QUEUE), captor.capture());
        SynlinkUserEvent event = (SynlinkUserEvent) captor.getValue();
        assertEquals(SynlinkUserEvent.TYPE_BANNED, event.getType());
        assertEquals(7L, event.getUserId());
        assertNotNull(event.getTs());
    }
}

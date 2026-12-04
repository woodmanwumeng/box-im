package com.bx.imcommon.contant;

public final class SynlinkRedisKey {

    private SynlinkRedisKey() {
    }

    /**
     * SynLink 用户事件队列（box-im RedisMQ list，rightPush）
     */
    public static final String USER_EVENT_QUEUE = "synlink:boxim:user-events";

}

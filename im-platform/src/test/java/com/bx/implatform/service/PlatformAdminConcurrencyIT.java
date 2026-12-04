package com.bx.implatform.service;

import com.bx.imclient.IMClient;
import com.bx.imcommon.contant.SynlinkRedisKey;
import com.bx.imcommon.mq.RedisMQConfig;
import com.bx.implatform.aspect.RedisLockAspect;
import com.bx.implatform.event.UserEventPublisher;
import com.bx.implatform.exception.GlobalException;
import com.bx.implatform.service.impl.PlatformAdminServiceImpl;
import com.baomidou.mybatisplus.autoconfigure.MybatisPlusAutoConfiguration;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mybatis.spring.annotation.MapperScan;
import org.redisson.spring.starter.RedissonAutoConfiguration;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.ImportAutoConfiguration;
import org.springframework.boot.autoconfigure.aop.AopAutoConfiguration;
import org.springframework.boot.autoconfigure.data.redis.RedisAutoConfiguration;
import org.springframework.boot.autoconfigure.jdbc.DataSourceAutoConfiguration;
import org.springframework.boot.autoconfigure.jdbc.DataSourceTransactionManagerAutoConfiguration;
import org.springframework.boot.autoconfigure.jdbc.JdbcTemplateAutoConfiguration;
import org.springframework.boot.autoconfigure.transaction.TransactionAutoConfiguration;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.MySQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.MountableFile;

import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertTrue;

@Testcontainers
@SpringBootTest(classes = PlatformAdminConcurrencyIT.TestConfig.class)
class PlatformAdminConcurrencyIT {

    private static final long ADMIN_A = 1001L;
    private static final long ADMIN_B = 1002L;
    private static final int ROUNDS = 20;

    private static final Path DB_DIR = Paths.get("..", "db");

    @Container
    static final MySQLContainer<?> MYSQL = new MySQLContainer<>("mysql:8.0")
        .withDatabaseName("im_platform")
        .withCopyFileToContainer(MountableFile.forHostPath(DB_DIR.resolve("im-platform.sql")),
            "/docker-entrypoint-initdb.d/01-im-platform.sql")
        .withCopyFileToContainer(MountableFile.forHostPath(DB_DIR.resolve("更新脚本").resolve("v_synlink_1.0.sql")),
            "/docker-entrypoint-initdb.d/02-v_synlink_1.0.sql");

    @Container
    static final GenericContainer<?> REDIS = new GenericContainer<>("redis:7.2-alpine").withExposedPorts(6379);

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", MYSQL::getJdbcUrl);
        registry.add("spring.datasource.username", MYSQL::getUsername);
        registry.add("spring.datasource.password", MYSQL::getPassword);
        registry.add("spring.data.redis.host", REDIS::getHost);
        registry.add("spring.data.redis.port", () -> REDIS.getMappedPort(6379));
    }

    @Configuration
    @ImportAutoConfiguration({DataSourceAutoConfiguration.class, DataSourceTransactionManagerAutoConfiguration.class,
        JdbcTemplateAutoConfiguration.class, TransactionAutoConfiguration.class, MybatisPlusAutoConfiguration.class,
        RedisAutoConfiguration.class, RedissonAutoConfiguration.class, AopAutoConfiguration.class})
    @MapperScan(basePackages = "com.bx.implatform.mapper")
    @Import({RedisLockAspect.class, PlatformAdminServiceImpl.class, UserEventPublisher.class, RedisMQConfig.class})
    static class TestConfig {
    }

    @MockBean
    private IMClient imClient;

    @Autowired
    private PlatformAdminService platformAdminService;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private StringRedisTemplate stringRedisTemplate;

    @BeforeEach
    void resetData() {
        jdbcTemplate.update("delete from im_admin_op_log");
        jdbcTemplate.update("delete from im_user");
        stringRedisTemplate.delete(SynlinkRedisKey.USER_EVENT_QUEUE);
    }

    private void insertUser(long id, String name, int type) {
        jdbcTemplate.update("insert into im_user(id, user_name, nick_name, password, type) values (?, ?, ?, 'x', ?)", id,
            name, name, type);
    }

    private int countAdmins() {
        return jdbcTemplate.queryForObject("select count(*) from im_user where type = 3", Integer.class);
    }

    @Test
    void concurrentMutualRevokeKeepsExactlyOneAdmin() throws Exception {
        ExecutorService executor = Executors.newFixedThreadPool(2);
        try {
            for (int round = 0; round < ROUNDS; round++) {
                resetData();
                insertUser(ADMIN_A, "admin-a", 3);
                insertUser(ADMIN_B, "admin-b", 3);

                CyclicBarrier barrier = new CyclicBarrier(2);
                Future<Void> aRevokesB = executor.submit(revoke(barrier, ADMIN_A, ADMIN_B));
                Future<Void> bRevokesA = executor.submit(revoke(barrier, ADMIN_B, ADMIN_A));

                List<Throwable> failures = new ArrayList<>();
                for (Future<Void> future : List.of(aRevokesB, bRevokesA)) {
                    try {
                        future.get();
                    } catch (ExecutionException e) {
                        failures.add(e.getCause());
                    }
                }

                assertEquals(1, failures.size(), "round " + round + ": exactly one request must fail");
                GlobalException failure = assertInstanceOf(GlobalException.class, failures.get(0));
                assertTrue(failure.getCode() == 403 || "至少保留 1 名平台管理员".equals(failure.getMessage()),
                    "round " + round + ": unexpected failure " + failure.getCode() + " " + failure.getMessage());
                assertEquals(1, countAdmins(), "round " + round + ": exactly one platform admin must remain");
                assertEquals(1, jdbcTemplate.queryForObject("select count(*) from im_admin_op_log", Integer.class));
                assertEquals(1L, stringRedisTemplate.opsForList().size(SynlinkRedisKey.USER_EVENT_QUEUE));
            }
        } finally {
            executor.shutdownNow();
        }
    }

    private Callable<Void> revoke(CyclicBarrier barrier, long operatorId, long targetId) {
        return () -> {
            barrier.await();
            platformAdminService.setPlatformAdmin(operatorId, targetId, false, "x");
            return null;
        };
    }
}

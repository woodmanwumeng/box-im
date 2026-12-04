create table if not exists `im_admin_op_log`
(
    `id`             bigint       not null auto_increment primary key comment 'id',
    `operator_id`    bigint       not null comment '操作人id，0表示系统',
    `target_user_id` bigint       not null comment '被操作用户id',
    `action`         varchar(32)  not null comment '操作类型 grant_platform_admin|revoke_platform_admin',
    `reason`         varchar(200) not null comment '操作原因',
    `created_time`   datetime default current_timestamp comment '创建时间',
    key `idx_target` (`target_user_id`)
) engine = innodb charset = utf8mb4 comment '平台管理员操作日志';

alter table `im_user` modify column `type` smallint default 1 comment '用户类型 1:普通用户 2:审核账户 3:平台管理员';

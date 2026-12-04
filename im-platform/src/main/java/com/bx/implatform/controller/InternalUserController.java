package com.bx.implatform.controller;

import com.bx.implatform.entity.User;
import com.bx.implatform.enums.ResultCode;
import com.bx.implatform.result.Result;
import com.bx.implatform.result.ResultUtils;
import com.bx.implatform.service.UserService;
import com.bx.implatform.vo.InternalUserVO;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "内部接口")
@RestController
@RequestMapping("/internal/users")
@RequiredArgsConstructor
public class InternalUserController {

    private final UserService userService;

    @GetMapping("/{id}")
    @Operation(summary = "查询用户", description = "供内部服务查询用户基础信息，需要内部签名")
    public Result<InternalUserVO> findById(@PathVariable("id") Long id) {
        User user = userService.getById(id);
        if (user == null) {
            return ResultUtils.error(ResultCode.USER_NOT_EXIST);
        }
        InternalUserVO vo = new InternalUserVO();
        vo.setId(user.getId());
        vo.setUserName(user.getUserName());
        vo.setNickName(user.getNickName());
        vo.setHeadImage(user.getHeadImage());
        vo.setType(user.getType());
        vo.setIsBanned(user.getIsBanned());
        return ResultUtils.success(vo);
    }
}

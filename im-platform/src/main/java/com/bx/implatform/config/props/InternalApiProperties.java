package com.bx.implatform.config.props;

import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;

@Data
@Component
@ConfigurationProperties(prefix = "internal-api")
public class InternalApiProperties {

    /**
     * 内部接口 HMAC 签名密钥
     */
    private String secret;

    /**
     * 允许调用内部接口的服务 id
     */
    private List<String> allowedServiceIds = new ArrayList<>(List.of("bot-platform"));

}

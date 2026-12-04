package com.bx.imcommon.util;

import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class InternalSignUtilTest {

    private static final String SECRET = "test-secret";
    private static final String SERVICE_ID = "bot-platform";
    private static final long TS = 1733280000000L;

    @Test
    void signMatchesVectorGet() {
        assertEquals("095686ebcdb1d2a2fce29aa4244d916303a6c384b902b630c6b74b70beb3ea1f",
            InternalSignUtil.sign(SECRET, SERVICE_ID, TS, "GET", "/internal/users/42", new byte[0]));
    }

    @Test
    void signMatchesVectorPost() {
        byte[] body = "{\"a\":1}".getBytes(StandardCharsets.UTF_8);
        assertEquals("015abd7f5cc57a2dd94b7590f04ad8084273905ee33ec5cebeae62276a97f862",
            InternalSignUtil.sha256Hex(body));
        assertEquals("6b5caa193c0df88194dd78f564cbf16d5e8b40e2fb59f50c8f75e0dc05223c45",
            InternalSignUtil.sign(SECRET, SERVICE_ID, TS, "POST", "/internal/users/42?x=1", body));
    }

    @Test
    void sha256OfEmptyBodyIsStandard() {
        assertEquals("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
            InternalSignUtil.sha256Hex(new byte[0]));
        assertEquals(InternalSignUtil.sha256Hex(new byte[0]), InternalSignUtil.sha256Hex(null));
    }

    @Test
    void verifyAcceptsValidSignatureInsideWindow() {
        String signature = InternalSignUtil.sign(SECRET, SERVICE_ID, TS, "GET", "/internal/users/42", new byte[0]);
        assertTrue(InternalSignUtil.verify(SECRET, SERVICE_ID, TS, "GET", "/internal/users/42", new byte[0],
            signature, TS));
    }

    @Test
    void verifyRejectsOutsideWindow() {
        String signature = InternalSignUtil.sign(SECRET, SERVICE_ID, TS, "GET", "/internal/users/42", new byte[0]);
        assertFalse(InternalSignUtil.verify(SECRET, SERVICE_ID, TS, "GET", "/internal/users/42", new byte[0],
            signature, TS + 300001));
        assertFalse(InternalSignUtil.verify(SECRET, SERVICE_ID, TS, "GET", "/internal/users/42", new byte[0],
            signature, TS - 300001));
        assertTrue(InternalSignUtil.verify(SECRET, SERVICE_ID, TS, "GET", "/internal/users/42", new byte[0],
            signature, TS + 300000));
    }

    @Test
    void verifyRejectsTamperedPath() {
        String signature = InternalSignUtil.sign(SECRET, SERVICE_ID, TS, "GET", "/internal/users/42", new byte[0]);
        assertFalse(InternalSignUtil.verify(SECRET, SERVICE_ID, TS, "GET", "/internal/users/43", new byte[0],
            signature, TS));
    }

    @Test
    void verifyRejectsMethodCaseChange() {
        String signature = InternalSignUtil.sign(SECRET, SERVICE_ID, TS, "GET", "/internal/users/42", new byte[0]);
        assertFalse(InternalSignUtil.verify(SECRET, SERVICE_ID, TS, "get", "/internal/users/42", new byte[0],
            signature, TS));
    }

    @Test
    void verifyRejectsNullSignature() {
        assertFalse(InternalSignUtil.verify(SECRET, SERVICE_ID, TS, "GET", "/internal/users/42", new byte[0],
            null, TS));
    }
}

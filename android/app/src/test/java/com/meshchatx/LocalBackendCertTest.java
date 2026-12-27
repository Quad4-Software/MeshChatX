package com.meshchatx;

import org.junit.Assert;
import org.junit.Test;

public class LocalBackendCertTest {

    @Test
    public void missingPresentedCertDoesNotMatch() {
        Assert.assertFalse(LocalBackendCert.matchesPinned(null, (java.security.cert.X509Certificate) null));
    }
}

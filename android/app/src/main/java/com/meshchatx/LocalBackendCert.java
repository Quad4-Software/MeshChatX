// SPDX-License-Identifier: 0BSD
package com.meshchatx;

import android.content.Context;
import android.net.http.SslCertificate;
import android.os.Build;
import android.os.Bundle;

import androidx.annotation.Nullable;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.security.MessageDigest;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;

/**
 * Pins the embedded MeshChatX HTTPS certificate stored under app storage.
 *
 * Loopback TLS uses a self-signed cert. Trusting any self-signed loopback
 * certificate lets another app bind the local port and present its own cert.
 */
public final class LocalBackendCert {
    private LocalBackendCert() {}

    @Nullable
    public static File certFile(Context context) {
        if (context == null) {
            return null;
        }
        File active = certFileForBase(AndroidStorageManager.resolveActiveBaseDir(context));
        if (active.isFile()) {
            return active;
        }
        File internal = certFileForBase(AndroidStorageManager.internalBaseDir(context));
        if (internal.isFile()) {
            return internal;
        }
        File external = certFileForBase(AndroidStorageManager.externalBaseDir(context));
        if (external.isFile()) {
            return external;
        }
        return active;
    }

    private static File certFileForBase(File baseDir) {
        return new File(new File(baseDir, AndroidStorageManager.MESHCHAT_DIR), "storage/ssl/cert.pem");
    }

    @Nullable
    public static X509Certificate loadPinned(Context context) {
        File file = certFile(context);
        if (file == null || !file.isFile()) {
            return null;
        }
        try (FileInputStream in = new FileInputStream(file)) {
            CertificateFactory factory = CertificateFactory.getInstance("X.509");
            return (X509Certificate) factory.generateCertificate(in);
        } catch (Exception ignored) {
            return null;
        }
    }

    public static boolean matchesPinned(Context context, @Nullable X509Certificate presented) {
        X509Certificate pinned = loadPinned(context);
        if (pinned == null || presented == null) {
            return false;
        }
        try {
            if (MessageDigest.isEqual(pinned.getEncoded(), presented.getEncoded())) {
                return true;
            }
            return MessageDigest.isEqual(
                pinned.getPublicKey().getEncoded(),
                presented.getPublicKey().getEncoded()
            );
        } catch (Exception ignored) {
            return false;
        }
    }

    public static boolean matchesPinned(Context context, @Nullable SslCertificate presented) {
        return matchesPinned(context, x509FromSslCertificate(presented));
    }

    @Nullable
    static X509Certificate x509FromSslCertificate(@Nullable SslCertificate presented) {
        if (presented == null) {
            return null;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            X509Certificate cert = presented.getX509Certificate();
            if (cert != null) {
                return cert;
            }
        }
        try {
            Bundle state = SslCertificate.saveState(presented);
            if (state == null) {
                return null;
            }
            byte[] raw = state.getByteArray("x509-certificate");
            if (raw == null || raw.length == 0) {
                return null;
            }
            CertificateFactory factory = CertificateFactory.getInstance("X.509");
            return (X509Certificate) factory.generateCertificate(new ByteArrayInputStream(raw));
        } catch (Exception ignored) {
            return null;
        }
    }
}

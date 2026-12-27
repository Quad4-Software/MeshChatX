package com.meshchatx;

import android.content.Context;

import java.security.SecureRandom;
import java.security.cert.CertificateException;
import java.security.cert.X509Certificate;
import java.util.concurrent.TimeUnit;

import javax.net.ssl.SSLContext;
import javax.net.ssl.TrustManager;
import javax.net.ssl.X509TrustManager;

import okhttp3.OkHttpClient;

/**
 * OkHttp for HTTPS to the embedded MeshChatX server on 127.0.0.1 only.
 * The presented certificate must match the app storage cert. Do not use
 * for public hosts.
 */
public final class LocalhostTrustOkHttpClient {
    private static OkHttpClient instance;
    private static Context appContext;

    private LocalhostTrustOkHttpClient() {
    }

    public static synchronized OkHttpClient get(Context context) {
        if (context != null) {
            appContext = context.getApplicationContext();
        }
        if (instance == null) {
            instance = build();
        }
        return instance;
    }

    @SuppressWarnings("CustomX509TrustManager")
    private static OkHttpClient build() {
        try {
            final TrustManager[] pinnedTrust = new TrustManager[] {
                new X509TrustManager() {
                    @Override
                    @SuppressWarnings("MethodDoesntCallSuperMethod")
                    public void checkClientTrusted(X509Certificate[] chain, String authType)
                            throws CertificateException {
                        validate(chain);
                    }

                    @Override
                    @SuppressWarnings("MethodDoesntCallSuperMethod")
                    public void checkServerTrusted(X509Certificate[] chain, String authType)
                            throws CertificateException {
                        validate(chain);
                    }

                    @Override
                    public X509Certificate[] getAcceptedIssuers() {
                        return new X509Certificate[0];
                    }

                    private void validate(X509Certificate[] chain) throws CertificateException {
                        if (chain == null || chain.length == 0) {
                            throw new CertificateException("empty certificate chain");
                        }
                        X509Certificate presented = chain[0];
                        presented.checkValidity();
                        if (!LocalBackendCert.matchesPinned(appContext, presented)) {
                            throw new CertificateException("certificate does not match the local MeshChatX cert");
                        }
                    }
                }
            };
            SSLContext sc = SSLContext.getInstance("TLS");
            sc.init(null, pinnedTrust, new SecureRandom());
            return new OkHttpClient.Builder()
                .sslSocketFactory(sc.getSocketFactory(), (X509TrustManager) pinnedTrust[0])
                .hostnameVerifier(
                    (hostname, session) ->
                        "127.0.0.1".equals(hostname) || "localhost".equalsIgnoreCase(hostname)
                )
                .readTimeout(0, TimeUnit.MILLISECONDS)
                .writeTimeout(0, TimeUnit.MILLISECONDS)
                .connectTimeout(15, TimeUnit.SECONDS)
                .callTimeout(0, TimeUnit.MILLISECONDS)
                .pingInterval(0, TimeUnit.SECONDS)
                .build();
        } catch (Exception e) {
            throw new IllegalStateException("localhost OkHttp", e);
        }
    }
}

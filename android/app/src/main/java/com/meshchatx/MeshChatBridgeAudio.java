// SPDX-License-Identifier: 0BSD
package com.meshchatx;

/**
 * JS bridge native telephone audio and WAV attachment capture.
 */
final class MeshChatBridgeAudio {
    private final MainActivity activity;

    MeshChatBridgeAudio(MainActivity activity) {
        this.activity = activity;
    }

    boolean isNativePcmAudioAvailable() {
        return TelephoneNativeAudioSession.canRun(activity)
            && WavPcmAttachmentRecorder.canStart(activity);
    }

    /**
     * Voice-note attachment capture (PCM WAV) only checks the attachment recorder,
     * independent of telephone native audio, so the WebView can always prefer
     * native 48 kHz mono PCM for LXST Opus encoding on the server.
     */
    boolean isNativeWavAttachmentAvailable() {
        return WavPcmAttachmentRecorder.canStart(activity);
    }

    boolean isTelephoneNativeAudioAvailable() {
        return TelephoneNativeAudioSession.canRun(activity);
    }

    String startTelephoneNativeAudio() {
        try {
            if (activity.telephoneNativeSession == null) {
                activity.telephoneNativeSession = new TelephoneNativeAudioSession(activity);
            }
            activity.telephoneNativeSession.start();
            return "ok";
        } catch (Exception e) {
            return e.getMessage() != null ? e.getMessage() : "err";
        }
    }

    void stopTelephoneNativeAudio() {
        try {
            if (activity.telephoneNativeSession != null) {
                activity.telephoneNativeSession.stop();
            }
        } catch (Exception ignored) {
        }
    }

    boolean isTelephoneNativeAudioActive() {
        return activity.telephoneNativeSession != null && activity.telephoneNativeSession.isActive();
    }

    String startNativeWavAttachment() {
        try {
            if (activity.attachmentPcmRecorder == null) {
                activity.attachmentPcmRecorder = new WavPcmAttachmentRecorder(activity);
            }
            return activity.attachmentPcmRecorder.start();
        } catch (Exception e) {
            return e.getMessage() != null ? e.getMessage() : "err";
        }
    }

    void stopNativeWavAttachment() {
        if (activity.attachmentPcmRecorder == null) {
            return;
        }
        final WavPcmAttachmentRecorder r = activity.attachmentPcmRecorder;
        new Thread(
            () -> {
                String b64 = r.stopBase64Wav();
                activity.runOnUiThread(
                    () -> {
                        try {
                            if (activity.webView == null) {
                                return;
                            }
                            org.json.JSONObject o = new org.json.JSONObject();
                            if (b64 == null) {
                                o.put("ok", false);
                                o.put("error", "out_of_memory");
                            } else if (b64.isEmpty()) {
                                o.put("ok", false);
                                o.put("error", "empty");
                            } else {
                                o.put("ok", true);
                                o.put("data", b64);
                            }
                            String p = o.toString();
                            activity.webView.evaluateJavascript(
                                "try{if(window.__meshchatXNative&&typeof window.__meshchatXNative.onWav==='function'){"
                                    + "var p=" + p
                                    + "; window.__meshchatXNative.onWav(p);}}catch(e){}",
                                null
                            );
                        } catch (Exception ignored) {
                        } finally {
                            activity.attachmentPcmRecorder = null;
                        }
                    }
                );
            },
            "meshchatx-attach-stop"
        ).start();
    }

    void cancelNativeWavAttachment() {
        if (activity.attachmentPcmRecorder != null) {
            activity.attachmentPcmRecorder.cancel();
            activity.attachmentPcmRecorder = null;
        }
    }
}

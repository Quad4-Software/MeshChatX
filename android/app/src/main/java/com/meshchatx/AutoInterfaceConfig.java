// SPDX-License-Identifier: 0BSD
package com.meshchatx;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;

/**
 * Reads whether a Reticulum config currently enables AutoInterface.
 *
 * Android drops inbound IPv6 multicast unless a MulticastLock is held.
 * AutoInterface discovery and carrier echoes need that multicast path, so
 * the lock stays held while AutoInterface is enabled, including in the
 * background. The lock is released only when the config shows that no
 * AutoInterface is enabled. A missing or unreadable config keeps the lock
 * so a fresh install still discovers peers.
 */
public final class AutoInterfaceConfig {
    private AutoInterfaceConfig() {}

    public static boolean shouldHoldMulticastLock(File configFile) {
        if (configFile == null || !configFile.isFile()) {
            return true;
        }
        try {
            byte[] raw = Files.readAllBytes(configFile.toPath());
            return hasEnabledAutoInterface(new String(raw, StandardCharsets.UTF_8));
        } catch (Exception ignored) {
            return true;
        }
    }

    static boolean hasEnabledAutoInterface(String text) {
        if (text == null || text.isEmpty()) {
            return false;
        }
        boolean inInterface = false;
        String type = null;
        boolean enabled = false;
        String[] lines = text.split("\n", -1);
        for (String rawLine : lines) {
            String line = rawLine.trim();
            if (line.isEmpty() || line.startsWith("#")) {
                continue;
            }
            if (line.startsWith("[[") && line.endsWith("]]")) {
                if (sectionEnabled(inInterface, type, enabled)) {
                    return true;
                }
                inInterface = true;
                type = null;
                enabled = false;
                continue;
            }
            if (line.startsWith("[")) {
                if (sectionEnabled(inInterface, type, enabled)) {
                    return true;
                }
                inInterface = false;
                type = null;
                enabled = false;
                continue;
            }
            if (!inInterface) {
                continue;
            }
            int eq = line.indexOf('=');
            if (eq <= 0) {
                continue;
            }
            String key = line.substring(0, eq).trim();
            String value = line.substring(eq + 1).trim();
            if ("type".equals(key)) {
                type = value;
            } else if ("enabled".equals(key) || "interface_enabled".equals(key)) {
                if (isTruthy(value)) {
                    enabled = true;
                }
            }
        }
        return sectionEnabled(inInterface, type, enabled);
    }

    private static boolean sectionEnabled(boolean inInterface, String type, boolean enabled) {
        return inInterface && "AutoInterface".equals(type) && enabled;
    }

    private static boolean isTruthy(String value) {
        if (value == null) {
            return false;
        }
        String normalized = value.trim().toLowerCase();
        return "yes".equals(normalized)
            || "true".equals(normalized)
            || "on".equals(normalized)
            || "1".equals(normalized);
    }
}

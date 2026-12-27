package com.meshchatx;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import org.junit.Assert;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

public class AutoInterfaceConfigTest {

    @Rule
    public TemporaryFolder temp = new TemporaryFolder();

    @Test
    public void missingConfigKeepsLock() {
        Assert.assertTrue(AutoInterfaceConfig.shouldHoldMulticastLock(null));
        Assert.assertTrue(
            AutoInterfaceConfig.shouldHoldMulticastLock(new File(temp.getRoot(), "missing"))
        );
    }

    @Test
    public void enabledAutoInterfaceKeepsLock() throws Exception {
        File config = writeConfig(
            "[interfaces]\n"
                + "  [[Default Interface]]\n"
                + "    type = AutoInterface\n"
                + "    enabled = Yes\n"
        );
        Assert.assertTrue(AutoInterfaceConfig.shouldHoldMulticastLock(config));
    }

    @Test
    public void disabledAutoInterfaceDropsLock() throws Exception {
        File config = writeConfig(
            "[interfaces]\n"
                + "  [[Default Interface]]\n"
                + "    type = AutoInterface\n"
                + "    enabled = No\n"
                + "  [[TCP]]\n"
                + "    type = TCPClientInterface\n"
                + "    enabled = Yes\n"
        );
        Assert.assertFalse(AutoInterfaceConfig.shouldHoldMulticastLock(config));
    }

    @Test
    public void omittedEnabledDoesNotCount() {
        Assert.assertFalse(
            AutoInterfaceConfig.hasEnabledAutoInterface(
                "[[Auto]]\n  type = AutoInterface\n"
            )
        );
    }

    @Test
    public void interfaceEnabledKeyCounts() {
        Assert.assertTrue(
            AutoInterfaceConfig.hasEnabledAutoInterface(
                "[[Auto]]\n  type = AutoInterface\n  interface_enabled = true\n"
            )
        );
    }

    private File writeConfig(String text) throws Exception {
        File config = temp.newFile("config");
        Files.write(config.toPath(), text.getBytes(StandardCharsets.UTF_8));
        return config;
    }
}

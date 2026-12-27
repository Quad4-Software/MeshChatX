package com.meshchatx;

import org.junit.Assert;
import org.junit.Test;

public class MeshChatBridgeGateTest {

    @Test
    public void rejectsCallsUntilArmed() {
        MeshChatBridgeGate gate = new MeshChatBridgeGate();
        Assert.assertFalse(gate.allows("token"));
        Assert.assertTrue(gate.arm("token"));
        Assert.assertTrue(gate.allows("token"));
        Assert.assertFalse(gate.allows("other"));
        Assert.assertFalse(gate.arm("second"));
    }

    @Test
    public void resetClearsArmedToken() {
        MeshChatBridgeGate gate = new MeshChatBridgeGate();
        Assert.assertTrue(gate.arm("token"));
        gate.reset();
        Assert.assertFalse(gate.allows("token"));
        Assert.assertTrue(gate.arm("next"));
        Assert.assertTrue(gate.allows("next"));
    }
}

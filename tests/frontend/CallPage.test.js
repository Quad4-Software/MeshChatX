import { flushPromises, mount } from "@vue/test-utils";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import CallPage from "@/components/call/CallPage.vue";
import { useNetworkStore } from "@/js/stores/networkStore";

function setDocumentVisibility(state) {
    Object.defineProperty(document, "visibilityState", {
        configurable: true,
        get: () => state,
    });
    Object.defineProperty(document, "hidden", {
        configurable: true,
        get: () => state === "hidden",
    });
}

describe("CallPage.vue", () => {
    let axiosMock;
    let telephoneStatusActiveCall;

    beforeEach(() => {
        telephoneStatusActiveCall = null;
        axiosMock = {
            get: vi.fn().mockImplementation((url) => {
                const defaultData = {
                    config: {},
                    calls: [],
                    call_history: [],
                    announces: [],
                    voicemails: [],
                    active_call: null,
                    discovery: [],
                    contacts: [],
                    profiles: [],
                    ringtones: [],
                    voicemail: { unread_count: 0 },
                };

                if (url.includes("/api/v1/config"))
                    return Promise.resolve({ data: { config: { telephone_enabled: true } } });
                if (url.includes("/api/v1/telephone/history")) return Promise.resolve({ data: { call_history: [] } });
                if (url.includes("/api/v1/announces")) return Promise.resolve({ data: { announces: [] } });
                if (url.includes("/api/v1/telephone/status")) {
                    return Promise.resolve({ data: { active_call: telephoneStatusActiveCall } });
                }
                if (url.includes("/api/v1/telephone/voicemail/status")) {
                    return Promise.resolve({
                        data: {
                            has_espeak: false,
                            is_recording: false,
                            is_greeting_recording: false,
                            has_greeting: false,
                        },
                    });
                }
                if (url.includes("/api/v1/telephone/voicemails")) {
                    return Promise.resolve({ data: { voicemails: [], unread_count: 0 } });
                }
                if (url.includes("/api/v1/telephone/ringtones/status")) {
                    return Promise.resolve({
                        data: {
                            has_custom_ringtone: false,
                            enabled: true,
                            filename: null,
                            id: null,
                            volume: 0.5,
                        },
                    });
                }
                if (url.includes("/api/v1/telephone/ringtones/") && url.includes("/audio")) {
                    return Promise.resolve({ data: new ArrayBuffer(0) });
                }
                if (url.includes("/api/v1/telephone/ringtones")) {
                    return Promise.resolve({ data: [] });
                }
                if (url.includes("/api/v1/telephone/audio-profiles"))
                    return Promise.resolve({ data: { audio_profiles: [], default_audio_profile_id: null } });
                if (url.includes("/api/v1/telephone/call-modes"))
                    return Promise.resolve({
                        data: {
                            default_call_mode_id: 1,
                            call_modes: [
                                { id: 1, name: "Full Duplex", abbrev: "FDX", is_half_duplex: false },
                                { id: 2, name: "Half Duplex", abbrev: "HDX", is_half_duplex: true },
                            ],
                        },
                    });
                if (url.includes("/api/v1/telephone/contacts/export")) {
                    return Promise.resolve({ data: { contacts: [] } });
                }
                if (url.includes("/api/v1/telephone/contacts/check/")) {
                    return Promise.resolve({ data: { is_contact: false, contact: null } });
                }
                if (url.includes("/api/v1/telephone/contacts")) {
                    return Promise.resolve({ data: { contacts: [], total_count: 0 } });
                }
                if (url.includes("/api/v1/contacts")) return Promise.resolve({ data: { contacts: [] } });

                return Promise.resolve({ data: defaultData });
            }),
            post: vi.fn().mockResolvedValue({ data: {} }),
            patch: vi.fn().mockResolvedValue({ data: {} }),
            delete: vi.fn().mockResolvedValue({ data: {} }),
        };
        window.api = axiosMock;
    });

    let mountedWrappers = [];

    afterEach(() => {
        for (const wrapper of mountedWrappers) {
            if (wrapper.vm) {
                wrapper.vm.audioCtx = null;
                wrapper.vm.visualizerRafId = null;
            }
            wrapper.unmount();
        }
        mountedWrappers = [];
        delete window.api;
        setDocumentVisibility("visible");
    });

    const mountCallPage = (routeQuery = {}) => {
        const wrapper = mount(CallPage, {
            global: {
                mocks: {
                    $t: (key) => key,
                    $route: {
                        query: routeQuery,
                        meta: {},
                    },
                },
                stubs: {
                    MaterialDesignIcon: true,
                    LoadingSpinner: true,
                    LxmfUserIcon: true,
                    Toggle: true,
                    AudioWaveformPlayer: true,
                    RingtoneEditor: true,
                },
            },
        });
        mountedWrappers.push(wrapper);
        return wrapper;
    };

    const countGetRequests = (fragment) =>
        axiosMock.get.mock.calls.filter(([url]) => String(url).includes(fragment)).length;

    it("ignores a late active status after the next poll reports hangup", async () => {
        const wrapper = mountCallPage();
        await flushPromises();
        const call = { hash: "current", status: 6, remote_identity_hash: "ab".repeat(16) };
        wrapper.vm.activeCall = call;
        const pending = Promise.withResolvers();
        axiosMock.get.mockReturnValueOnce(pending.promise).mockResolvedValueOnce({ data: { active_call: null } });
        const stale = wrapper.vm.getStatus();
        await wrapper.vm.getStatus();
        pending.resolve({ data: { active_call: call, web_audio: { enabled: true } } });
        await stale;
        expect(wrapper.vm.activeCall).toBeNull();
        expect(wrapper.vm.isCallEnded).toBe(true);
        expect(wrapper.vm.lastCall.hash).toBe(call.hash);
    });

    it("respects tab query parameter on mount", async () => {
        const wrapper = mountCallPage({ tab: "voicemail" });
        await wrapper.vm.$nextTick();
        expect(wrapper.vm.activeTab).toBe("voicemail");
    });

    it("uses 5s fallback status polling while idle and rearms to 1s for a ringing or active call", async () => {
        vi.useFakeTimers();
        const wrapper = mountCallPage();
        await vi.advanceTimersByTimeAsync(0);

        const idleBaseline = countGetRequests("/api/v1/telephone/status");
        await vi.advanceTimersByTimeAsync(4999);
        expect(countGetRequests("/api/v1/telephone/status")).toBe(idleBaseline);
        await vi.advanceTimersByTimeAsync(1);
        expect(countGetRequests("/api/v1/telephone/status")).toBe(idleBaseline + 1);

        const ringingCall = { status: 4, remote_identity_hash: "ab".repeat(16) };
        telephoneStatusActiveCall = ringingCall;
        wrapper.vm.activeCall = ringingCall;
        await wrapper.vm.$nextTick();
        expect(wrapper.vm.callNeedsFastPolling).toBe(true);
        const activeBaseline = countGetRequests("/api/v1/telephone/status");
        await vi.advanceTimersByTimeAsync(999);
        expect(countGetRequests("/api/v1/telephone/status")).toBe(activeBaseline);
        await vi.advanceTimersByTimeAsync(1);
        expect(countGetRequests("/api/v1/telephone/status")).toBe(activeBaseline + 1);

        telephoneStatusActiveCall = null;
        wrapper.vm.activeCall = null;
        await wrapper.vm.$nextTick();
        expect(wrapper.vm.callNeedsFastPolling).toBe(false);
        const rearmedIdleBaseline = countGetRequests("/api/v1/telephone/status");
        await vi.advanceTimersByTimeAsync(4999);
        expect(countGetRequests("/api/v1/telephone/status")).toBe(rearmedIdleBaseline);
        await vi.advanceTimersByTimeAsync(1);
        expect(countGetRequests("/api/v1/telephone/status")).toBe(rearmedIdleBaseline + 1);
    });

    it("keeps 15s status polling when live transport is ready", async () => {
        vi.useFakeTimers();
        useNetworkStore().liveTransportReady = true;
        const wrapper = mountCallPage();
        await vi.advanceTimersByTimeAsync(0);

        const baseline = countGetRequests("/api/v1/telephone/status");
        await vi.advanceTimersByTimeAsync(14999);
        expect(countGetRequests("/api/v1/telephone/status")).toBe(baseline);
        await vi.advanceTimersByTimeAsync(1);
        expect(countGetRequests("/api/v1/telephone/status")).toBe(baseline + 1);

        wrapper.vm.activeCall = { status: 6, remote_identity_hash: "ab".repeat(16) };
        await wrapper.vm.$nextTick();
        const activeBaseline = countGetRequests("/api/v1/telephone/status");
        await vi.advanceTimersByTimeAsync(999);
        expect(countGetRequests("/api/v1/telephone/status")).toBe(activeBaseline);
        await vi.advanceTimersByTimeAsync(1);
        expect(countGetRequests("/api/v1/telephone/status")).toBe(activeBaseline + 1);
    });

    it("skips status and history poll ticks while the document is hidden", async () => {
        vi.useFakeTimers();
        setDocumentVisibility("hidden");
        mountCallPage();
        await vi.advanceTimersByTimeAsync(0);

        const statusBaseline = countGetRequests("/api/v1/telephone/status");
        const historyBaseline = countGetRequests("/api/v1/telephone/history");
        await vi.advanceTimersByTimeAsync(10000);
        expect(countGetRequests("/api/v1/telephone/status")).toBe(statusBaseline);
        expect(countGetRequests("/api/v1/telephone/history")).toBe(historyBaseline);

        setDocumentVisibility("visible");
        await vi.advanceTimersByTimeAsync(5000);
        expect(countGetRequests("/api/v1/telephone/status")).toBe(statusBaseline + 1);
        expect(countGetRequests("/api/v1/telephone/history")).toBe(historyBaseline);
        await vi.advanceTimersByTimeAsync(25000);
        expect(countGetRequests("/api/v1/telephone/history")).toBe(historyBaseline + 1);
    });

    it("polls history every 10s while a call is active", async () => {
        vi.useFakeTimers();
        const wrapper = mountCallPage();
        await vi.advanceTimersByTimeAsync(0);
        const active = { status: 6, remote_identity_hash: "ab".repeat(16) };
        telephoneStatusActiveCall = active;
        wrapper.vm.activeCall = active;
        await wrapper.vm.$nextTick();
        const historyBaseline = countGetRequests("/api/v1/telephone/history");
        await vi.advanceTimersByTimeAsync(9999);
        expect(countGetRequests("/api/v1/telephone/history")).toBe(historyBaseline);
        await vi.advanceTimersByTimeAsync(1);
        expect(countGetRequests("/api/v1/telephone/history")).toBe(historyBaseline + 1);
    });

    it("performs optimistic mute updates", async () => {
        const wrapper = mountCallPage();
        await wrapper.vm.$nextTick();

        // Setup active call
        wrapper.vm.activeCall = {
            status: 6, // ESTABLISHED
            is_mic_muted: false,
            is_speaker_muted: false,
        };
        await wrapper.vm.$nextTick();

        // Toggle mic
        await wrapper.vm.toggleMicrophone();

        // Should be muted immediately (optimistic)
        expect(wrapper.vm.activeCall.is_mic_muted).toBe(true);
        expect(axiosMock.post).toHaveBeenCalledWith(expect.stringContaining("/api/v1/telephone/mute-transmit"));
    });

    it("switches duplex mode and drives PTT squelch", async () => {
        const wrapper = mountCallPage();
        await flushPromises();

        wrapper.vm.activeCall = {
            status: 6,
            is_half_duplex: false,
            call_mode_id: 1,
            is_ptt_active: false,
        };
        axiosMock.post.mockResolvedValueOnce({
            data: { mode_id: 2, is_half_duplex: true, is_ptt_active: false },
        });

        await wrapper.vm.switchCallMode(2);
        expect(axiosMock.post).toHaveBeenCalledWith(expect.stringContaining("/api/v1/telephone/switch-call-mode/2"));
        expect(wrapper.vm.activeCall.is_half_duplex).toBe(true);

        axiosMock.post.mockResolvedValueOnce({ data: { is_ptt_active: true } });
        await wrapper.vm.setPttActive(true);
        expect(axiosMock.post).toHaveBeenCalledWith("/api/v1/telephone/ptt", { active: true });
        expect(wrapper.vm.localPttActive).toBe(true);
    });

    it("renders tabs correctly", async () => {
        const wrapper = mountCallPage();
        await wrapper.vm.$nextTick();

        // The tabs are hardcoded strings: Phone, Phonebook, Voicemail, Contacts
        expect(wrapper.text()).toContain("Phone");
        expect(wrapper.text()).toContain("Phonebook");
        expect(wrapper.text()).toContain("Voicemail");
        expect(wrapper.text()).toContain("Contacts");
    });

    it("switches tabs when clicked", async () => {
        const wrapper = mountCallPage();
        await wrapper.vm.$nextTick();

        // Initial tab should be phone
        expect(wrapper.vm.activeTab).toBe("phone");

        // Click Phonebook tab
        const buttons = wrapper.findAll("button");
        const phonebookTab = buttons.find((b) => b.text() === "Phonebook");
        if (phonebookTab) {
            await phonebookTab.trigger("click");
            expect(wrapper.vm.activeTab).toBe("phonebook");
        } else {
            throw new Error("Phonebook tab not found");
        }
    });

    it("displays 'New Call' UI by default when no active call", async () => {
        const wrapper = mountCallPage();
        await flushPromises();

        expect(wrapper.text()).toContain("New Call");
        expect(wrapper.find('input[type="text"]').exists()).toBe(true);
    });

    it("renders call hops and interface metadata below address", async () => {
        const wrapper = mountCallPage();
        await flushPromises();
        wrapper.vm.activeCall = {
            status: 6,
            remote_identity_hash: "ab".repeat(16),
            remote_identity_name: "Path Test",
            path_hops: 3,
            path_interface: "Default Interface",
            tx_packets: 303,
            rx_packets: 289,
            tx_bytes: 35 * 1024,
            rx_bytes: 82 * 1024,
        };
        await wrapper.vm.$nextTick();

        expect(wrapper.text()).toContain("3 hops");
        expect(wrapper.text()).toContain("Default Interface");
        expect(wrapper.text()).toContain("call.tx_packets");
        expect(wrapper.text()).toContain("303");
        expect(wrapper.text()).toContain("call.rx_packets");
        expect(wrapper.text()).toContain("289");
        expect(wrapper.text()).toContain("call.tx_data");
        expect(wrapper.text()).toContain("35 KB");
        expect(wrapper.text()).toContain("call.rx_data");
        expect(wrapper.text()).toContain("82 KB");
        expect(wrapper.text()).toContain("call.full_duplex");
    });

    it("attempts to place a call when 'Call' button is clicked", async () => {
        const wrapper = mountCallPage();
        await flushPromises();

        const input = wrapper.find('input[type="text"]');
        await input.setValue("test-destination");

        // Find Call button - it's hardcoded "Call"
        const buttons = wrapper.findAll("button");
        const callButton = buttons.find((b) => b.text() === "Call");
        if (callButton) {
            await callButton.trigger("click");
            // CallPage.vue uses window.api.post(`/api/v1/telephone/call/${hashToCall}`)
            expect(axiosMock.post).toHaveBeenCalledWith(
                expect.stringContaining("/api/v1/telephone/call/test-destination")
            );
        } else {
            throw new Error("Call button not found");
        }
    });

    // Keep in sync with tests/backend/test_lxst_telephony_profiles_contract.py
    const LXST_TELEPHONY_AUDIO_PROFILES_CONTRACT = {
        default_audio_profile_id: 64,
        audio_profiles: [
            { id: 16, name: "Ultra Low Bandwidth" },
            { id: 32, name: "Very Low Bandwidth" },
            { id: 48, name: "Low Bandwidth" },
            { id: 64, name: "Medium Quality" },
            { id: 80, name: "High Quality" },
            { id: 96, name: "Super High Quality" },
            { id: 112, name: "Ultra Low Latency" },
            { id: 128, name: "Low Latency" },
        ],
    };

    it("getAudioProfiles maps API default and profile list (LXST contract)", async () => {
        const wrapper = mountCallPage();
        await wrapper.vm.$nextTick();
        axiosMock.get.mockResolvedValueOnce({ data: LXST_TELEPHONY_AUDIO_PROFILES_CONTRACT });
        await wrapper.vm.getAudioProfiles();
        expect(wrapper.vm.audioProfiles).toEqual(LXST_TELEPHONY_AUDIO_PROFILES_CONTRACT.audio_profiles);
        expect(wrapper.vm.selectedAudioProfileId).toBe(64);
    });

    it("toggleDoNotDisturb patches config", async () => {
        const wrapper = mountCallPage();
        await wrapper.vm.$nextTick();
        wrapper.vm.config = { do_not_disturb_enabled: false };
        await wrapper.vm.toggleDoNotDisturb(true);
        expect(axiosMock.patch).toHaveBeenCalledWith(expect.stringContaining("/api/v1/config"), {
            do_not_disturb_enabled: true,
        });
    });

    it("toggleAllowCallsFromContactsOnly patches config", async () => {
        const wrapper = mountCallPage();
        await wrapper.vm.$nextTick();
        wrapper.vm.config = { telephone_allow_calls_from_contacts_only: false };
        await wrapper.vm.toggleAllowCallsFromContactsOnly(true);
        expect(axiosMock.patch).toHaveBeenCalledWith(expect.stringContaining("/api/v1/config"), {
            telephone_allow_calls_from_contacts_only: true,
        });
    });

    it("call extracts 32-char RNS hash from pasted text", async () => {
        const wrapper = mountCallPage();
        await wrapper.vm.$nextTick();
        const hash32 = "ab".repeat(16);
        await wrapper.vm.call(`Call me at ${hash32} please`);
        expect(axiosMock.post).toHaveBeenCalledWith(`/api/v1/telephone/call/${hash32}`);
    });

    it("addContactFromHistory prefers identity hash over destination hashes", async () => {
        const wrapper = mountCallPage();
        await wrapper.vm.$nextTick();
        await wrapper.vm.addContactFromHistory({
            remote_identity_name: "Sam",
            remote_identity_hash: "aa".repeat(16),
            remote_destination_hash: "bb".repeat(16),
            remote_telephony_hash: "cc".repeat(16),
        });
        expect(wrapper.vm.contactForm.remote_identity_hash).toBe("aa".repeat(16));
        expect(wrapper.vm.contactForm.lxmf_address).toBe("bb".repeat(16));
        expect(wrapper.vm.contactForm.lxst_address).toBe("cc".repeat(16));
    });

    it("toggleTelephoneAnnounceEnabled patches config", async () => {
        const wrapper = mountCallPage();
        await wrapper.vm.$nextTick();
        wrapper.vm.config = { telephone_announce_enabled: true };
        await wrapper.vm.toggleTelephoneAnnounceEnabled(false);
        expect(axiosMock.patch).toHaveBeenCalledWith(expect.stringContaining("/api/v1/config"), {
            telephone_announce_enabled: false,
        });
    });

    it("ensureWebAudio stops when server reports web audio disabled", async () => {
        const wrapper = mountCallPage();
        await wrapper.vm.$nextTick();
        wrapper.vm.config = { telephone_web_audio_enabled: true };
        wrapper.vm.activeCall = { status: 6 };
        const wsClose = vi.fn();
        wrapper.vm.audioWs = {
            close: wsClose,
            onopen: null,
            onmessage: null,
            onerror: null,
            onclose: null,
        };
        await wrapper.vm.ensureWebAudio({ enabled: false });
        expect(wsClose).toHaveBeenCalled();
        expect(wrapper.vm.audioWs).toBeNull();
    });

    it("ensureWebAudio stops when no active call despite server enabled", async () => {
        const wrapper = mountCallPage();
        await wrapper.vm.$nextTick();
        wrapper.vm.config = { telephone_web_audio_enabled: false };
        wrapper.vm.activeCall = null;
        const wsClose = vi.fn();
        wrapper.vm.audioWs = {
            close: wsClose,
            onopen: null,
            onmessage: null,
            onerror: null,
            onclose: null,
        };
        await wrapper.vm.ensureWebAudio({ enabled: true });
        expect(wsClose).toHaveBeenCalled();
        expect(wrapper.vm.audioWs).toBeNull();
    });

    it("ensureWebAudio starts when server enabled and call active even if config flag false", async () => {
        const wrapper = mountCallPage();
        await wrapper.vm.$nextTick();
        wrapper.vm.config = { telephone_web_audio_enabled: false };
        wrapper.vm.activeCall = { status: 6 };
        const getUserMedia = vi.fn().mockResolvedValue({ getTracks: () => [{ stop: vi.fn() }] });
        Object.defineProperty(navigator, "mediaDevices", {
            configurable: true,
            value: {
                getUserMedia,
                enumerateDevices: vi.fn().mockResolvedValue([]),
            },
        });
        try {
            await wrapper.vm.ensureWebAudio({ enabled: true, frame_ms: 48 });
            expect(getUserMedia).toHaveBeenCalled();
            expect(wrapper.vm.audioFrameMs).toBe(48);
        } finally {
            Reflect.deleteProperty(navigator, "mediaDevices");
        }
    });

    it("ensureWebAudio starts when bridge enabled and call active", async () => {
        const wrapper = mountCallPage();
        await wrapper.vm.$nextTick();
        wrapper.vm.config = { telephone_web_audio_enabled: true };
        wrapper.vm.activeCall = { status: 6 };
        const getUserMedia = vi.fn().mockResolvedValue({ getTracks: () => [{ stop: vi.fn() }] });
        Object.defineProperty(navigator, "mediaDevices", {
            configurable: true,
            value: {
                getUserMedia,
                enumerateDevices: vi.fn().mockResolvedValue([]),
            },
        });
        try {
            await wrapper.vm.ensureWebAudio({ enabled: true, frame_ms: 48 });
            expect(getUserMedia).toHaveBeenCalled();
            expect(wrapper.vm.audioFrameMs).toBe(48);
        } finally {
            Reflect.deleteProperty(navigator, "mediaDevices");
        }
    });

    it("ensureWebAudio stops when no active call", async () => {
        const wrapper = mountCallPage();
        await wrapper.vm.$nextTick();
        wrapper.vm.config = { telephone_web_audio_enabled: true };
        wrapper.vm.activeCall = null;
        const wsClose = vi.fn();
        wrapper.vm.audioWs = {
            close: wsClose,
            onopen: null,
            onmessage: null,
            onerror: null,
            onclose: null,
        };
        await wrapper.vm.ensureWebAudio({ enabled: true });
        expect(wsClose).toHaveBeenCalled();
        expect(wrapper.vm.audioWs).toBeNull();
    });

    it("onToggleWebAudio enabling without active call still runs microphone preflight", async () => {
        const wrapper = mountCallPage();
        await flushPromises();
        wrapper.vm.config = { telephone_web_audio_enabled: false };
        wrapper.vm.activeCall = null;
        const getUserMedia = vi.fn().mockResolvedValue({ getTracks: () => [{ stop: vi.fn() }] });
        Object.defineProperty(navigator, "mediaDevices", {
            configurable: true,
            value: {
                getUserMedia,
                enumerateDevices: vi.fn().mockResolvedValue([]),
            },
        });
        const patch = vi.spyOn(window.api, "patch").mockResolvedValue({
            data: { config: { telephone_web_audio_enabled: true } },
        });
        try {
            await wrapper.vm.onToggleWebAudio(true);
            expect(getUserMedia).toHaveBeenCalled();
            expect(patch).toHaveBeenCalledWith(expect.any(String), { telephone_web_audio_enabled: true });
        } finally {
            Reflect.deleteProperty(navigator, "mediaDevices");
            patch.mockRestore();
        }
    });

    it("onToggleWebAudio enabling during active call runs microphone preflight", async () => {
        const wrapper = mountCallPage();
        await flushPromises();
        wrapper.vm.config = { telephone_web_audio_enabled: false };
        wrapper.vm.activeCall = { status: 6 };
        const getUserMedia = vi.fn().mockResolvedValue({ getTracks: () => [{ stop: vi.fn() }] });
        Object.defineProperty(navigator, "mediaDevices", {
            configurable: true,
            value: {
                getUserMedia,
                enumerateDevices: vi.fn().mockResolvedValue([]),
            },
        });
        const patch = vi.spyOn(window.api, "patch").mockResolvedValue({
            data: { config: { telephone_web_audio_enabled: true } },
        });
        try {
            await wrapper.vm.onToggleWebAudio(true);
            expect(getUserMedia).toHaveBeenCalled();
            expect(patch).toHaveBeenCalledWith(expect.any(String), { telephone_web_audio_enabled: true });
            expect(wrapper.vm.webAudioMicReady).toBe(true);
        } finally {
            Reflect.deleteProperty(navigator, "mediaDevices");
            patch.mockRestore();
        }
    });

    it("getUserMediaWithMicFallback clears stale device id and retries wide open", async () => {
        const wrapper = mountCallPage();
        await flushPromises();
        wrapper.vm.selectedAudioInputId = "gone";
        wrapper.vm.audioInputDevices = [{ kind: "audioinput", deviceId: "gone" }];
        const err = new Error("over");
        err.name = "OverconstrainedError";
        const fakeStream = { getTracks: () => [{ stop: vi.fn() }] };
        const getUserMedia = vi.fn().mockRejectedValueOnce(err).mockResolvedValueOnce(fakeStream);
        const mediaDevices = { getUserMedia, enumerateDevices: vi.fn().mockResolvedValue([]) };
        const stream = await wrapper.vm.getUserMediaWithMicFallback(mediaDevices);
        expect(getUserMedia).toHaveBeenCalledTimes(2);
        expect(wrapper.vm.selectedAudioInputId).toBe("__meshchat_default_in__");
        expect(stream).toBe(fakeStream);
    });

    it("requestAudioPermission prompts getUserMedia with bare audio first", async () => {
        const wrapper = mountCallPage();
        await flushPromises();
        const stop = vi.fn();
        const getUserMedia = vi.fn().mockResolvedValue({ getTracks: () => [{ stop }] });
        const enumerateDevices = vi
            .fn()
            .mockResolvedValue([{ kind: "audiooutput", deviceId: "", label: "", groupId: "" }]);
        const mediaDevicesDescriptor = Object.getOwnPropertyDescriptor(navigator, "mediaDevices");
        Object.defineProperty(navigator, "mediaDevices", {
            configurable: true,
            value: { getUserMedia, enumerateDevices },
        });
        try {
            await expect(wrapper.vm.requestAudioPermission()).resolves.toBe(true);
            expect(getUserMedia).toHaveBeenCalledTimes(1);
            expect(getUserMedia.mock.calls[0][0]).toEqual({ audio: true });
            expect(stop).toHaveBeenCalled();
            expect(enumerateDevices).toHaveBeenCalled();
        } finally {
            if (mediaDevicesDescriptor) {
                Object.defineProperty(navigator, "mediaDevices", mediaDevicesDescriptor);
            } else {
                Reflect.deleteProperty(navigator, "mediaDevices");
            }
        }
    });

    it("requestAudioPermission does not retry with processing constraints after NotFoundError", async () => {
        const wrapper = mountCallPage();
        await flushPromises();
        const notFound = new Error("missing");
        notFound.name = "NotFoundError";
        const getUserMedia = vi.fn().mockRejectedValue(notFound);
        Object.defineProperty(navigator, "mediaDevices", {
            configurable: true,
            value: {
                getUserMedia,
                enumerateDevices: vi.fn().mockResolvedValue([]),
            },
        });
        try {
            await expect(wrapper.vm.requestAudioPermission()).resolves.toBe(false);
            expect(getUserMedia).toHaveBeenCalledTimes(1);
            expect(getUserMedia.mock.calls[0][0]).toEqual({ audio: true });
        } finally {
            Reflect.deleteProperty(navigator, "mediaDevices");
        }
    });

    it("requestAudioPermission refuses insecure contexts without calling getUserMedia", async () => {
        const wrapper = mountCallPage();
        await flushPromises();
        const getUserMedia = vi.fn();
        Object.defineProperty(navigator, "mediaDevices", {
            configurable: true,
            value: { getUserMedia, enumerateDevices: vi.fn() },
        });
        const secureDesc = Object.getOwnPropertyDescriptor(window, "isSecureContext");
        Object.defineProperty(window, "isSecureContext", {
            configurable: true,
            value: false,
        });
        try {
            await expect(wrapper.vm.requestAudioPermission()).resolves.toBe(false);
            expect(getUserMedia).not.toHaveBeenCalled();
        } finally {
            if (secureDesc) {
                Object.defineProperty(window, "isSecureContext", secureDesc);
            } else {
                Reflect.deleteProperty(window, "isSecureContext");
            }
        }
    });

    it("resolveMissingMicErrorKey prefers permission-needed when prompt is pending", async () => {
        const wrapper = mountCallPage();
        await flushPromises();
        const permsDesc = Object.getOwnPropertyDescriptor(navigator, "permissions");
        Object.defineProperty(navigator, "permissions", {
            configurable: true,
            value: {
                query: vi.fn().mockResolvedValue({ state: "prompt" }),
            },
        });
        try {
            await expect(wrapper.vm.resolveMissingMicErrorKey()).resolves.toBe("call.microphone_permission_needed");
        } finally {
            if (permsDesc) {
                Object.defineProperty(navigator, "permissions", permsDesc);
            } else {
                Reflect.deleteProperty(navigator, "permissions");
            }
        }
    });

    it("pickWebAudioMicConstraints includes browser audio processing hints", async () => {
        const wrapper = mountCallPage();
        await flushPromises();
        wrapper.vm.selectedAudioInputId = "mic-1";
        wrapper.vm.audioInputDevices = [{ kind: "audioinput", deviceId: "mic-1" }];
        const mediaDevices = { enumerateDevices: vi.fn().mockResolvedValue([]) };

        const constraints = wrapper.vm.pickWebAudioMicConstraints(mediaDevices);
        expect(constraints.audio.echoCancellation).toBe(true);
        expect(constraints.audio.noiseSuppression).toBe(true);
        expect(constraints.audio.autoGainControl).toBe(true);
        expect(constraints.audio.deviceId).toEqual({ exact: "mic-1" });
    });

    it("pickWebAudioMicConstraints uses bare audio for Default selection", async () => {
        const wrapper = mountCallPage();
        await flushPromises();
        wrapper.vm.selectedAudioInputId = "__meshchat_default_in__";
        const constraints = wrapper.vm.pickWebAudioMicConstraints({
            enumerateDevices: vi.fn().mockResolvedValue([]),
        });
        expect(constraints).toEqual({ audio: true });
    });

    it("pickWebAudioMicConstraints uses bare audio when no device is selected", async () => {
        const wrapper = mountCallPage();
        await flushPromises();
        wrapper.vm.selectedAudioInputId = null;
        const constraints = wrapper.vm.pickWebAudioMicConstraints({
            enumerateDevices: vi.fn().mockResolvedValue([]),
        });
        expect(constraints).toEqual({ audio: true });
    });

    it("startWebAudio skips a second attempt after a blocked failure", async () => {
        const wrapper = mountCallPage();
        await flushPromises();
        wrapper.vm.config = { telephone_web_audio_enabled: true };
        wrapper.vm.activeCall = { status: 6 };
        wrapper.vm.webAudioStartBlocked = true;
        const getMedia = vi.spyOn(wrapper.vm, "getMediaDevicesApi");
        await wrapper.vm.startWebAudio();
        expect(getMedia).not.toHaveBeenCalled();
    });

    it("startWebAudio uses MeshChatXAndroid native bridge when platform is android", async () => {
        const wrapper = mountCallPage();
        await flushPromises();
        window.MeshChatXAndroid = {
            getPlatform: () => "android",
            startTelephoneNativeAudio: vi.fn(() => "ok"),
            stopTelephoneNativeAudio: vi.fn(),
            isTelephoneNativeAudioAvailable: vi.fn(() => true),
        };
        try {
            wrapper.vm.config = { telephone_web_audio_enabled: false };
            wrapper.vm.activeCall = { status: 6 };
            await wrapper.vm.startWebAudio();
            expect(window.MeshChatXAndroid.startTelephoneNativeAudio).toHaveBeenCalled();
            expect(wrapper.vm.useAndroidNativeTelephone).toBe(true);
            expect(wrapper.vm.androidNativeTelephoneListener).toBeTypeOf("function");
        } finally {
            delete window.MeshChatXAndroid;
        }
    });

    it("startWebAudio disables bridge when media devices API is missing", async () => {
        const wrapper = mountCallPage();
        await flushPromises();
        wrapper.vm.config = { telephone_web_audio_enabled: true };
        wrapper.vm.activeCall = { status: 6 };
        const wsClose = vi.fn();
        wrapper.vm.audioWs = {
            close: wsClose,
            onopen: null,
            onmessage: null,
            onerror: null,
            onclose: null,
        };
        const patch = vi.spyOn(window.api, "patch").mockResolvedValue({
            data: { config: { telephone_web_audio_enabled: false } },
        });
        const mediaDevicesDescriptor = Object.getOwnPropertyDescriptor(navigator, "mediaDevices");
        Object.defineProperty(navigator, "mediaDevices", {
            configurable: true,
            value: undefined,
        });

        try {
            await wrapper.vm.startWebAudio();
            expect(wrapper.vm.config.telephone_web_audio_enabled).toBe(false);
            expect(patch).toHaveBeenCalledWith(expect.any(String), { telephone_web_audio_enabled: false });
            expect(wsClose).toHaveBeenCalled();
            expect(wrapper.vm.audioWs).toBeNull();
        } finally {
            patch.mockRestore();
            if (mediaDevicesDescriptor) {
                Object.defineProperty(navigator, "mediaDevices", mediaDevicesDescriptor);
            } else {
                Reflect.deleteProperty(navigator, "mediaDevices");
            }
        }
    });

    it("requestAudioPermission returns false when media devices API is missing", async () => {
        const wrapper = mountCallPage();
        await flushPromises();
        const mediaDevicesDescriptor = Object.getOwnPropertyDescriptor(navigator, "mediaDevices");
        Object.defineProperty(navigator, "mediaDevices", {
            configurable: true,
            value: undefined,
        });

        try {
            await expect(wrapper.vm.requestAudioPermission()).resolves.toBe(false);
        } finally {
            if (mediaDevicesDescriptor) {
                Object.defineProperty(navigator, "mediaDevices", mediaDevicesDescriptor);
            } else {
                Reflect.deleteProperty(navigator, "mediaDevices");
            }
        }
    });

    it("refreshAudioDevices uses default placeholders when media devices API is missing", async () => {
        const wrapper = mountCallPage();
        await flushPromises();
        wrapper.vm.audioInputDevices = [{ kind: "audioinput", deviceId: "old-in" }];
        wrapper.vm.audioOutputDevices = [{ kind: "audiooutput", deviceId: "old-out" }];
        const mediaDevicesDescriptor = Object.getOwnPropertyDescriptor(navigator, "mediaDevices");
        Object.defineProperty(navigator, "mediaDevices", {
            configurable: true,
            value: undefined,
        });

        try {
            await wrapper.vm.refreshAudioDevices();
            expect(wrapper.vm.audioInputDevices).toEqual([
                {
                    deviceId: "__meshchat_default_in__",
                    kind: "audioinput",
                    label: "Default",
                    groupId: "",
                },
            ]);
            expect(wrapper.vm.audioOutputDevices).toEqual([
                {
                    deviceId: "__meshchat_default_out__",
                    kind: "audiooutput",
                    label: "Default",
                    groupId: "",
                },
            ]);
        } finally {
            if (mediaDevicesDescriptor) {
                Object.defineProperty(navigator, "mediaDevices", mediaDevicesDescriptor);
            } else {
                Reflect.deleteProperty(navigator, "mediaDevices");
            }
        }
    });

    it("ensureWebAudio tears down websocket stream when call is no longer active", async () => {
        const wrapper = mountCallPage();
        await flushPromises();
        wrapper.vm.config = { telephone_web_audio_enabled: true };
        wrapper.vm.activeCall = null;
        const wsClose = vi.fn();
        wrapper.vm.audioWs = {
            onopen: vi.fn(),
            onmessage: vi.fn(),
            onerror: vi.fn(),
            onclose: vi.fn(),
            close: wsClose,
        };
        const sourceDisconnect = vi.fn();
        wrapper.vm.audioSourceNode = { disconnect: sourceDisconnect };
        const workletDisconnect = vi.fn();
        wrapper.vm.audioWorkletNode = {
            port: { onmessage: vi.fn() },
            disconnect: workletDisconnect,
        };
        const stopTrack = vi.fn();
        wrapper.vm.audioStream = { getTracks: () => [{ stop: stopTrack }] };
        const ctxClose = vi.fn().mockResolvedValue(undefined);
        wrapper.vm.audioCtx = { state: "running", close: ctxClose };

        await wrapper.vm.ensureWebAudio({ enabled: true });

        expect(wsClose).toHaveBeenCalledTimes(1);
        expect(sourceDisconnect).toHaveBeenCalledTimes(1);
        expect(workletDisconnect).toHaveBeenCalledTimes(1);
        expect(stopTrack).toHaveBeenCalledTimes(1);
        expect(ctxClose).toHaveBeenCalledTimes(1);
        expect(wrapper.vm.audioWs).toBeNull();
    });

    it("getContacts maps telephone contacts list and hydrates visuals", async () => {
        const wrapper = mountCallPage();
        await flushPromises();
        const hash = "ab".repeat(16);
        wrapper.vm.activeCall = { remote_identity_hash: hash };
        axiosMock.get.mockResolvedValueOnce({
            data: {
                contacts: [{ id: 1, name: "Sam", remote_identity_hash: hash, custom_image: "avatar.png" }],
                total_count: 2,
            },
        });
        await wrapper.vm.getContacts();
        expect(wrapper.vm.contacts[0].name).toBe("Sam");
        expect(wrapper.vm.activeCall.custom_image).toBe("avatar.png");
    });

    it("getVoicemails maps voicemails and unread_count", async () => {
        const wrapper = mountCallPage();
        await flushPromises();
        axiosMock.get.mockResolvedValueOnce({
            data: {
                voicemails: [{ id: 9, remote_identity_hash: "cd".repeat(16), is_read: 0 }],
                unread_count: 1,
            },
        });
        await wrapper.vm.getVoicemails();
        expect(wrapper.vm.voicemails).toHaveLength(1);
        expect(wrapper.vm.unreadVoicemailsCount).toBe(1);
    });

    it("getRingtones stores API array on ringtones", async () => {
        const wrapper = mountCallPage();
        await flushPromises();
        axiosMock.get.mockResolvedValueOnce({
            data: [
                {
                    id: 1,
                    filename: "x.opus",
                    display_name: "Test",
                    is_primary: true,
                    created_at: "2024-01-01",
                },
            ],
        });
        await wrapper.vm.getRingtones();
        expect(wrapper.vm.ringtones).toHaveLength(1);
        expect(wrapper.vm.ringtones[0].filename).toBe("x.opus");
    });

    it("getVoicemailStatus stores voicemail status payload", async () => {
        const wrapper = mountCallPage();
        await flushPromises();
        axiosMock.get.mockResolvedValueOnce({
            data: {
                has_espeak: true,
                is_recording: false,
                is_greeting_recording: false,
                has_greeting: true,
            },
        });
        await wrapper.vm.getVoicemailStatus();
        expect(wrapper.vm.voicemailStatus.has_greeting).toBe(true);
    });

    it("getRingtoneStatus stores ringtone status payload", async () => {
        const wrapper = mountCallPage();
        await flushPromises();
        axiosMock.get.mockResolvedValueOnce({
            data: {
                has_custom_ringtone: true,
                enabled: true,
                filename: "ring.opus",
                id: 3,
                volume: 0.8,
            },
        });
        await wrapper.vm.getRingtoneStatus();
        expect(wrapper.vm.ringtoneStatus.id).toBe(3);
        expect(wrapper.vm.ringtoneStatus.volume).toBe(0.8);
    });

    it("resizeAudioVisualizerCanvas scales dimensions for responsive density", async () => {
        const wrapper = mountCallPage();
        await flushPromises();
        const canvas = { clientWidth: 320, clientHeight: 80, width: 0, height: 0 };

        const ok = wrapper.vm.resizeAudioVisualizerCanvas(canvas);
        expect(ok).toBe(true);
        expect(canvas.width).toBeGreaterThanOrEqual(320);
        expect(canvas.height).toBeGreaterThanOrEqual(80);
    });

    it("android native level events feed tx/rx visualizer levels", async () => {
        const wrapper = mountCallPage();
        await flushPromises();
        wrapper.vm.localAudioLevel = 0;
        wrapper.vm.remoteAudioLevel = 0;
        wrapper.vm._bindAndroidNativeTelephone();

        try {
            window.dispatchEvent(
                new CustomEvent("meshchatx-native-telephone-audio", {
                    detail: { kind: "levels", tx_level: 0.45, rx_level: 82 },
                })
            );
            expect(wrapper.vm.localAudioLevel).toBeGreaterThan(0.4);
            expect(wrapper.vm.remoteAudioLevel).toBeGreaterThan(0.8);
        } finally {
            wrapper.vm._unbindAndroidNativeTelephone();
        }
    });

    it("playRemotePcm updates RX visualizer level from incoming PCM", async () => {
        const wrapper = mountCallPage();
        await flushPromises();
        const connect = vi.fn();
        const start = vi.fn();
        wrapper.vm.audioCtx = {
            createBuffer: vi.fn(() => ({ copyToChannel: vi.fn() })),
            createBufferSource: vi.fn(() => ({ connect, start, buffer: null })),
            destination: {},
        };
        wrapper.vm.selectedAudioOutputId = "__meshchat_default_out__";
        wrapper.vm.remoteAudioLevel = 0;

        const pcm = new Int16Array([0, 4000, -9000, 12000, -15000, 8000]);
        wrapper.vm.playRemotePcm(pcm.buffer);

        expect(wrapper.vm.remoteAudioLevel).toBeGreaterThan(0);
        expect(connect).toHaveBeenCalled();
        expect(start).toHaveBeenCalled();
    });

    it("updateVisualizerFromCallStats animates levels without web audio bridge", async () => {
        const wrapper = mountCallPage();
        await flushPromises();
        wrapper.vm.audioWs = null;
        wrapper.vm.useAndroidNativeTelephone = false;
        wrapper.vm.localAudioLevel = 0;
        wrapper.vm.remoteAudioLevel = 0;
        wrapper.vm.prevCallTxBytes = 1000;
        wrapper.vm.prevCallRxBytes = 2000;

        wrapper.vm.updateVisualizerFromCallStats(
            { hash: "aa", status: 6, tx_bytes: 3000, rx_bytes: 4500 },
            { hash: "aa", status: 6, tx_bytes: 1000, rx_bytes: 2000 }
        );

        expect(wrapper.vm.localAudioLevel).toBeGreaterThan(0);
        expect(wrapper.vm.remoteAudioLevel).toBeGreaterThan(0);
        expect(wrapper.vm.prevCallTxBytes).toBe(3000);
        expect(wrapper.vm.prevCallRxBytes).toBe(4500);
    });

    it("updateVisualizerFromCallStats does not override bridge-provided levels", async () => {
        const wrapper = mountCallPage();
        await flushPromises();
        wrapper.vm.audioWs = { readyState: 1 };
        wrapper.vm.useAndroidNativeTelephone = false;
        wrapper.vm.localAudioLevel = 0.55;
        wrapper.vm.remoteAudioLevel = 0.42;
        wrapper.vm.prevCallTxBytes = 0;
        wrapper.vm.prevCallRxBytes = 0;

        wrapper.vm.updateVisualizerFromCallStats(
            { hash: "bb", status: 6, tx_bytes: 9999, rx_bytes: 8888 },
            { hash: "bb", status: 6, tx_bytes: 0, rx_bytes: 0 }
        );

        expect(wrapper.vm.localAudioLevel).toBe(0.55);
        expect(wrapper.vm.remoteAudioLevel).toBe(0.42);
        expect(wrapper.vm.prevCallTxBytes).toBe(9999);
        expect(wrapper.vm.prevCallRxBytes).toBe(8888);
    });

    describe("callMinimized", () => {
        it("defaults to false", async () => {
            const wrapper = mountCallPage();
            await flushPromises();
            expect(wrapper.vm.callMinimized).toBe(false);
        });

        it("toggles to true when minimize button clicked", async () => {
            const wrapper = mountCallPage();
            await flushPromises();
            wrapper.vm.activeCall = { status: 6, remote_identity_name: "Test" };
            await wrapper.vm.$nextTick();
            wrapper.vm.callMinimized = true;
            await wrapper.vm.$nextTick();
            expect(wrapper.vm.callMinimized).toBe(true);
        });

        it("shows settings panel when minimized", async () => {
            const wrapper = mountCallPage();
            await flushPromises();
            wrapper.vm.activeCall = { status: 6, remote_identity_name: "Test" };
            await wrapper.vm.$nextTick();
            wrapper.vm.callMinimized = true;
            await wrapper.vm.$nextTick();
            // When minimized, settings should be visible (active call UI hidden)
            const phoneTab = wrapper.find("#dnd-toggle");
            expect(phoneTab.exists()).toBe(true);
        });

        it("restores full UI on expand", async () => {
            const wrapper = mountCallPage();
            await flushPromises();
            wrapper.vm.activeCall = { status: 6, remote_identity_name: "Test" };
            await wrapper.vm.$nextTick();
            wrapper.vm.callMinimized = true;
            await wrapper.vm.$nextTick();
            wrapper.vm.callMinimized = false;
            await wrapper.vm.$nextTick();
            expect(wrapper.vm.callMinimized).toBe(false);
        });
    });

    describe("web audio required (headless / Android)", () => {
        it("reference: required status forces webAudioBridgeEnabled and blocks disable", async () => {
            const wrapper = mountCallPage();
            await flushPromises();
            wrapper.vm.config = { telephone_enabled: true, telephone_web_audio_enabled: false };
            await wrapper.vm.ensureWebAudio({
                enabled: true,
                required: true,
                frame_ms: 60,
            });
            expect(wrapper.vm.webAudioBridgeRequired).toBe(true);
            expect(wrapper.vm.webAudioBridgeEnabled).toBe(true);
            await wrapper.vm.onToggleWebAudio(false);
            expect(wrapper.vm.webAudioBridgeEnabled).toBe(true);
        });
    });

    it("stops a microphone stream that resolves after CallPage unmounts", async () => {
        const wrapper = mountCallPage();
        await flushPromises();
        wrapper.vm.config = { telephone_web_audio_enabled: true };
        wrapper.vm.activeCall = { status: 6 };
        let resolveStream;
        const stop = vi.fn();
        const pending = new Promise((resolve) => {
            resolveStream = resolve;
        });
        const originalMediaDevices = Object.getOwnPropertyDescriptor(navigator, "mediaDevices");
        Object.defineProperty(navigator, "mediaDevices", {
            configurable: true,
            value: {
                getUserMedia: vi.fn(() => pending),
                enumerateDevices: vi.fn().mockResolvedValue([]),
            },
        });
        try {
            const starting = wrapper.vm.startWebAudio();
            await flushPromises();
            const idx = mountedWrappers.indexOf(wrapper);
            if (idx >= 0) {
                mountedWrappers.splice(idx, 1);
            }
            wrapper.unmount();
            resolveStream({ getTracks: () => [{ stop }] });
            await starting;
            await flushPromises();
            expect(stop).toHaveBeenCalled();
        } finally {
            if (originalMediaDevices) {
                Object.defineProperty(navigator, "mediaDevices", originalMediaDevices);
            } else {
                Reflect.deleteProperty(navigator, "mediaDevices");
            }
        }
    });
});

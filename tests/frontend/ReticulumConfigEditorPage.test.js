import { mount, flushPromises } from "@vue/test-utils";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import ReticulumConfigEditorPage from "@/components/tools/ReticulumConfigEditorPage.vue";
import DialogUtils from "@/js/DialogUtils";
import GlobalEmitter from "@/js/GlobalEmitter";
import { EMITTER_EVENTS } from "@/js/constants";
import { useInterfaceChangesStore } from "@/js/stores/interfaceChangesStore.js";

vi.mock("@/js/DialogUtils", () => ({
    default: {
        confirm: vi.fn(),
        alert: vi.fn(),
        prompt: vi.fn(),
    },
}));

const SAMPLE_CONFIG =
    "[reticulum]\n  enable_transport = False\n\n[interfaces]\n  [[Default Interface]]\n    type = AutoInterface\n";
const DEFAULT_CONFIG =
    "[reticulum]\n  enable_transport = False\n\n[interfaces]\n  [[Default Interface]]\n    type = AutoInterface\n    enabled = true\n";
const CONFIG_PATH = "/tmp/.reticulum/config";

describe("ReticulumConfigEditorPage.vue", () => {
    let axiosMock;

    beforeEach(() => {
        axiosMock = {
            get: vi.fn(),
            put: vi.fn(),
            post: vi.fn(),
        };
        window.api = axiosMock;

        axiosMock.get.mockResolvedValue({
            data: { content: SAMPLE_CONFIG, path: CONFIG_PATH },
        });
        axiosMock.put.mockResolvedValue({
            data: { message: "Reticulum config saved", path: CONFIG_PATH },
        });
        axiosMock.post.mockImplementation((url) => {
            if (url === "/api/v1/reticulum/config/reset") {
                return Promise.resolve({
                    data: {
                        message: "Reticulum config restored to defaults",
                        content: DEFAULT_CONFIG,
                        path: CONFIG_PATH,
                    },
                });
            }
            if (url === "/api/v1/reticulum/reload") {
                return Promise.resolve({
                    data: { message: "Reticulum reloaded successfully" },
                });
            }
            return Promise.resolve({ data: {} });
        });

        useInterfaceChangesStore().hasPendingInterfaceChanges = false;
        if (!useInterfaceChangesStore().modifiedInterfaceNames) {
            useInterfaceChangesStore().modifiedInterfaceNames = new Set();
        }
        useInterfaceChangesStore().modifiedInterfaceNames.clear();
    });

    afterEach(() => {
        delete window.api;
        vi.clearAllMocks();
    });

    const mountPage = () => {
        return mount(ReticulumConfigEditorPage, {
            global: {
                mocks: {
                    $t: (key) => key,
                },
                stubs: {
                    MaterialDesignIcon: {
                        template: '<div class="mdi-stub" :data-icon-name="iconName"></div>',
                        props: ["iconName"],
                    },
                },
            },
        });
    };

    function buttonWithText(wrapper, text) {
        const button = wrapper.findAll("button").find((candidate) => candidate.text().includes(text));
        expect(button, `button containing ${text}`).toBeTruthy();
        return button;
    }

    function editorValue(wrapper) {
        return wrapper.get("textarea").element.value;
    }

    async function openVersions(wrapper) {
        await buttonWithText(wrapper, "tools.reticulum_config_editor.versions").trigger("click");
        await flushPromises();
    }

    it("loads the current config on mount and shows the path", async () => {
        const wrapper = mountPage();
        await flushPromises();

        expect(axiosMock.get).toHaveBeenCalledWith("/api/v1/reticulum/config/raw");
        expect(editorValue(wrapper)).toBe(SAMPLE_CONFIG);
        expect(wrapper.text()).not.toContain("tools.reticulum_config_editor.unsaved");
        expect(wrapper.text()).toContain(CONFIG_PATH);
        expect(wrapper.text()).toContain("tools.reticulum_config_editor.title");
        const editorShell = wrapper.find(".relative.flex-1");
        expect(editorShell.exists()).toBe(true);
        expect(wrapper.find("textarea").classes()).toContain("absolute");
    });

    it("marks the editor as dirty when the textarea changes", async () => {
        const wrapper = mountPage();
        await flushPromises();
        expect(buttonWithText(wrapper, "tools.reticulum_config_editor.save").attributes("disabled")).toBeDefined();

        await wrapper.find("textarea").setValue(SAMPLE_CONFIG + "\n# my edit\n");

        expect(buttonWithText(wrapper, "tools.reticulum_config_editor.save").attributes("disabled")).toBeUndefined();
        expect(wrapper.text()).toContain("tools.reticulum_config_editor.unsaved");
    });

    it("saves config and shows the restart banner after success", async () => {
        const wrapper = mountPage();
        await flushPromises();

        const newContent = SAMPLE_CONFIG + "\n# edit\n";
        await wrapper.find("textarea").setValue(newContent);
        await buttonWithText(wrapper, "tools.reticulum_config_editor.save").trigger("click");
        await flushPromises();

        expect(axiosMock.put).toHaveBeenCalledWith("/api/v1/reticulum/config/raw", { content: newContent });
        expect(useInterfaceChangesStore().hasPendingInterfaceChanges).toBe(true);
        expect(wrapper.text()).toContain("tools.reticulum_config_editor.restart_required");
    });

    it("does not save when the editor is not dirty", async () => {
        const wrapper = mountPage();
        await flushPromises();

        expect(buttonWithText(wrapper, "tools.reticulum_config_editor.save").attributes("disabled")).toBeDefined();
        expect(axiosMock.put).not.toHaveBeenCalled();
    });

    it("restores defaults after confirmation", async () => {
        DialogUtils.confirm.mockResolvedValue(true);
        const wrapper = mountPage();
        await flushPromises();

        await buttonWithText(wrapper, "tools.reticulum_config_editor.restore_defaults").trigger("click");
        await flushPromises();

        expect(DialogUtils.confirm).toHaveBeenCalled();
        expect(axiosMock.post).toHaveBeenCalledWith("/api/v1/reticulum/config/reset");
        expect(editorValue(wrapper)).toBe(DEFAULT_CONFIG);
        expect(wrapper.text()).not.toContain("tools.reticulum_config_editor.unsaved");
        expect(wrapper.text()).toContain("tools.reticulum_config_editor.restart_required");
        expect(useInterfaceChangesStore().hasPendingInterfaceChanges).toBe(true);
    });

    it("does not restore defaults if the user cancels", async () => {
        DialogUtils.confirm.mockResolvedValue(false);
        const wrapper = mountPage();
        await flushPromises();

        await buttonWithText(wrapper, "tools.reticulum_config_editor.restore_defaults").trigger("click");
        await flushPromises();

        expect(axiosMock.post).not.toHaveBeenCalledWith("/api/v1/reticulum/config/reset");
        expect(editorValue(wrapper)).toBe(SAMPLE_CONFIG);
    });

    it("reloads RNS and clears the restart banner", async () => {
        const wrapper = mountPage();
        await flushPromises();
        await wrapper.find("textarea").setValue(SAMPLE_CONFIG + "\n# edit\n");
        await buttonWithText(wrapper, "tools.reticulum_config_editor.save").trigger("click");
        await flushPromises();
        expect(wrapper.text()).toContain("tools.reticulum_config_editor.restart_required");

        await buttonWithText(wrapper, "tools.reticulum_config_editor.restart_now").trigger("click");
        await flushPromises();

        expect(axiosMock.post).toHaveBeenCalledWith("/api/v1/reticulum/reload");
        expect(wrapper.text()).not.toContain("tools.reticulum_config_editor.restart_required");
        expect(useInterfaceChangesStore().hasPendingInterfaceChanges).toBe(false);
    });

    it("discards unsaved changes back to the original content", async () => {
        const wrapper = mountPage();
        await flushPromises();

        await wrapper.find("textarea").setValue("[reticulum]\n[interfaces]\n# changed");
        expect(wrapper.text()).toContain("tools.reticulum_config_editor.unsaved");

        await buttonWithText(wrapper, "tools.reticulum_config_editor.discard").trigger("click");

        expect(editorValue(wrapper)).toBe(SAMPLE_CONFIG);
        expect(wrapper.text()).not.toContain("tools.reticulum_config_editor.unsaved");
    });

    it("shows an error toast when load fails", async () => {
        axiosMock.get.mockRejectedValueOnce({
            response: { data: { error: "boom" } },
        });
        const wrapper = mountPage();
        await flushPromises();
        expect(editorValue(wrapper)).toBe("");
    });

    it("loads versions when the versions panel is toggled", async () => {
        axiosMock.get.mockImplementation((url) => {
            if (url === "/api/v1/reticulum/config/versions") {
                return Promise.resolve({
                    data: {
                        versions: [
                            {
                                id: "20250101T000000-abcdef12",
                                created_at: "2025-01-01T00:00:00Z",
                                label: "before save",
                                size: 120,
                            },
                        ],
                    },
                });
            }
            return Promise.resolve({ data: { content: SAMPLE_CONFIG, path: CONFIG_PATH } });
        });
        const wrapper = mountPage();
        await flushPromises();

        expect(wrapper.text()).not.toContain("before save");
        await openVersions(wrapper);

        expect(axiosMock.get).toHaveBeenCalledWith("/api/v1/reticulum/config/versions");
        expect(wrapper.text()).toContain("before save");
    });

    it("previews a version into the editor without saving", async () => {
        axiosMock.get.mockImplementation((url) => {
            if (url === "/api/v1/reticulum/config/versions") {
                return Promise.resolve({
                    data: { versions: [{ id: "v1", created_at: "", label: "x", size: 1 }] },
                });
            }
            if (url === "/api/v1/reticulum/config/versions/v1") {
                return Promise.resolve({ data: { version: { content: DEFAULT_CONFIG } } });
            }
            return Promise.resolve({ data: { content: SAMPLE_CONFIG, path: CONFIG_PATH } });
        });
        const wrapper = mountPage();
        await flushPromises();
        await openVersions(wrapper);

        await buttonWithText(wrapper, "tools.reticulum_config_editor.preview").trigger("click");
        await flushPromises();

        expect(editorValue(wrapper)).toBe(DEFAULT_CONFIG);
        expect(wrapper.text()).toContain("tools.reticulum_config_editor.unsaved");
        expect(axiosMock.put).not.toHaveBeenCalled();
    });

    it("restores a version after confirmation and marks restart pending", async () => {
        DialogUtils.confirm.mockResolvedValue(true);
        axiosMock.get.mockImplementation((url) => {
            if (url === "/api/v1/reticulum/config/versions") {
                return Promise.resolve({
                    data: { versions: [{ id: "v1", created_at: "", label: "x", size: 1 }] },
                });
            }
            return Promise.resolve({ data: { content: SAMPLE_CONFIG, path: CONFIG_PATH } });
        });
        axiosMock.post.mockImplementation((url) => {
            if (url === "/api/v1/reticulum/config/versions/v1/restore") {
                return Promise.resolve({
                    data: { message: "Reticulum config restored", content: DEFAULT_CONFIG, path: CONFIG_PATH },
                });
            }
            return Promise.resolve({ data: {} });
        });
        const wrapper = mountPage();
        await flushPromises();
        await openVersions(wrapper);

        await buttonWithText(wrapper, "tools.reticulum_config_editor.restore_version").trigger("click");
        await flushPromises();

        expect(DialogUtils.confirm).toHaveBeenCalled();
        expect(axiosMock.post).toHaveBeenCalledWith("/api/v1/reticulum/config/versions/v1/restore");
        expect(editorValue(wrapper)).toBe(DEFAULT_CONFIG);
        expect(wrapper.text()).not.toContain("tools.reticulum_config_editor.unsaved");
        expect(wrapper.text()).toContain("tools.reticulum_config_editor.restart_required");
        expect(useInterfaceChangesStore().hasPendingInterfaceChanges).toBe(true);
    });

    it("does not restore a version when the user cancels", async () => {
        DialogUtils.confirm.mockResolvedValue(false);
        axiosMock.get.mockImplementation((url) => {
            if (url === "/api/v1/reticulum/config/versions") {
                return Promise.resolve({
                    data: { versions: [{ id: "v1", created_at: "", label: "x", size: 1 }] },
                });
            }
            return Promise.resolve({ data: { content: SAMPLE_CONFIG, path: CONFIG_PATH } });
        });
        const wrapper = mountPage();
        await flushPromises();
        await openVersions(wrapper);

        await buttonWithText(wrapper, "tools.reticulum_config_editor.restore_version").trigger("click");
        await flushPromises();

        expect(axiosMock.post).not.toHaveBeenCalledWith("/api/v1/reticulum/config/versions/v1/restore");
        expect(editorValue(wrapper)).toBe(SAMPLE_CONFIG);
    });

    it("reloads reticulum config after an identity switch", async () => {
        const wrapper = mountPage();
        await flushPromises();
        expect(editorValue(wrapper)).toBe(SAMPLE_CONFIG);

        const nextConfig = "[reticulum]\n  enable_transport = True\n";
        axiosMock.get.mockResolvedValue({
            data: { content: nextConfig, path: "/tmp/.reticulum/identity-b" },
        });
        GlobalEmitter.emit(EMITTER_EVENTS.IDENTITY_SWITCHED, { identity_hash: "id-b" });
        await flushPromises();
        expect(editorValue(wrapper)).toBe(nextConfig);
        expect(wrapper.text()).toContain("/tmp/.reticulum/identity-b");
    });
});

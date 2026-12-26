import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ContactsPage from "@/components/contacts/ContactsPage.vue";
import WebSocketConnection from "@/js/WebSocketConnection";
import ToastUtils from "@/js/ToastUtils";
import GlobalEmitter from "@/js/GlobalEmitter";
import { EMITTER_EVENTS } from "@/js/constants";

vi.mock("@/js/WebSocketConnection", () => ({
    default: {
        on: vi.fn(),
        off: vi.fn(),
        send: vi.fn(),
    },
}));

vi.mock("@/js/ToastUtils", () => ({
    default: {
        success: vi.fn(),
        error: vi.fn(),
        warning: vi.fn(),
        info: vi.fn(),
        loading: vi.fn(),
        dismiss: vi.fn(),
    },
}));

vi.mock("qrcode", () => ({
    default: {
        toDataURL: vi.fn().mockResolvedValue("data:image/png;base64,test"),
    },
}));

describe("ContactsPage.vue", () => {
    let axiosMock;
    const mountedWrappers = [];

    beforeEach(() => {
        vi.clearAllMocks();
        axiosMock = {
            get: vi.fn(),
            post: vi.fn(),
            delete: vi.fn(),
        };
        window.api = axiosMock;

        axiosMock.get.mockImplementation((url) => {
            if (url === "/api/v1/config") {
                return Promise.resolve({
                    data: {
                        config: {
                            lxmf_address_hash: "a".repeat(32),
                            identity_public_key: "b".repeat(128),
                        },
                    },
                });
            }
            if (url === "/api/v1/telephone/contacts/export") {
                return Promise.resolve({ data: { contacts: [] } });
            }
            if (url.startsWith("/api/v1/telephone/contacts/check/")) {
                return Promise.resolve({ data: { is_contact: false, contact: null } });
            }
            if (
                url === "/api/v1/telephone/contacts" ||
                (typeof url === "string" && url.startsWith("/api/v1/telephone/contacts?"))
            ) {
                return Promise.resolve({ data: { contacts: [], total_count: 0 } });
            }
            return Promise.resolve({ data: {} });
        });
    });

    afterEach(() => {
        while (mountedWrappers.length) {
            mountedWrappers.pop()?.unmount();
        }
        delete window.api;
    });

    const mountPage = () => {
        const wrapper = mount(ContactsPage, {
            global: {
                mocks: {
                    $t: (key) => key,
                },
                stubs: {
                    MaterialDesignIcon: true,
                    QrScannerDialog: true,
                },
            },
        });
        mountedWrappers.push(wrapper);
        return wrapper;
    };

    it("parses lxma URI correctly", () => {
        const wrapper = mountPage();
        const result = wrapper.vm.parseLxmaUri(`lxma://${"c".repeat(32)}:${"d".repeat(128)}`);
        expect(result.destinationHash).toBe("c".repeat(32));
        expect(result.publicKeyHex).toBe("d".repeat(128));
    });

    it("adds contact using manual destination hash", async () => {
        const wrapper = mountPage();
        await wrapper.vm.$nextTick();
        wrapper.vm.newContactInput = "e".repeat(32);
        wrapper.vm.newContactName = "Test Contact";

        await wrapper.vm.submitAddContact();

        expect(axiosMock.post).toHaveBeenCalledWith("/api/v1/telephone/contacts", {
            name: "Test Contact",
            lxmf_address: "e".repeat(32),
        });
    });

    it("uses websocket ingest for lxma URI input", async () => {
        const wrapper = mountPage();
        await wrapper.vm.$nextTick();
        wrapper.vm.newContactInput = `lxma://${"f".repeat(32)}:${"1".repeat(128)}`;

        await wrapper.vm.submitAddContact();

        expect(WebSocketConnection.send).toHaveBeenCalledWith(
            JSON.stringify({
                type: "lxm.ingest_uri",
                uri: `lxma://${"f".repeat(32)}:${"1".repeat(128)}`,
            })
        );
        expect(axiosMock.post).not.toHaveBeenCalled();
    });

    it("exports contacts via GET /api/v1/telephone/contacts/export", async () => {
        const wrapper = mountPage();
        await wrapper.vm.$nextTick();

        await wrapper.vm.exportContacts();

        expect(axiosMock.get).toHaveBeenCalledWith("/api/v1/telephone/contacts/export");
    });

    it("imports contacts via POST /api/v1/telephone/contacts/import", async () => {
        const wrapper = mountPage();
        await wrapper.vm.$nextTick();
        axiosMock.post.mockResolvedValue({ data: { added: 2, skipped: 0 } });

        await wrapper.vm.importContacts([
            { name: "A", remote_identity_hash: "a".repeat(32) },
            { name: "B", remote_identity_hash: "b".repeat(32) },
        ]);

        expect(axiosMock.post).toHaveBeenCalledWith("/api/v1/telephone/contacts/import", {
            contacts: [
                { name: "A", remote_identity_hash: "a".repeat(32) },
                { name: "B", remote_identity_hash: "b".repeat(32) },
            ],
        });
    });

    it("export and import buttons call the contacts APIs", async () => {
        axiosMock.get.mockImplementation((url) => {
            if (url === "/api/v1/config") {
                return Promise.resolve({
                    data: {
                        config: {
                            lxmf_address_hash: "a".repeat(32),
                            identity_public_key: "b".repeat(128),
                        },
                    },
                });
            }
            if (url === "/api/v1/telephone/contacts/export") {
                return Promise.resolve({ data: { contacts: [] } });
            }
            if (
                url === "/api/v1/telephone/contacts" ||
                (typeof url === "string" && url.startsWith("/api/v1/telephone/contacts?"))
            ) {
                return Promise.resolve({
                    data: {
                        contacts: [{ id: 1, name: "One", remote_identity_hash: "c".repeat(32) }],
                        total_count: 1,
                    },
                });
            }
            return Promise.resolve({ data: {} });
        });
        const wrapper = mountPage();
        await flushPromises();
        const exportButton = wrapper.get('button[title="contacts.export_contacts"]');
        const importButton = wrapper.get('button[title="contacts.import_contacts"]');
        await exportButton.trigger("click");
        await flushPromises();
        expect(axiosMock.get).toHaveBeenCalledWith("/api/v1/telephone/contacts/export");
        await importButton.trigger("click");
        await wrapper.vm.$nextTick();
        expect(wrapper.vm.isImportDialogOpen).toBe(true);
    });

    it("opens the add-contact dialog from the mobile action", async () => {
        const wrapper = mountPage();
        await wrapper.vm.$nextTick();
        const mobileFab = wrapper.get('button[title="contacts.add_contact"]');
        await mobileFab.trigger("click");
        await wrapper.vm.$nextTick();
        expect(wrapper.vm.isAddDialogOpen).toBe(true);
        expect(wrapper.find('input[placeholder="contacts.contact_name_placeholder"]').exists()).toBe(true);
    });

    it("getContacts maps total_count from telephone contacts API", async () => {
        axiosMock.get.mockImplementation((url) => {
            if (url === "/api/v1/config") {
                return Promise.resolve({
                    data: {
                        config: {
                            lxmf_address_hash: "a".repeat(32),
                            identity_public_key: "b".repeat(128),
                        },
                    },
                });
            }
            if (
                url === "/api/v1/telephone/contacts" ||
                (typeof url === "string" && url.startsWith("/api/v1/telephone/contacts?"))
            ) {
                return Promise.resolve({
                    data: {
                        contacts: [{ id: 1, name: "One", remote_identity_hash: "c".repeat(32) }],
                        total_count: 42,
                    },
                });
            }
            if (url === "/api/v1/telephone/contacts/export") {
                return Promise.resolve({ data: { contacts: [] } });
            }
            if (url.startsWith("/api/v1/telephone/contacts/check/")) {
                return Promise.resolve({ data: { is_contact: false, contact: null } });
            }
            return Promise.resolve({ data: {} });
        });
        const wrapper = mountPage();
        await flushPromises();
        expect(wrapper.vm.totalContactsCount).toBe(42);
        expect(wrapper.vm.contacts).toHaveLength(1);
        expect(wrapper.vm.contacts[0].name).toBe("One");
    });

    it("toasts failed_load_contacts when contacts GET fails", async () => {
        axiosMock.get.mockImplementation((url) => {
            if (url === "/api/v1/config") {
                return Promise.resolve({
                    data: {
                        config: {
                            lxmf_address_hash: "a".repeat(32),
                            identity_public_key: "b".repeat(128),
                        },
                    },
                });
            }
            if (
                url === "/api/v1/telephone/contacts" ||
                (typeof url === "string" && url.startsWith("/api/v1/telephone/contacts?"))
            ) {
                return Promise.reject(
                    Object.assign(new Error("HTTP 500"), {
                        response: { status: 500, data: { error: "boom" } },
                    })
                );
            }
            return Promise.resolve({ data: {} });
        });

        mountPage();
        await flushPromises();
        await vi.waitFor(() => expect(ToastUtils.error).toHaveBeenCalledWith("contacts.failed_load_contacts"));
    });

    it("does not add again when the hash is already a contact", async () => {
        const hash = "d".repeat(32);
        axiosMock.get.mockImplementation((url) => {
            if (url === "/api/v1/config") {
                return Promise.resolve({
                    data: { config: { lxmf_address_hash: "a".repeat(32) } },
                });
            }
            if (url.startsWith("/api/v1/telephone/contacts/check/")) {
                return Promise.resolve({
                    data: { is_contact: true, contact: { id: 9, name: "Ivan" } },
                });
            }
            if (
                url === "/api/v1/telephone/contacts" ||
                (typeof url === "string" && url.startsWith("/api/v1/telephone/contacts?"))
            ) {
                return Promise.resolve({ data: { contacts: [], total_count: 0 } });
            }
            return Promise.resolve({ data: {} });
        });
        const wrapper = mountPage();
        await flushPromises();
        wrapper.vm.newContactInput = hash;
        wrapper.vm.newContactName = "Anonymous Peer";
        axiosMock.post.mockClear();

        await wrapper.vm.submitAddContact();

        expect(axiosMock.post).not.toHaveBeenCalled();
        expect(ToastUtils.info).toHaveBeenCalledWith("contacts.contact_already_exists");
    });

    it("reloads contacts after an identity switch", async () => {
        let contacts = [{ id: 1, name: "Old Peer", remote_identity_hash: "a".repeat(32) }];
        axiosMock.get.mockImplementation((url) => {
            if (url === "/api/v1/config") {
                return Promise.resolve({
                    data: {
                        config: {
                            lxmf_address_hash: "a".repeat(32),
                            identity_public_key: "b".repeat(128),
                        },
                    },
                });
            }
            if (
                url === "/api/v1/telephone/contacts" ||
                (typeof url === "string" && url.startsWith("/api/v1/telephone/contacts?"))
            ) {
                return Promise.resolve({ data: { contacts, total_count: contacts.length } });
            }
            return Promise.resolve({ data: {} });
        });
        const wrapper = mountPage();
        await flushPromises();
        expect(wrapper.text()).toContain("Old Peer");

        contacts = [{ id: 2, name: "New Peer", remote_identity_hash: "b".repeat(32) }];
        GlobalEmitter.emit(EMITTER_EVENTS.IDENTITY_SWITCHED, { identity_hash: "id-b" });
        await flushPromises();
        expect(wrapper.text()).toContain("New Peer");
        expect(wrapper.text()).not.toContain("Old Peer");
    });
});

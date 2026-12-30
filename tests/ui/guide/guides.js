/**
 * Declarative guide catalog for docs screenshots/clips.
 *
 * Each guide produces one or more annotated stills (.webp) and optional
 * animated clips (.webp/.gif) under docs/assets/guides/<id>/.
 *
 * Guide:
 *   id       guide slug -> docs/assets/guides/<id>/
 *   path     hash route ("/messages/...")
 *   ready    ready signal (see tests/ui/ready.js kinds)
 *   readyKind, readyName   for role locators
 *   themes   themes to capture (default ["dark"])
 *   factor   "desktop" | "mobile" (default "desktop")
 *   shots    [{ name, actions?(page), annotations, caption? }]
 *   clips    [{ name, actions(page), fps?, format?: "webp"|"gif" }]
 *
 * actions run before the shot/clip is captured. Annotations use
 * applyGuideAnnotations kinds (box, spotlight, blur, arrow, caption).
 */

const CONFIRM_DIALOG = 'div[role="alertdialog"]';
const CONFIRM_PANEL = `${CONFIRM_DIALOG} > div.relative`;
const UPDATES_SECTION = "xpath=//section[.//h2[normalize-space()='Updates']]";
const PLUGINS_SECTION = "xpath=//section[.//h2[normalize-space()='Plugins']]";
const APPEARANCE_SECTION =
    "xpath=//section[contains(@class,'settings-section')][.//h2[normalize-space()='Appearance']]";

async function scrollSelectorToTop(page, selector, top = 190) {
    await page
        .locator(selector)
        .first()
        .evaluate((el, targetTop) => {
            const scrollParent = el.closest(".overflow-y-auto") || document.scrollingElement;
            const delta = el.getBoundingClientRect().top - targetTop;
            if (scrollParent) scrollParent.scrollTop += delta;
        }, top)
        .catch(() => {});
    await page.waitForTimeout(300);
}

async function openMapInternetConfirm(page) {
    await page.locator('[data-testid="map-connectivity-toggle"]').click({ timeout: 5000 });
    await page.locator(CONFIRM_DIALOG).waitFor({ state: "visible", timeout: 10000 });
}

async function openTranslatorCatalogConfirm(page) {
    await page.locator('button:has-text("Download packs")').first().click({ timeout: 5000 });
    await page.locator(CONFIRM_DIALOG).waitFor({ state: "visible", timeout: 10000 });
}

async function cancelInternetConfirm(page) {
    await page
        .locator("[data-confirm-cancel]")
        .first()
        .click({ timeout: 3000 })
        .catch(() => {});
    await page
        .locator(CONFIRM_DIALOG)
        .waitFor({ state: "hidden", timeout: 3000 })
        .catch(() => {});
}

async function openFirstNomadFavourite(page) {
    const favourite = page.locator(".favourite-card").first();
    await favourite.click({ timeout: 5000 });
    await page.locator(".nomad-browser-chrome").waitFor({ state: "visible", timeout: 10000 });
    await page.waitForTimeout(700);
}

async function prepareTranslatorOverview(page) {
    await page.locator('textarea[placeholder="Enter text to translate..."]').fill("Hello mesh network.");
    await page
        .evaluate(() => {
            const input = document.querySelector('textarea[placeholder="Enter text to translate..."]');
            for (let instance = input?.__vueParentComponent; instance; instance = instance.parent) {
                for (const state of [instance.setupState, instance.ctx, instance.exposed]) {
                    if (state && "outputText" in state) {
                        state.outputText = "Hola, red de malla.";
                        return true;
                    }
                }
            }
            return false;
        })
        .catch(() => false);
    await page.waitForTimeout(250);
}

async function openRelayLobby(page) {
    const lobby = page.locator('.relay-hub-card li:has-text("lobby")').first();
    if (!(await lobby.isVisible().catch(() => false))) {
        await page
            .locator(".relay-hub-card button")
            .first()
            .click({ timeout: 3000 })
            .catch(() => {});
    }
    await lobby.click({ timeout: 3000 }).catch(() => {});
    await page
        .locator(".composer-pill")
        .waitFor({ state: "visible", timeout: 7000 })
        .catch(() => {});
    await page.waitForTimeout(600);
}

async function prepareUpdatesGuide(page) {
    const root = page.locator(UPDATES_SECTION).first();
    await root
        .locator("h2")
        .first()
        .scrollIntoViewIfNeeded()
        .catch(() => {});
    await page.waitForTimeout(250);
    const enableToggle = root.locator('.setting-toggle input[type="checkbox"]').first();
    if (!(await enableToggle.isChecked().catch(() => true))) {
        await enableToggle.check({ force: true }).catch(() => {});
        const confirm = page.locator(`${CONFIRM_DIALOG} .danger-action`).first();
        if (await confirm.isVisible().catch(() => false)) {
            await confirm.click().catch(() => {});
        }
        await page.waitForTimeout(700);
    }
    await root
        .locator("select")
        .first()
        .waitFor({ state: "visible", timeout: 5000 })
        .catch(() => {});
    await root
        .evaluate((el) => {
            for (let sibling = el.previousElementSibling; sibling; sibling = sibling.previousElementSibling) {
                sibling.style.display = "none";
            }
        })
        .catch(() => {});
    await scrollSelectorToTop(page, `${UPDATES_SECTION} >> css=h2`, 190);
}

const GUIDES = [
    {
        id: "compose-message",
        path: "/messages",
        readyKind: "placeholder",
        ready: /Search \d+ conversations/i,
        themes: ["dark", "light"],
        factor: "desktop",
        shots: [
            {
                name: "01-overview",
                annotations: [
                    {
                        kind: "caption",
                        text: "The Messages home",
                        sub: "Conversations on the left, chat pane on the right",
                        pos: "bottom",
                    },
                    { selector: "text=Conversations", kind: "box", note: "Your conversation list", notePos: "right" },
                    {
                        selector: "xpath=//button[.//span[normalize-space()='Sync Now']]/preceding-sibling::button[1]",
                        kind: "box",
                        badge: 1,
                    },
                ],
            },
            {
                name: "02-compose",
                annotations: [
                    {
                        selector: "xpath=//button[.//span[normalize-space()='Sync Now']]/preceding-sibling::button[1]",
                        kind: "spotlight",
                        note: "Click Compose to start a new conversation",
                        notePos: "bottom",
                    },
                ],
            },
        ],
        clips: [
            {
                name: "compose-open",
                format: "webp",
                fps: 8,
                actions: async (page) => {
                    await page
                        .getByText("Compose", { exact: false })
                        .first()
                        .click()
                        .catch(() => {});
                    await page.waitForTimeout(1200);
                },
            },
        ],
    },
    {
        id: "settings-appearance",
        path: "/settings",
        readyKind: "text",
        ready: "Appearance",
        themes: ["dark", "light"],
        factor: "desktop",
        shots: [
            {
                name: "01-settings",
                actions: async (page) => scrollSelectorToTop(page, "h2:has-text('Appearance')", 190),
                annotations: [
                    {
                        selector: `${APPEARANCE_SECTION} >> css=div[role="radiogroup"]`,
                        kind: "box",
                        badge: 1,
                        note: "Choose light, dark, or system theme",
                        notePos: "right",
                        noteDx: 24,
                    },
                    {
                        selector: `${APPEARANCE_SECTION} >> css=button[role="option"][aria-selected="true"]`,
                        kind: "box",
                        badge: 2,
                        note: "Pick a color preset",
                        notePos: "right",
                        noteDx: 650,
                    },
                    {
                        selector: `${APPEARANCE_SECTION} >> css=input[type="color"]`,
                        kind: "box",
                        note: "Override the accent color",
                        notePos: "right",
                        noteDx: 500,
                    },
                ],
            },
        ],
    },
    {
        id: "contacts-add",
        path: "/contacts",
        readyKind: "text",
        ready: "Ada Lovelace",
        themes: ["dark", "light"],
        factor: "desktop",
        shots: [
            {
                name: "01-contacts",
                annotations: [
                    { kind: "caption", text: "Contacts", sub: "Pinned peers and favourites", pos: "bottom" },
                    {
                        selector: 'button:has-text("Add Contact")',
                        kind: "box",
                        badge: 1,
                        note: "Add or import a contact",
                        notePos: "bottom",
                    },
                    { selector: "text=Ada Lovelace", kind: "box", note: "A synced contact", notePos: "right" },
                ],
            },
        ],
    },
    {
        id: "offline-maps",
        path: "/map",
        readyKind: "testid",
        ready: "map-connectivity-toggle",
        themes: ["dark", "light"],
        factor: "desktop",
        shots: [
            {
                name: "01-map-overview",
                annotations: [
                    {
                        kind: "caption",
                        text: "Offline maps",
                        sub: "Search locally, then choose when online tiles may load",
                        pos: "bottom",
                    },
                    {
                        selector: 'input[placeholder*="WGS84"], input[placeholder*="Search for a location"]',
                        kind: "box",
                        note: "Coordinates work offline. Place search asks before using the geocoder.",
                        notePos: "bottom",
                    },
                    {
                        selector: '[data-testid="map-connectivity-toggle"]',
                        kind: "box",
                        badge: 1,
                        note: "Switch between offline and online map tiles",
                        notePos: "left",
                    },
                    {
                        selector: 'button[title="Maps"]',
                        kind: "box",
                        badge: 2,
                    },
                    {
                        selector: 'button[title="Map Settings"]',
                        kind: "box",
                        badge: 3,
                    },
                ],
            },
            {
                name: "02-online-confirm",
                actions: openMapInternetConfirm,
                afterActions: cancelInternetConfirm,
                annotations: [
                    {
                        selector: CONFIRM_PANEL,
                        kind: "spotlight",
                        note: "MeshChatX names the destination before connecting",
                        notePos: "bottom",
                    },
                    {
                        selector: `xpath=//div[@role='alertdialog']//p[contains(., 's3.quad4.io')]`,
                        kind: "box",
                        note: "The remote host is shown in the prompt",
                        notePos: "left",
                    },
                    {
                        selector: "[data-confirm-cancel]",
                        kind: "box",
                        note: "Cancel keeps offline mode active",
                        notePos: "left",
                    },
                    {
                        selector: `${CONFIRM_DIALOG} .danger-action`,
                        kind: "box",
                        badge: 1,
                        note: "Confirm switches to online tiles",
                        notePos: "right",
                    },
                ],
            },
        ],
    },
    {
        id: "translator",
        path: "/translator",
        readyKind: "text",
        ready: "Pack Library",
        themes: ["dark", "light"],
        factor: "desktop",
        shots: [
            {
                name: "01-translator-overview",
                actions: prepareTranslatorOverview,
                annotations: [
                    {
                        selector: 'button:has-text("Import pack")',
                        kind: "box",
                    },
                    {
                        selector: 'button:has-text("Download packs")',
                        kind: "box",
                        badge: 1,
                        note: "Opening the catalog asks before internet access",
                        notePos: "right",
                    },
                    {
                        selector: "xpath=//label[normalize-space()='Source language']/..",
                        kind: "box",
                        badge: 2,
                    },
                    {
                        selector: "xpath=//label[normalize-space()='Target language']/..",
                        kind: "box",
                        badge: 3,
                    },
                    {
                        selector: 'textarea[placeholder="Enter text to translate..."]',
                        kind: "box",
                        note: "Input text stays on this device",
                        notePos: "bottom",
                        noteDx: 480,
                        noteDy: -95,
                    },
                    {
                        selector: "xpath=//label[normalize-space()='Translation']/following-sibling::div[1]",
                        kind: "box",
                        note: "Translated output appears locally",
                        notePos: "bottom",
                        noteDx: 500,
                        noteDy: -72,
                    },
                ],
            },
            {
                name: "02-catalog-confirm",
                actions: openTranslatorCatalogConfirm,
                afterActions: cancelInternetConfirm,
                annotations: [
                    {
                        selector: CONFIRM_PANEL,
                        kind: "spotlight",
                        note: "The pack catalog is remote, so MeshChatX asks first",
                        notePos: "bottom",
                    },
                    {
                        selector: `xpath=//div[@role='alertdialog']//p[contains(., 's3.quad4.io')]`,
                        kind: "box",
                        note: "The catalog host is shown before download",
                        notePos: "left",
                    },
                    {
                        selector: "[data-confirm-cancel]",
                        kind: "box",
                        note: "Cancel leaves the catalog closed",
                        notePos: "left",
                    },
                    {
                        selector: `${CONFIRM_DIALOG} .danger-action`,
                        kind: "box",
                        badge: 1,
                        note: "Confirm opens the pack catalog",
                        notePos: "right",
                    },
                ],
            },
        ],
    },
    {
        id: "nomad-network",
        path: "/nomadnetwork",
        readyKind: "placeholder",
        ready: /favourites/i,
        themes: ["dark", "light"],
        factor: "desktop",
        shots: [
            {
                name: "01-nomad-browser",
                actions: openFirstNomadFavourite,
                annotations: [
                    {
                        kind: "caption",
                        text: "NomadNet browser",
                        sub: "Favourite nodes on the left, pages and downloads on the right",
                        pos: "bottom",
                    },
                    {
                        selector: 'input[placeholder*="favourites"]',
                        kind: "box",
                    },
                    {
                        selector: ".favourite-card",
                        kind: "box",
                        badge: 1,
                        note: "Select a favourite node to open it",
                        notePos: "right",
                        noteDy: 165,
                    },
                    {
                        selector: ".nomad-browser-chrome",
                        kind: "box",
                    },
                    {
                        selector: ".nomad-url-input",
                        kind: "box",
                        note: "Navigation, address bar, and the download manager live in this toolbar",
                        notePos: "bottom",
                        noteDx: 190,
                    },
                    {
                        selector: ".nomad-crash-tab",
                        kind: "box",
                        note: "The remote page renders here",
                        notePos: "bottom",
                        noteDx: 24,
                        noteDy: -150,
                    },
                ],
            },
        ],
    },
    {
        id: "interfaces-setup",
        path: "/interfaces",
        readyKind: "role",
        ready: "link",
        readyName: /Add Interface/i,
        themes: ["dark", "light"],
        factor: "desktop",
        shots: [
            {
                name: "01-interfaces-overview",
                annotations: [
                    {
                        kind: "caption",
                        text: "Interfaces",
                        sub: "Add transports, search them, and check their live state",
                        pos: "bottom",
                    },
                    {
                        selector: 'a[href$="/interfaces/add"]',
                        kind: "box",
                        badge: 1,
                        note: "Add a new interface",
                        notePos: "bottom",
                    },
                    {
                        selector: 'input[placeholder="Search by name, type, host..."]',
                        kind: "box",
                        note: "Search by interface name, type, or host",
                        notePos: "left",
                    },
                    {
                        selector: ".interface-card",
                        kind: "box",
                        note: "Configured interface card",
                        notePos: "bottom",
                    },
                    {
                        selector: 'button:has-text("Enabled")',
                        kind: "box",
                        note: "Filter interfaces by state",
                        notePos: "bottom",
                    },
                ],
            },
        ],
    },
    {
        id: "relay-chat",
        path: "/relay-chat",
        readyKind: "role",
        ready: "tab",
        readyName: /Connect/i,
        themes: ["dark", "light"],
        factor: "desktop",
        shots: [
            {
                name: "01-relay-overview",
                actions: openRelayLobby,
                annotations: [
                    {
                        selector: ".relay-hub-card",
                        kind: "box",
                        note: "Rooms and live channels",
                        notePos: "bottom",
                        noteDy: 14,
                    },
                    {
                        selector: 'button[title="Disconnect"], button[title="Connect"]',
                        kind: "box",
                        badge: 1,
                    },
                    {
                        selector: '.relay-hub-card li:has-text("lobby")',
                        kind: "box",
                        badge: 2,
                    },
                    {
                        selector: "text=Welcome to the relay demo.",
                        kind: "box",
                        note: "Messages from the live room",
                        notePos: "right",
                    },
                    {
                        selector: ".composer-pill",
                        kind: "box",
                        note: "Write a relay message",
                        notePos: "top",
                        noteDx: 260,
                        noteDy: 78,
                    },
                ],
            },
        ],
    },
    {
        id: "audio-calls",
        path: "/call",
        readyKind: "text",
        ready: "Phonebook",
        themes: ["dark", "light"],
        factor: "desktop",
        shots: [
            {
                name: "01-calls-overview",
                annotations: [
                    {
                        kind: "caption",
                        text: "Audio calls",
                        sub: "Call by identity or choose someone from the phonebook",
                        pos: "bottom",
                    },
                    {
                        selector: 'button:has-text("Phonebook")',
                        kind: "box",
                        note: "Saved callers and speed dial entries",
                        notePos: "bottom",
                    },
                    {
                        selector: "text=New Call",
                        kind: "box",
                    },
                    {
                        selector: 'input[placeholder="Identity hash or name"]',
                        kind: "box",
                        badge: 1,
                        note: "Enter an identity hash or contact name",
                        notePos: "bottom",
                        noteDx: 320,
                        noteDy: -55,
                    },
                    {
                        selector: 'button:has-text("Call")',
                        kind: "box",
                    },
                    {
                        selector: "#dnd-toggle + .toggle-track",
                        kind: "box",
                        note: "Call privacy and availability controls",
                        notePos: "bottom",
                        noteDy: 180,
                    },
                ],
            },
        ],
    },
    {
        id: "network-visualiser",
        path: "/network-visualiser",
        readyKind: "text",
        ready: "Reticulum Mesh",
        themes: ["dark", "light"],
        factor: "desktop",
        shots: [
            {
                name: "01-visualiser-overview",
                annotations: [
                    {
                        kind: "caption",
                        text: "Network visualiser",
                        sub: "Inspect nodes, links, interfaces, and hop distance",
                        pos: "bottom",
                    },
                    {
                        selector: "#network-webgl:not(.hidden), #network:not(.hidden)",
                        kind: "box",
                        note: "Live mesh graph",
                        notePos: "top",
                        noteDx: 430,
                        noteDy: 90,
                    },
                    {
                        selector:
                            "xpath=//span[normalize-space()='Reticulum Mesh']/ancestor::div[contains(@class,'cursor-pointer')][1]",
                        kind: "box",
                        note: "Graph status and refresh controls",
                        notePos: "right",
                        noteDx: 24,
                    },
                    {
                        selector: "#visualiser-engine-select",
                        kind: "box",
                        note: "Choose the render engine",
                        notePos: "right",
                    },
                    {
                        selector: "#hop-filter-slider",
                        kind: "box",
                        badge: 1,
                        note: "Limit the graph by hop count",
                        notePos: "right",
                    },
                    {
                        selector: 'input[placeholder*="Search nodes"]',
                        kind: "box",
                        note: "Find a node in the graph",
                        notePos: "bottom",
                    },
                ],
            },
        ],
    },
    {
        id: "identity-security",
        path: "/identities",
        readyKind: "heading",
        ready: "Identities",
        themes: ["dark", "light"],
        factor: "desktop",
        shots: [
            {
                name: "01-identities-overview",
                annotations: [
                    {
                        kind: "caption",
                        text: "Identities",
                        sub: "Review the active identity, create keys, and keep backups",
                        pos: "bottom",
                    },
                    {
                        selector: "xpath=//h2[normalize-space()='Anonymous Peer']",
                        kind: "box",
                        note: "The identity currently signing and receiving messages",
                        notePos: "right",
                        noteDx: 40,
                    },
                    {
                        selector: ".address-card",
                        kind: "box",
                        note: "Copy the identity hash or LXMF address",
                        notePos: "right",
                        noteDx: 24,
                    },
                    {
                        selector: 'button:has-text("New Identity")',
                        kind: "box",
                        badge: 1,
                        note: "Create a separate identity",
                        notePos: "bottom",
                        noteDx: -120,
                    },
                    {
                        selector: 'button:has-text("Import")',
                        kind: "box",
                    },
                    {
                        selector: 'button:has-text("Backup all")',
                        kind: "box",
                    },
                ],
            },
        ],
    },
    {
        id: "updates-privacy",
        path: "/settings?tab=maintenance",
        readyKind: "text",
        ready: "Enable updates",
        themes: ["dark", "light"],
        factor: "desktop",
        shots: [
            {
                name: "01-updates-privacy",
                actions: prepareUpdatesGuide,
                annotations: [
                    {
                        selector: `${UPDATES_SECTION} >> xpath=.//div[normalize-space()='What will be contacted']/..`,
                        kind: "box",
                        badge: 1,
                    },
                    {
                        selector: `${UPDATES_SECTION} >> css=.setting-toggle`,
                        kind: "box",
                        badge: 2,
                        note: "Nothing is contacted until updates are enabled",
                        notePos: "bottom",
                        noteDx: 12,
                        noteDy: -78,
                    },
                    {
                        selector: `${UPDATES_SECTION} >> css=select`,
                        kind: "box",
                        badge: 3,
                    },
                ],
            },
        ],
    },
    {
        id: "plugins-wasm",
        path: "/settings?tab=plugins",
        readyKind: "text",
        ready: "Drag and drop a plugin ZIP or WASM bundle here",
        themes: ["dark", "light"],
        factor: "desktop",
        shots: [
            {
                name: "01-plugins-wasm",
                actions: async (page) => scrollSelectorToTop(page, `${PLUGINS_SECTION} >> css=h2`, 180),
                annotations: [
                    {
                        selector: `${PLUGINS_SECTION} >> xpath=.//p[normalize-space()='Drag and drop a plugin ZIP or WASM bundle here']/..`,
                        kind: "box",
                        badge: 1,
                        note: "Drop a plugin package here",
                        notePos: "bottom",
                        noteDx: 18,
                        noteDy: -115,
                    },
                    {
                        selector: "text=Choose ZIP or WASM file",
                        kind: "box",
                    },
                    {
                        selector:
                            "xpath=//h3[normalize-space()='Hello Example']/ancestor::div[contains(@class,'rounded-lg')][1]",
                        kind: "box",
                        badge: 2,
                    },
                    {
                        selector: `${PLUGINS_SECTION} >> xpath=.//p[normalize-space()='Permissions']/..`,
                        kind: "box",
                        note: "Permissions are listed before the plugin is trusted",
                        notePos: "bottom",
                        noteDx: 360,
                        noteDy: -175,
                    },
                ],
            },
        ],
    },
];

module.exports = { GUIDES };

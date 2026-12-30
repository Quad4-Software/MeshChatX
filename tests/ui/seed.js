const fs = require("fs");
const os = require("os");
const path = require("path");
const JSZip = require("jszip");
const {
    E2E_BACKEND_ORIGIN,
    E2E_SCROLL_PEER_HASH,
    E2E_SCROLL_ALT_PEER_HASH,
    buildE2eLxmfRow,
    e2ePost,
    e2ePatch,
    ensureE2eCsrf,
    prepareE2eSession,
    seedE2eLongConversationThread,
    seedE2eAltShortConversationThread,
    getE2eLocalLxmfHash,
} = require("../e2e/helpers");
const { waitForBackendReady } = require("./wait-ready");

function padHash(prefix, index, width = 32) {
    const body = `${prefix}${String(index).padStart(4, "0")}`;
    return body.padEnd(width, "0").slice(0, width);
}

/**
 * Seed contacts, favourites, and LXMF threads so list pages have simulated load.
 * @param {import('@playwright/test').APIRequestContext} request
 * @param {{ contactCount?: number, favouriteCount?: number, messageCount?: number }} [opts]
 */
/**
 * Mark the testing/beta channel prompt as seen so the modal never overlays a
 * page under audit (it fires once per fresh identity and wrecks CLS).
 */
async function suppressChannelPrompt(request) {
    try {
        const infoRes = await request.get(`${E2E_BACKEND_ORIGIN}/api/v1/app/info`);
        if (!infoRes.ok()) return;
        const infoBody = await infoRes.json();
        const ai = infoBody?.app_info || {};
        const channel = String(ai.build_channel || "").toLowerCase();
        const version = String(ai.display_version || ai.version || "unknown").trim() || "unknown";
        const short =
            String(ai.git_commit_short || "").trim() ||
            (ai.git_commit ? String(ai.git_commit).slice(0, 7) : "") ||
            "unknown";
        const key = `${channel}:${version}:${short}`;
        await e2ePost(request, `${E2E_BACKEND_ORIGIN}/api/v1/app/channel-prompt/seen`, { key });
    } catch {
        // best effort only
    }
}

/**
 * Switch the persisted UI theme (light/dark) on the E2E backend so the next
 * page load renders under that mode.
 * @param {import('@playwright/test').APIRequestContext} request
 * @param {"light"|"dark"} theme
 */
async function setUiTheme(request, theme) {
    const res = await e2ePatch(request, `${E2E_BACKEND_ORIGIN}/api/v1/config`, { theme });
    if (!res.ok()) {
        throw new Error(`theme switch failed: ${res.status()}`);
    }
}

async function seedUiSimulatedData(request, opts = {}) {
    await waitForBackendReady(request);
    await prepareE2eSession(request);
    await suppressChannelPrompt(request);

    const contactCount = opts.contactCount ?? 40;
    const favouriteCount = opts.favouriteCount ?? 25;
    const messageCount = opts.messageCount ?? 45;

    await seedE2eLongConversationThread(request, { messageCount });
    await seedE2eAltShortConversationThread(request, { messageCount: 12 });

    const contacts = [];
    for (let i = 0; i < contactCount; i++) {
        const hash = padHash("c0", i);
        contacts.push({
            name: `Sim Contact ${i}`,
            remote_identity_hash: hash,
            lxmf_address: hash,
        });
    }
    const contactsRes = await e2ePost(request, `${E2E_BACKEND_ORIGIN}/api/v1/telephone/contacts/import`, { contacts });
    if (!contactsRes.ok()) {
        throw new Error(`contacts import failed: ${contactsRes.status()}`);
    }

    const favourites = [];
    for (let i = 0; i < favouriteCount; i++) {
        favourites.push({
            destination_hash: padHash("n0", i),
            display_name: `Sim Nomad ${i}`,
            aspect: "nomadnetwork.node",
        });
    }
    const favRes = await e2ePost(request, `${E2E_BACKEND_ORIGIN}/api/v1/favourites/import`, {
        favourites,
    });
    if (!favRes.ok()) {
        throw new Error(`favourites import failed: ${favRes.status()}`);
    }

    return {
        contactCount,
        favouriteCount,
        messageCount,
    };
}

const DEMO_PEERS = [
    {
        hash: E2E_SCROLL_PEER_HASH,
        name: "Ada Lovelace",
        icon: { icon_name: "account", fg_color: "#ffffff", bg_color: "#0e7490" },
    },
    {
        hash: E2E_SCROLL_ALT_PEER_HASH,
        name: "Rover Relay",
        icon: { icon_name: "antenna", fg_color: "#ffffff", bg_color: "#7c3aed" },
    },
    {
        hash: padHash("de", 1),
        name: "MeshBot",
        icon: { icon_name: "robot", fg_color: "#111111", bg_color: "#fbbf24" },
    },
];

const DEMO_THREAD_LINES = [
    "Hey, are you seeing the new relay announce?",
    "Yes, latency over LoRa is better than expected.",
    "I pushed the antenna up another meter. RSSI improved a lot.",
    "Nice. Can you still reach the ridge node?",
    "Barely. I get about one announce every few minutes.",
    "Send me a voice note when you are back in range.",
    "Will do. Also try the offline map pack tonight.",
    "Already cached. The map holds up without any uplink.",
];

function livePeerReady() {
    const share = process.env.E2E_PEER_SHARE || path.join(os.tmpdir(), "meshchatx-e2e-peer-share");
    const readyFile = path.join(share, "peer_ready.json");
    if (!fs.existsSync(readyFile)) return null;
    try {
        return JSON.parse(fs.readFileSync(readyFile, "utf8"));
    } catch {
        return null;
    }
}

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Best-effort live relay seed. The default UI stack runs a real peer with an
 * RRC hub. Adding and joining that hub makes relay screenshots show the same
 * connected layout users see after setup. Missing or slow peers only skip the
 * extra seed data; they never fail screenshot capture.
 * @param {import('@playwright/test').APIRequestContext} request
 */
async function seedUiRelayDemo(request) {
    const peer = livePeerReady();
    const hubHash = peer && peer.hub_hash;
    if (!hubHash) return;

    try {
        await e2ePost(request, `${E2E_BACKEND_ORIGIN}/api/v1/rrc/hubs`, {
            hub_hash: hubHash,
            name: "E2E Live Hub",
            connect: true,
        });
    } catch {
        return;
    }

    const deadline = Date.now() + 45000;
    let connected = false;
    while (Date.now() < deadline) {
        try {
            const res = await request.get(`${E2E_BACKEND_ORIGIN}/api/v1/rrc/hubs`);
            if (res.ok()) {
                const body = await res.json();
                const hub = (body.hubs || []).find((h) => (h.hash || h.hub_hash) === hubHash);
                if (hub && (hub.connected || hub.status === 2)) {
                    connected = true;
                    break;
                }
            }
        } catch {
            // keep polling until the deadline
        }
        await sleep(750);
    }

    try {
        await e2ePost(request, `${E2E_BACKEND_ORIGIN}/api/v1/rrc/hubs/${hubHash}/rooms`, {
            room: "lobby",
        });
        if (connected) {
            await e2ePost(request, `${E2E_BACKEND_ORIGIN}/api/v1/rrc/hubs/${hubHash}/rooms/lobby/messages`, {
                text: "Welcome to the relay demo.",
            });
            await e2ePost(request, `${E2E_BACKEND_ORIGIN}/api/v1/rrc/hubs/${hubHash}/rooms/lobby/messages`, {
                text: "Messages echo through the live hub.",
            });
        }
    } catch {
        // best effort only
    }
}

/**
 * Install a tiny structurally valid translation pack. The model bytes are only
 * placeholders, but the pack is enough for the pack library and language
 * selectors to render their populated state during screenshot capture.
 * @param {import('@playwright/test').APIRequestContext} request
 */
async function seedUiTranslationDemo(request) {
    const zip = new JSZip();
    zip.file("enes/model.enes.npz", "model");
    zip.file("enes/lex.s2t.bin", "lex");
    zip.file("enes/vocab.spm", "vocab");
    const buffer = await zip.generateAsync({ type: "nodebuffer" });
    let lastError = "translation pack import did not complete";

    for (let attempt = 0; attempt < 6; attempt++) {
        try {
            const token = await ensureE2eCsrf(request, E2E_BACKEND_ORIGIN);
            const res = await request.post(`${E2E_BACKEND_ORIGIN}/api/v1/translation/packs/import`, {
                headers: { "X-CSRF-Token": token },
                multipart: {
                    file: {
                        name: "enes-demo.zip",
                        mimeType: "application/zip",
                        buffer,
                    },
                },
            });
            if (!res.ok()) {
                lastError = `import returned ${res.status()}: ${await res.text()}`;
            } else {
                const listRes = await request.get(`${E2E_BACKEND_ORIGIN}/api/v1/translation/packs`);
                const body = listRes.ok() ? await listRes.json() : {};
                if ((body.packs || []).some((pack) => pack.pair === "enes")) {
                    return;
                }
                lastError = "import returned success but enes is not installed";
            }
        } catch (error) {
            lastError = error instanceof Error ? error.message : String(error);
        }
        await sleep(1000);
    }

    throw new Error(`translation demo seed failed: ${lastError}`);
}

/**
 * Create a small local Nomad node for browser screenshots. It is hosted by the
 * same backend, so the first favourite can render a real page instead of the
 * invalid-destination fallback used by the synthetic favourites.
 * @param {import('@playwright/test').APIRequestContext} request
 * @returns {Promise<string|null>} destination hash when the node starts
 */
async function seedUiNomadDemoNode(request) {
    try {
        const createRes = await e2ePost(request, `${E2E_BACKEND_ORIGIN}/api/v1/page-nodes`, {
            name: "Ridge Node 0",
            announce_enabled: true,
        });
        if (!createRes.ok()) return null;
        const node = await createRes.json();
        const nodeId = node.node_id;
        if (!nodeId) return null;
        await e2ePost(request, `${E2E_BACKEND_ORIGIN}/api/v1/page-nodes/${nodeId}/pages`, {
            name: "index.mu",
            content:
                "Ridge Node 0\n\n" +
                "Ridge relay status: online\n\n" +
                "Radio link: up\n" +
                "Relay queue: clear\n" +
                "Last sync: just now\n",
        });
        const startRes = await e2ePost(request, `${E2E_BACKEND_ORIGIN}/api/v1/page-nodes/${nodeId}/start`, {});
        if (!startRes.ok()) return null;
        const started = await startRes.json();
        await e2ePost(request, `${E2E_BACKEND_ORIGIN}/api/v1/page-nodes/${nodeId}/announce`, {}).catch(() => null);
        return started.destination_hash || node.destination_hash || null;
    } catch {
        return null;
    }
}

/**
 * Seed a small, realistic demo dataset for screenshots: named peers with icon
 * metadata and a short natural conversation.
 * @param {import('@playwright/test').APIRequestContext} request
 */
async function seedUiDemoData(request) {
    await waitForBackendReady(request);
    await prepareE2eSession(request);
    const localHash = await getE2eLocalLxmfHash(request);

    // Suppress the testing/beta channel modal so it does not cover every page.
    await suppressChannelPrompt(request);

    // Show the real dialer instead of the first-run disabled state in call screenshots.
    await e2ePatch(request, `${E2E_BACKEND_ORIGIN}/api/v1/config`, { telephone_enabled: true }).catch(() => null);

    const contacts = DEMO_PEERS.map((peer) => ({
        name: peer.name,
        remote_identity_hash: peer.hash,
        lxmf_address: peer.hash,
        lxmf_icon: {
            icon_name: peer.icon.icon_name,
            foreground_colour: peer.icon.fg_color,
            background_colour: peer.icon.bg_color,
        },
    }));
    const contactsRes = await e2ePost(request, `${E2E_BACKEND_ORIGIN}/api/v1/telephone/contacts/import`, {
        contacts,
    });
    if (!contactsRes.ok()) {
        throw new Error(`demo contacts import failed: ${contactsRes.status()}`);
    }

    const messages = DEMO_THREAD_LINES.map((content, i) => {
        const row = buildE2eLxmfRow({
            peerHash: DEMO_PEERS[0].hash,
            localHash,
            index: i,
            total: DEMO_THREAD_LINES.length,
            inbound: i % 2 === 0,
        });
        row.content = content;
        return row;
    });
    const sideThreads = [
        [DEMO_PEERS[1], ["Telemetry uplink stable overnight.", "Copy. Rebroadcasting your announces."]],
        [DEMO_PEERS[2], ["status", "Uptime 41 days. Heap at 62 percent."]],
    ];
    for (const [peer, lines] of sideThreads) {
        lines.forEach((content, i) => {
            const row = buildE2eLxmfRow({
                peerHash: peer.hash,
                localHash,
                index: i,
                total: lines.length,
                inbound: i % 2 === 0,
            });
            row.content = content;
            row.timestamp += 3600;
            messages.push(row);
        });
    }
    const imp = await e2ePost(request, `${E2E_BACKEND_ORIGIN}/api/v1/maintenance/messages/import`, {
        messages,
    });
    if (!imp.ok()) {
        throw new Error(`demo messages import failed: ${imp.status()}`);
    }

    for (const peer of DEMO_PEERS) {
        await e2ePost(request, `${E2E_BACKEND_ORIGIN}/api/v1/destination/${peer.hash}/custom-display-name/update`, {
            display_name: peer.name,
        });
    }

    const nomadNodeHash = await seedUiNomadDemoNode(request);
    const favourites = [];
    for (let i = 0; i < 6; i++) {
        favourites.push({
            destination_hash: i === 0 && nomadNodeHash ? nomadNodeHash : padHash("n0", i),
            display_name: `Ridge Node ${i}`,
            aspect: "nomadnetwork.node",
        });
    }
    await e2ePost(request, `${E2E_BACKEND_ORIGIN}/api/v1/favourites/import`, { favourites });
    await seedUiRelayDemo(request);
    await seedUiTranslationDemo(request);

    return { demoPeerHash: DEMO_PEERS[0].hash, localHash };
}

module.exports = {
    DEMO_PEERS,
    seedUiSimulatedData,
    seedUiDemoData,
    setUiTheme,
    padHash,
};

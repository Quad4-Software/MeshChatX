// SPDX-License-Identifier: 0BSD

import LiveTransport from "../liveTransport.js";

export async function getKeyboardShortcuts() {
    LiveTransport.send(
        JSON.stringify({
            type: "keyboard_shortcuts.get",
        })
    );
}

const PRINT_CSS = `
body { display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; font-family: sans-serif; }
img { width: 400px; height: 400px; margin-bottom: 20px; }
.hash { font-family: monospace; font-size: 12px; color: #666; }
@media print { body { height: auto; padding: 20px; } }
`;

/**
 * Build the printable paper-message page with DOM nodes so hashes cannot become markup.
 * @param {Window} printWindow
 * @param {{dataUrl: string, hashLabel: string, hash: string}} options
 */
export function renderPaperMessagePrintDocument(printWindow, { dataUrl, hashLabel, hash }) {
    const doc = printWindow.document;
    doc.title = "LXMF Paper Message";

    const style = doc.createElement("style");
    style.textContent = PRINT_CSS;
    doc.head.replaceChildren(style);

    const heading = doc.createElement("h1");
    heading.textContent = "LXMF Paper Message";

    const image = doc.createElement("img");
    image.alt = "LXMF paper message QR code";

    const hashLine = doc.createElement("div");
    hashLine.className = "hash";
    hashLine.textContent = `${hashLabel}: ${hash || ""}`;

    const note = doc.createElement("p");
    note.textContent = "Scan this code with an LXMF-compatible app to read the message.";

    let finished = false;
    const finish = () => {
        if (finished) {
            return;
        }
        finished = true;
        try {
            printWindow.print();
        } finally {
            printWindow.close();
        }
    };
    image.addEventListener("load", finish, { once: true });
    image.addEventListener("error", finish, { once: true });
    image.src = dataUrl;

    doc.body.replaceChildren(heading, image, hashLine, note);
    if (image.complete) {
        finish();
    }
}

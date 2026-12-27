// SPDX-License-Identifier: 0BSD

export function enhanceMicronA11y(root, options = {}) {
    if (!root || root.nodeType !== Node.ELEMENT_NODE) {
        return;
    }

    const isPartial = options.isPartial === true;
    let foundMain = false;

    const muPageRe = /(?:^|\s)mu-page(?:\s|$)/;
    const muPartialRe = /(?:^|\s)mu-partial(?:\s|$)/;
    const muNlRe = /(?:^|\s)Mu-nl(?:\s|$)/;
    const nomadnetLinkRe = /(?:^|\s)nomadnet-link(?:\s|$)/;
    const lxmfLinkRe = /(?:^|\s)lxmf-link(?:\s|$)/;

    const stack = [root];
    while (stack.length > 0) {
        const el = stack.pop();
        if (!el || el.nodeType !== Node.ELEMENT_NODE) {
            continue;
        }

        const tag = el.tagName;
        const className = tag === "DIV" || tag === "A" ? (typeof el.className === "string" ? el.className : "") : "";

        if (tag === "DIV") {
            if (!isPartial && !el.getAttribute("role")) {
                if (muPageRe.test(className)) {
                    el.setAttribute("role", "main");
                    foundMain = true;
                }
            }

            const headingLevel = el.getAttribute("data-micron-heading-level");
            if (headingLevel && !el.querySelector('[role="heading"]')) {
                const level = Math.min(Math.max(1, Number(headingLevel) || 1), 6);
                el.setAttribute("role", "heading");
                el.setAttribute("aria-level", String(level));
            }

            if (muPartialRe.test(className)) {
                if (!el.getAttribute("role")) {
                    el.setAttribute("role", "status");
                }
                if (!el.getAttribute("aria-live")) {
                    el.setAttribute("aria-live", "polite");
                }
            }
        } else if (tag === "A" && !el.getAttribute("role")) {
            const isLink =
                muNlRe.test(className) ||
                nomadnetLinkRe.test(className) ||
                lxmfLinkRe.test(className) ||
                el.getAttribute("data-action") === "openNode";
            if (isLink) {
                el.setAttribute("role", "link");
                if (el.getAttribute("tabindex") == null) {
                    el.setAttribute("tabindex", "0");
                }
                const text = (el.textContent || "").trim();
                if (!text) {
                    const dest =
                        el.getAttribute("data-destination") ||
                        el.getAttribute("data-nomadnet-url") ||
                        el.getAttribute("title") ||
                        el.getAttribute("href") ||
                        "";
                    if (dest && dest !== "#") {
                        el.setAttribute("aria-label", dest);
                    }
                }
            }
        } else if (tag === "INPUT" && (el.type === "text" || el.type === "password")) {
            // Upstream may have set aria-label to the raw field name. Prefer
            // the prompt text when available, but never override explicit labels.
            if (!el.getAttribute("aria-labelledby") && !el.getAttribute("title") && !el.getAttribute("placeholder")) {
                let label = "";
                let prev = el.previousSibling;
                while (prev) {
                    if (prev.nodeType === Node.TEXT_NODE) {
                        label = (prev.textContent || "") + label;
                    } else if (prev.nodeType === Node.ELEMENT_NODE && prev.tagName !== "BR") {
                        label = (prev.textContent || "") + label;
                    }
                    prev = prev.previousSibling;
                }
                label = label.trim();
                if (!label && el.name) {
                    label = el.name;
                }
                if (label) {
                    el.setAttribute("aria-label", label);
                }
            }
        } else if (tag === "TH" && !el.getAttribute("scope")) {
            const section = el.parentElement?.parentElement?.tagName;
            if (section === "THEAD") {
                el.setAttribute("scope", "col");
            } else if (section === "TBODY") {
                el.setAttribute("scope", "row");
            }
        }

        if (el.firstElementChild) {
            const children = el.children;
            for (let i = children.length - 1; i >= 0; i--) {
                stack.push(children[i]);
            }
        }
    }

    if (!isPartial && !foundMain && !root.getAttribute("role")) {
        root.setAttribute("role", "main");
    }
}

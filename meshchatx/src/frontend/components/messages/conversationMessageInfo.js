/* SPDX-License-Identifier: 0BSD */

import Utils from "../../js/Utils";

function formatBytes(bytes) {
    return Utils.formatBytes(bytes);
}

function base64ToArrayBuffer(base64) {
    return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

function base64ByteLength(base64String) {
    if (!base64String) {
        return 0;
    }
    const padding = (base64String.match(/=+$/) || [""])[0].length;
    return Math.floor((base64String.length * 3) / 4) - padding;
}

function getMessageInfoLines(lxmfMessage, isOutbound) {
    const lines = [];

    if (isOutbound) {
        lines.push(`Created: ${Utils.convertUnixMillisToLocalDateTimeString(lxmfMessage.timestamp * 1000)}`);
    } else {
        lines.push(`Sent: ${Utils.convertUnixMillisToLocalDateTimeString(lxmfMessage.timestamp * 1000)}`);
        lines.push(`Received: ${Utils.convertDateTimeToLocalDateTimeString(new Date(lxmfMessage.created_at))}`);
    }

    lines.push(`Method: ${lxmfMessage.method ?? "unknown"}`);

    if (lxmfMessage.fields?.audio) {
        let audioSize = lxmfMessage.fields.audio.audio_size ?? 0;
        if (!audioSize && lxmfMessage.fields.audio.audio_bytes) {
            try {
                audioSize = atob(lxmfMessage.fields.audio.audio_bytes).length;
            } catch {
                audioSize = 0;
            }
        }
        if (audioSize > 0) lines.push(`Audio Attachment: ${formatBytes(audioSize)}`);
    }

    if (lxmfMessage.fields?.image) {
        let imageSize = lxmfMessage.fields.image.image_size ?? 0;
        if (!imageSize && lxmfMessage.fields.image.image_bytes) {
            try {
                imageSize = atob(lxmfMessage.fields.image.image_bytes).length;
            } catch {
                imageSize = 0;
            }
        }
        if (imageSize > 0) lines.push(`Image Attachment: ${formatBytes(imageSize)}`);
    }

    if (lxmfMessage.fields?.file_attachments) {
        let filesLength = 0;
        const fileAttachments = lxmfMessage.fields.file_attachments;
        if (Array.isArray(fileAttachments)) {
            for (const fileAttachment of fileAttachments) {
                let fileBytesLength = fileAttachment?.file_size ?? null;
                if (fileBytesLength == null) {
                    fileBytesLength = 0;
                    if (fileAttachment?.file_bytes) {
                        try {
                            fileBytesLength = atob(fileAttachment.file_bytes).length;
                        } catch {
                            fileBytesLength = 0;
                        }
                    }
                }
                const size = Number(fileBytesLength);
                filesLength += Number.isFinite(size) ? size : 0;
            }
        }
        if (filesLength > 0) lines.push(`File Attachments: ${formatBytes(filesLength)}`);
    }

    if (!isOutbound) {
        if (lxmfMessage.quality != null) {
            lines.push(`Signal Quality: ${lxmfMessage.quality}%`);
        }
        if (lxmfMessage.rssi != null) {
            lines.push(`RSSI: ${lxmfMessage.rssi}dBm`);
        }
        if (lxmfMessage.snr != null) {
            lines.push(`SNR: ${lxmfMessage.snr}dB`);
        }
    }

    return lines;
}

export { base64ToArrayBuffer, base64ByteLength, getMessageInfoLines };

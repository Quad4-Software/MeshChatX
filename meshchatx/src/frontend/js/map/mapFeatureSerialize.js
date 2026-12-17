// SPDX-License-Identifier: 0BSD

import { Circle } from "ol/geom";
import { fromCircle } from "ol/geom/Polygon";

export function serializeFeatures(features) {
    return features
        .filter((f) => !f.get("bearingPreview"))
        .map((f) => {
            const clone = f.clone();
            clone.unset("_measureOverlay", true); // avoid circular refs
            const geom = clone.getGeometry();
            if (geom instanceof Circle) {
                clone.setGeometry(fromCircle(geom, 128));
            }
            const st = f.getStyle();
            if (st != null && typeof st !== "function") {
                clone.setStyle(st);
            }
            return clone;
        });
}

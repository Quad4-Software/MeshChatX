// SPDX-License-Identifier: 0BSD

import { getArea, getLength } from "ol/sphere";
import { LineString, Polygon, Circle } from "ol/geom";

function formatLength(line) {
    const length = getLength(line);
    let output;
    let imperialOutput;

    // Metric
    if (length > 100) {
        output = Math.round((length / 1000) * 100) / 100 + " km";
    } else {
        output = Math.round(length * 100) / 100 + " m";
    }

    // Imperial
    const feet = length * 3.28084;
    if (feet > 5280) {
        const miles = length * 0.000621371;
        imperialOutput = Math.round(miles * 100) / 100 + " mi";
    } else {
        imperialOutput = Math.round(feet * 100) / 100 + " ft";
    }

    return `${output}<br/><span class="text-[10px] opacity-80">${imperialOutput}</span>`;
}

function formatArea(polygon) {
    const area = getArea(polygon);
    let output;
    let imperialOutput;

    // Metric
    if (area > 10000) {
        output = Math.round((area / 1000000) * 100) / 100 + " km²";
    } else {
        output = Math.round(area * 100) / 100 + " m²";
    }

    // Imperial
    const sqFeet = area * 10.7639;
    if (sqFeet > 27878400) {
        // > 1 sq mile
        const sqMiles = area * 0.000000386102;
        imperialOutput = Math.round(sqMiles * 100) / 100 + " mi²";
    } else {
        imperialOutput = Math.round(sqFeet * 100) / 100 + " ft²";
    }

    return `${output}<br/><span class="text-[10px] opacity-80">${imperialOutput}</span>`;
}

function getMeasurementForGeometry(geom) {
    if (geom instanceof Polygon) {
        return {
            text: formatArea(geom),
            coord: geom.getInteriorPoint().getCoordinates(),
        };
    }
    if (geom instanceof LineString) {
        return {
            text: formatLength(geom),
            coord: geom.getLastCoordinate(),
        };
    }
    if (geom instanceof Circle) {
        const center = geom.getCenter();
        const edge = [center[0] + geom.getRadius(), center[1]];
        const line = new LineString([center, edge]);
        return {
            text: `Radius: ${formatLength(line)}`,
            coord: edge,
        };
    }
    return null;
}

export { formatLength, formatArea, getMeasurementForGeometry };

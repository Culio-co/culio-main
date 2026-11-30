/*
 * Isometric helpers for the hero scene. World x runs right-down, y runs
 * left-down and z is up; one world unit is one viewBox unit.
 */

export type Pt = readonly [number, number];

export const C = Math.cos(Math.PI / 6);
export const CX = 480;
export const CY = 300;

/** The drawing's box: the card stack at the top, the front tiles at the bottom. */
export const VIEW = { x: CX - 372, y: CY - 345, w: 744, h: 575 } as const;

export const iso = (x: number, y: number, z: number): Pt => [CX + (x - y) * C, CY + (x + y) / 2 - z];

const n = (v: number) => v.toFixed(2);

export const line = (pts: readonly Pt[]) => pts.map(([x, y], i) => `${i ? "L" : "M"}${n(x)} ${n(y)}`).join("");

/** Horizontal plane at height z; local axes are world x and y. */
export const floorPlane = (z: number) => `matrix(${n(C)} .5 ${n(-C)} .5 ${CX} ${n(CY - z)})`;

/** Upright plane at depth y; local x runs along world x, local y runs down. */
export const frontPlane = (y: number) => `matrix(${n(C)} .5 0 1 ${n(CX - y * C)} ${n(CY + y / 2)})`;

/** Rounded rectangle outline, clockwise from the top-left corner. */
export function rounded(u0: number, v0: number, u1: number, v1: number, r: number, steps = 6): Pt[] {
    const corners = [
        [u0 + r, v0 + r, 180],
        [u1 - r, v0 + r, 270],
        [u1 - r, v1 - r, 0],
        [u0 + r, v1 - r, 90],
    ] as const;
    return corners.flatMap(([cu, cv, start]) =>
        Array.from({ length: steps + 1 }, (_, i): Pt => {
            const a = ((start + (i / steps) * 90) * Math.PI) / 180;
            return [cu + r * Math.cos(a), cv + r * Math.sin(a)];
        }),
    );
}

export function hull(points: readonly Pt[]): Pt[] {
    const sorted = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cross = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const half = (items: Pt[]) => {
        const out: Pt[] = [];
        for (const p of items) {
            while (out.length > 1 && cross(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop();
            out.push(p);
        }
        return out.slice(0, -1);
    };
    return [...half(sorted), ...half(sorted.slice().reverse())];
}

/** The point at fraction t (0…1) of the way along a polyline. */
export function along(pts: readonly Pt[], t: number): Pt {
    const lengths = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
    let left = Math.min(1, Math.max(0, t)) * lengths.reduce((a, b) => a + b, 0);
    for (let i = 0; i < lengths.length; i++) {
        if (left <= lengths[i] || i === lengths.length - 1) {
            const k = lengths[i] ? Math.min(1, left / lengths[i]) : 0;
            return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k];
        }
        left -= lengths[i];
    }
    return pts[pts.length - 1];
}

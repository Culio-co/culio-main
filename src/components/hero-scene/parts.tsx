import { cn } from "@/lib/utils";
import { floorPlane, hull, iso, line, rounded } from "./geometry";

/* Pieces shared by the hero scene and the How it works scenes. */

// The Culio mark, from public/assets/culio-logo-icon.svg (80 × 80); its sunburst is centred on (40.02, 40.41).
export const MARK = [
    "M46.1926 17.2646L41.473 16L37.4957 30.8435L33.905 17.4427L29.1852 18.7073L33.0648 33.1859L23.4017 23.5228L19.9466 26.9778L30.5459 37.5772L17.3462 34.0403L16.0815 38.7599L30.5039 42.6244C30.3388 41.9122 30.2514 41.1701 30.2514 40.4077C30.2514 35.0105 34.6266 30.6353 40.0238 30.6353C45.4209 30.6353 49.7961 35.0105 49.7961 40.4077C49.7961 41.1652 49.7098 41.9027 49.5468 42.6107L62.654 46.1228L63.9186 41.4032L49.4389 37.5233L62.6395 33.9862L61.3748 29.2666L46.8957 33.1462L56.5589 23.4831L53.1038 20.0281L42.6515 30.4804L46.1926 17.2646Z",
    "M49.533 42.6657C49.1283 44.3764 48.274 45.9133 47.1019 47.1446L56.5975 56.6403L60.0525 53.1853L49.533 42.6657Z",
    "M47.006 47.2439C45.8197 48.4555 44.3205 49.3597 42.6393 49.8257L46.0946 62.7209L50.8142 61.4562L47.006 47.2439Z",
    "M42.463 49.8729C41.683 50.0734 40.8655 50.1799 40.023 50.1799C39.1203 50.1799 38.2462 50.0575 37.4164 49.8285L33.958 62.7354L38.6776 64L42.463 49.8729Z",
    "M37.2496 49.7809C35.594 49.2917 34.1215 48.376 32.9594 47.1609L23.4404 56.6799L26.8955 60.135L37.2496 49.7809Z",
    "M32.881 47.0768C31.7388 45.854 30.9069 44.3376 30.5109 42.6533L17.3608 46.1769L18.6254 50.8965L32.881 47.0768Z",
];

/** A rounded slab standing from z0 to z1: silhouette, top face, and one crease just inside the lid. */
export function Slab({ x0, y0, x1, y1, r, z0, z1, top }: { x0: number; y0: number; x1: number; y1: number; r: number; z0: number; z1: number; top?: string }) {
    const ring = rounded(x0, y0, x1, y1, r);
    const shell = `${line(hull([...ring.map(([x, y]) => iso(x, y, z0)), ...ring.map(([x, y]) => iso(x, y, z1))]))}Z`;
    return (
        <>
            <path d={shell} className="fill-background stroke-foreground/45" />
            <g transform={floorPlane(z1)}>
                <rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} rx={r} className={cn("fill-background stroke-foreground/45 transition-colors duration-500", top)} />
                <rect x={x0 + 3.5} y={y0 + 3.5} width={x1 - x0 - 7} height={y1 - y0 - 7} rx={r - 3.5} className="stroke-foreground/10" />
            </g>
        </>
    );
}

/** The Culio mark laid flat on a lid at height z, centred on (x, y). `size` is its width in world units. */
export function LidMark({ x = 0, y = 0, z, size }: { x?: number; y?: number; z: number; size: number }) {
    const scale = size / 48; // the sunburst spans about 48 of its 80 units
    return (
        <g transform={floorPlane(z)}>
            <g transform={`translate(${x - 40.02 * scale} ${y - 40.41 * scale}) scale(${scale})`}>
                {MARK.map((d) => (
                    <path key={d} d={d} className="fill-primary stroke-none" />
                ))}
            </g>
        </g>
    );
}

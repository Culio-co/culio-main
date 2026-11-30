"use client"

import { useEffect, useRef } from "react"

import { cn } from "@/lib/utils"

const PIXEL_SIZE = 4
const MAX_CLICKS = 10
const FRAME_INTERVAL = 1000 / 30

const vertexShader = `#version 300 es
void main() {
    const vec2 positions[3] = vec2[3](vec2(-1, -1), vec2(3, -1), vec2(-1, 3));
    gl_Position = vec4(positions[gl_VertexID], 0, 1);
}`

const fragmentShader = `#version 300 es
precision highp float;

uniform vec2 uResolution;
uniform float uTime;
// The dot colour, resolved from the canvas's CSS colour so the paper can stay transparent.
uniform vec3 uInk;
// Normalized pointer position and the time of the press.
uniform vec3 uClicks[${MAX_CLICKS}];
out vec4 fragColor;

float bayer2(vec2 point) {
    vec2 p = floor(point);
    return fract(p.x * 0.5 + p.y * p.y * 0.75);
}

float bayer8(vec2 p) {
    return bayer2(p * 0.25) / 16.0 + bayer2(p * 0.5) / 4.0 + bayer2(p);
}

float hash(float n) {
    return fract(sin(n) * 43758.5453);
}

float noise(vec3 point) {
    float n = dot(floor(point), vec3(1, 57, 113));
    vec3 f = fract(point);
    vec3 w = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    float x00 = mix(hash(n),         hash(n + 1.0),   w.x);
    float x10 = mix(hash(n + 57.0),  hash(n + 58.0),  w.x);
    float x01 = mix(hash(n + 113.0), hash(n + 114.0), w.x);
    float x11 = mix(hash(n + 170.0), hash(n + 171.0), w.x);
    return mix(mix(x00, x10, w.y), mix(x01, x11, w.y), w.z) * 2.0 - 1.0;
}

float noiseField(vec2 uv) {
    vec3 point = vec3(uv * 4.0, uTime * 0.05);
    float sum = 1.0;
    for (int i = 0; i < 5; i++) {
        sum += noise(point);
        point *= 1.25;
    }
    return sum * 0.5 + 0.5;
}

void main() {
    vec2 pixel = gl_FragCoord.xy - uResolution * 0.5;
    vec2 cell = floor(pixel / 8.0) * 8.0;
    vec2 uv = cell / uResolution.y;
    float feed = noiseField(uv) * 0.5 - 0.65;

    for (int i = 0; i < ${MAX_CLICKS}; i++) {
        vec3 click = uClicks[i];
        float age = uTime - click.z;
        if (click.z < 0.0 || age > 5.0) continue;
        vec2 center = ((click.xy - 0.5) * uResolution - 4.0) / uResolution.y;
        float radius = distance(uv, center);
        float ring = (radius - 0.3 * age) / 0.1;
        feed = max(feed, exp(-ring * ring - age - 10.0 * radius));
    }

    // Dots are drawn in the brand colour; the paper stays transparent so the page shows through in either theme.
    float ink = step(0.5, feed + bayer8(pixel) - 0.5);
    fragColor = vec4(uInk * ink, ink);
}`

/** Resolves the canvas's computed CSS colour (any colour space) to sRGB channels in 0..1. */
function resolveInk(canvas: HTMLCanvasElement): [number, number, number] {
    const probe = document.createElement("canvas").getContext("2d", { willReadFrequently: true })
    if (!probe) return [1, 0.5, 0.2]
    probe.fillStyle = getComputedStyle(canvas).color
    probe.fillRect(0, 0, 1, 1)
    const [red, green, blue] = probe.getImageData(0, 0, 1, 1).data
    return [red / 255, green / 255, blue / 255]
}

function startDither(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext, interactive: boolean) {
    const program = gl.createProgram()
    if (!program) return

    for (const [type, source] of [
        [gl.VERTEX_SHADER, vertexShader],
        [gl.FRAGMENT_SHADER, fragmentShader],
    ] as const) {
        const shader = gl.createShader(type)
        if (!shader) {
            gl.deleteProgram(program)
            return
        }
        gl.shaderSource(shader, source)
        gl.compileShader(shader)
        gl.attachShader(program, shader)
        gl.deleteShader(shader)
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        gl.deleteProgram(program)
        return
    }

    gl.useProgram(program)
    const resolution = gl.getUniformLocation(program, "uResolution")
    const time = gl.getUniformLocation(program, "uTime")
    const clickPositions = gl.getUniformLocation(program, "uClicks[0]")
    const [red, green, blue] = resolveInk(canvas)
    gl.uniform3f(gl.getUniformLocation(program, "uInk"), red, green, blue)
    const clicks = new Float32Array(MAX_CLICKS * 3).fill(-1)
    gl.uniform3fv(clickPositions, clicks)
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)")
    let clickIndex = 0
    let elapsed = 0
    let lastDraw = 0
    let frame = 0

    function draw() {
        gl.uniform1f(time, elapsed)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
    }

    function resize() {
        canvas.width = Math.max(1, Math.round(canvas.clientWidth / PIXEL_SIZE))
        canvas.height = Math.max(1, Math.round(canvas.clientHeight / PIXEL_SIZE))
        gl.viewport(0, 0, canvas.width, canvas.height)
        gl.uniform2f(resolution, canvas.width, canvas.height)
        draw()
    }

    function tick(now: number) {
        const delta = now - lastDraw
        if (delta >= FRAME_INTERVAL) {
            elapsed += delta / 1000
            draw()
            lastDraw = now
        }
        frame = requestAnimationFrame(tick)
    }

    function syncMotion() {
        cancelAnimationFrame(frame)
        if (document.hidden || reducedMotion.matches) return
        lastDraw = performance.now()
        frame = requestAnimationFrame(tick)
    }

    function ripple(event: PointerEvent) {
        if (reducedMotion.matches || event.button !== 0) return
        const rect = canvas.getBoundingClientRect()
        const x = (event.clientX - rect.left) / rect.width
        const y = 1 - (event.clientY - rect.top) / rect.height
        if (x < 0 || x > 1 || y < 0 || y > 1) return
        clicks.set([x, y, elapsed], clickIndex * 3)
        gl.uniform3fv(clickPositions, clicks)
        clickIndex = (clickIndex + 1) % MAX_CLICKS
    }

    resize()
    canvas.dataset.rendered = ""
    syncMotion()
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    // The background is pointer-transparent so the auth controls keep their normal hit targets.
    if (interactive) window.addEventListener("pointerdown", ripple, { passive: true })
    reducedMotion.addEventListener("change", syncMotion)
    document.addEventListener("visibilitychange", syncMotion)

    return () => {
        cancelAnimationFrame(frame)
        observer.disconnect()
        window.removeEventListener("pointerdown", ripple)
        reducedMotion.removeEventListener("change", syncMotion)
        document.removeEventListener("visibilitychange", syncMotion)
        delete canvas.dataset.rendered
        gl.useProgram(null)
        gl.deleteProgram(program)
    }
}

export default function HalftoneBackground({ subtle = false }: { subtle?: boolean }) {
    const canvasRef = useRef<HTMLCanvasElement>(null)

    useEffect(() => {
        const canvas = canvasRef.current
        const gl = canvas?.getContext("webgl2", { antialias: false, depth: false })
        if (!canvas || !gl) return

        let stop = startDither(canvas, gl, !subtle)
        const lost = (event: Event) => {
            event.preventDefault()
            stop?.()
            stop = undefined
        }
        const restore = () => {
            stop = startDither(canvas, gl, !subtle)
        }
        canvas.addEventListener("webglcontextlost", lost)
        canvas.addEventListener("webglcontextrestored", restore)
        return () => {
            canvas.removeEventListener("webglcontextlost", lost)
            canvas.removeEventListener("webglcontextrestored", restore)
            stop?.()
        }
    }, [subtle])

    useEffect(() => {
        const canvas = canvasRef.current
        if (!canvas) return

        const reveal = window.setTimeout(() => {
            canvas.dataset.visible = ""
        }, 1000)

        return () => {
            window.clearTimeout(reveal)
            delete canvas.dataset.visible
        }
    }, [])

    return (
        <canvas
            ref={canvasRef}
            aria-hidden="true"
            className={cn(
                "pointer-events-none absolute inset-x-0 -z-10 w-full [image-rendering:pixelated]",
                "bg-[repeating-conic-gradient(var(--primary)_0_25%,transparent_0_100%)] bg-size-[8px_8px]",
                "text-primary data-rendered:bg-none",
                "dark:opacity-0 dark:data-visible:opacity-60",
                "opacity-0 data-visible:opacity-100 motion-safe:transition-opacity motion-safe:duration-300 motion-safe:ease-out",
                subtle
                    ? "top-0 h-56 mask-[linear-gradient(to_bottom,rgba(0,0,0,0.7),rgba(0,0,0,0.05))] sm:h-64"
                    : "bottom-0 h-[min(45vh,440px)] min-h-48 mask-[linear-gradient(to_bottom,transparent,black_90%)]",
            )}
        />
    )
}

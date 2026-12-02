"use client"

import { useEffect, useRef } from "react"

import { cn } from "@/lib/utils"

const vertexSource = `#version 300 es
void main() {
    vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
    gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}
`

const fragmentSource = `#version 300 es
precision highp float;

uniform vec2 uResolution;
uniform float uTime;
uniform vec3 uColor;

const float pixelSize = 4.0;
const float density = 1.05;
out vec4 fragColor;

float Bayer2(vec2 position) {
    vec2 cell = floor(position);
    return fract(cell.x / 2.0 + cell.y * cell.y * 0.75);
}

#define Bayer4(a) (Bayer2(0.5 * (a)) * 0.25 + Bayer2(a))
#define Bayer8(a) (Bayer4(0.5 * (a)) * 0.25 + Bayer2(a))

float hash(float value) {
    return fract(sin(value) * 43758.5453);
}

float noise(vec3 position) {
    vec3 cell = floor(position);
    vec3 offset = fract(position);
    float seed = dot(cell, vec3(1.0, 57.0, 113.0));

    vec3 weight = offset * offset * offset * (offset * (offset * 6.0 - 15.0) + 10.0);
    float x00 = mix(hash(seed), hash(seed + 1.0), weight.x);
    float x10 = mix(hash(seed + 57.0), hash(seed + 58.0), weight.x);
    float x01 = mix(hash(seed + 113.0), hash(seed + 114.0), weight.x);
    float x11 = mix(hash(seed + 170.0), hash(seed + 171.0), weight.x);
    return mix(mix(x00, x10, weight.y), mix(x01, x11, weight.y), weight.z) * 2.0 - 1.0;
}

float noiseField(vec2 uv, float time) {
    vec3 point = vec3(uv * 4.0, time);
    float frequency = 1.0;
    float sum = 1.0;

    for (int octave = 0; octave < 5; octave++) {
        sum += noise(point * frequency);
        frequency *= 1.25;
    }
    return sum * 0.5 + 0.5;
}

void main() {
    vec2 pixel = floor(gl_FragCoord.xy / pixelSize);
    vec2 uv = (pixel + 0.5) * pixelSize / uResolution;
    float aspect = uResolution.x / uResolution.y;
    float cellSize = 8.0 * pixelSize;
    vec2 cell = floor(pixel / 8.0) * cellSize;
    vec2 noiseUV = (cell / uResolution) * vec2(aspect, 1.0);
    float feed = noiseField(noiseUV, uTime * 0.05) * 0.5 - 0.62;

    float horizontalMask = smoothstep(0.0, 0.12, uv.x) * (1.0 - smoothstep(0.88, 1.0, uv.x));
    float verticalMask = smoothstep(0.12, 0.55, uv.y) * (1.0 - smoothstep(0.82, 1.02, uv.y));
    vec2 title = (uv - vec2(0.5, 0.48)) * vec2(1.7, 2.4);
    float titleHole = 1.0 - smoothstep(0.18, 0.55, length(title));
    feed *= horizontalMask * verticalMask * density * (1.0 - titleHole * 0.85);

    float bayer = Bayer8(pixel) - 0.5;
    fragColor = vec4(uColor, step(0.5, feed + bayer));
}
`

function compileShader(gl: WebGL2RenderingContext, type: number, source: string) {
    const shader = gl.createShader(type)
    if (!shader) return null

    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader

    gl.deleteShader(shader)
    return null
}

function makeProgram(gl: WebGL2RenderingContext) {
    const vertex = compileShader(gl, gl.VERTEX_SHADER, vertexSource)
    const fragment = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource)
    const program = gl.createProgram()

    if (program && vertex && fragment) {
        gl.attachShader(program, vertex)
        gl.attachShader(program, fragment)
        gl.linkProgram(program)
    }
    if (vertex) gl.deleteShader(vertex)
    if (fragment) gl.deleteShader(fragment)
    if (program && gl.getProgramParameter(program, gl.LINK_STATUS)) return program
    if (program) gl.deleteProgram(program)
    return null
}

/* The canvas shows the shader's output as sRGB, so the ink goes in as sRGB too. Converting it to linear
   light first (with nothing converting back) drew the brand orange as a darker red. */
const channel = (byte: number) => byte / 255

export function MarketingDither({ className }: { className?: string }) {
    const canvasRef = useRef<HTMLCanvasElement>(null)

    useEffect(() => {
        const canvasElement = canvasRef.current
        if (!canvasElement) return
        const canvas = canvasElement

        const context = canvas.getContext("webgl2", {
            alpha: true,
            antialias: false,
            depth: false,
            premultipliedAlpha: false,
            preserveDrawingBuffer: true,
        })
        if (!context) return
        const gl = context

        const program = makeProgram(gl)
        if (!program) return

        gl.useProgram(program)
        const resolution = gl.getUniformLocation(program, "uResolution")
        const time = gl.getUniformLocation(program, "uTime")
        const ink = gl.getUniformLocation(program, "uColor")
        const pixel = document.createElement("canvas")
        pixel.width = 1
        pixel.height = 1
        const colorContext = pixel.getContext("2d", { willReadFrequently: true })
        const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)")

        let frame = 0
        let previousFrame = 0
        let elapsed = 0
        let inView = false
        let width = 0
        let height = 0

        function draw() {
            if (!inView || document.hidden || !width || !height) return
            gl.uniform1f(time, elapsed)
            gl.drawArrays(gl.TRIANGLES, 0, 3)
        }

        function updateColor() {
            if (!colorContext) {
                gl.uniform3f(ink, 0.18, 0.18, 0.18)
            } else {
                colorContext.clearRect(0, 0, 1, 1)
                colorContext.fillStyle = getComputedStyle(canvas).color
                colorContext.fillRect(0, 0, 1, 1)
                const [red, green, blue] = colorContext.getImageData(0, 0, 1, 1).data
                gl.uniform3f(ink, channel(red), channel(green), channel(blue))
            }
            draw()
        }

        function resize() {
            const nextWidth = canvas.clientWidth
            const nextHeight = canvas.clientHeight
            if (width === nextWidth && height === nextHeight) return

            width = nextWidth
            height = nextHeight
            if (!width || !height) return

            canvas.width = width
            canvas.height = height
            gl.viewport(0, 0, width, height)
            gl.uniform2f(resolution, width, height)
            draw()
        }

        function schedule() {
            if (!frame && inView && !document.hidden && !motionQuery.matches) {
                frame = requestAnimationFrame(tick)
            }
        }

        function tick(now: number) {
            frame = 0
            if (previousFrame) elapsed += Math.min((now - previousFrame) / 1000, 0.05)
            previousFrame = now
            draw()
            schedule()
        }

        function stop() {
            if (frame) cancelAnimationFrame(frame)
            frame = 0
            previousFrame = 0
        }

        function syncAnimation() {
            stop()
            draw()
            schedule()
        }

        updateColor()
        resize()

        const sizeObserver = new ResizeObserver(resize)
        sizeObserver.observe(canvas)
        const visibilityObserver = new IntersectionObserver(([entry]) => {
            inView = entry.isIntersecting
            syncAnimation()
        })
        visibilityObserver.observe(canvas)

        const themeObserver = new MutationObserver(updateColor)
        const themeShell = canvas.closest("[data-marketing-shell]")
        if (themeShell) themeObserver.observe(themeShell, { attributeFilter: ["class"] })
        if (canvas.parentElement) themeObserver.observe(canvas.parentElement, { attributeFilter: ["class"] })
        motionQuery.addEventListener("change", syncAnimation)
        document.addEventListener("visibilitychange", syncAnimation)

        return () => {
            stop()
            sizeObserver.disconnect()
            visibilityObserver.disconnect()
            themeObserver.disconnect()
            motionQuery.removeEventListener("change", syncAnimation)
            document.removeEventListener("visibilitychange", syncAnimation)
            gl.useProgram(null)
            gl.deleteProgram(program)
        }
    }, [])

    return (
        <div aria-hidden="true" className={cn("pointer-events-none absolute inset-0 overflow-hidden text-muted-foreground", className)}>
            <canvas ref={canvasRef} className="block size-full" />
        </div>
    )
}

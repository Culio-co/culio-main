"use client"

import { useEffect, useRef } from "react"

type Dot = { x: number; y: number; radius: number; dx: number; dy: number; phase: number }

export default function HalftoneBackground() {
    const canvasRef = useRef<HTMLCanvasElement>(null)

    useEffect(() => {
        const canvas = canvasRef.current
        if (!canvas) return
        const context = canvas.getContext("2d")
        if (!context) return
        const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)")
        const pointer = { x: -10000, y: -10000 }
        let width = 0
        let height = 0
        let dots: Dot[] = []
        let frame = 0
        let lastTime = 0
        let disposed = false

        const resize = () => {
            const bounds = canvas.getBoundingClientRect()
            width = bounds.width
            height = bounds.height
            const ratio = Math.min(window.devicePixelRatio || 1, 2)
            canvas.width = Math.round(width * ratio)
            canvas.height = Math.round(height * ratio)
            context.setTransform(ratio, 0, 0, ratio, 0, 0)
            dots = []
            const spacing = 12
            for (let row = 0; row * spacing < height + spacing; row++) {
                const y = row * spacing
                for (let col = 0; col * spacing < width + spacing; col++) {
                    const x = col * spacing + (row % 2) * spacing / 2
                    const wave = Math.sin(x / 145) * 0.1 + Math.sin(x / 63) * 0.035
                    const depth = Math.max(0, Math.min(1, y / height + wave - 0.12))
                    const radius = depth * depth * 3.3
                    if (radius < 0.18) continue
                    dots.push({ x, y, radius, dx: 0, dy: 0, phase: x * 0.007 + y * 0.009 })
                }
            }
            draw(performance.now())
        }

        const draw = (time: number) => {
            context.clearRect(0, 0, width, height)
            context.fillStyle = "#ff651a"
            const motion = !reducedMotion.matches
            for (const dot of dots) {
                const distanceX = dot.x - pointer.x
                const distanceY = dot.y - pointer.y
                const distance = Math.hypot(distanceX, distanceY)
                const force = motion ? Math.max(0, 1 - distance / 115) : 0
                const targetX = distance > 0 ? distanceX / distance * force * 65 : 0
                const targetY = distance > 0 ? distanceY / distance * force * 65 : 0
                dot.dx += (targetX - dot.dx) * 0.1
                dot.dy += (targetY - dot.dy) * 0.1
                const drift = motion ? Math.sin(time * 0.0007 + dot.phase) * 2.5 : 0
                context.globalAlpha = Math.min(0.9, 0.28 + dot.radius * 0.24)
                context.beginPath()
                context.arc(dot.x + dot.dx, dot.y + dot.dy + drift, dot.radius, 0, Math.PI * 2)
                context.fill()
            }
            context.globalAlpha = 1
        }

        const tick = (time: number) => {
            if (disposed) return
            if (time - lastTime >= 30 && !document.hidden && !reducedMotion.matches) {
                draw(time)
                lastTime = time
            }
            frame = requestAnimationFrame(tick)
        }
        const move = (event: PointerEvent) => {
            if (event.pointerType === "touch") return
            const bounds = canvas.getBoundingClientRect()
            pointer.x = event.clientX - bounds.left
            pointer.y = event.clientY - bounds.top
        }
        const leave = () => { pointer.x = -10000; pointer.y = -10000 }
        const observer = new ResizeObserver(resize)
        observer.observe(canvas)
        window.addEventListener("pointermove", move, { passive: true })
        document.documentElement.addEventListener("pointerleave", leave)
        window.addEventListener("blur", leave)
        reducedMotion.addEventListener("change", resize)
        frame = requestAnimationFrame(tick)
        return () => {
            disposed = true
            cancelAnimationFrame(frame)
            observer.disconnect()
            window.removeEventListener("pointermove", move)
            document.documentElement.removeEventListener("pointerleave", leave)
            window.removeEventListener("blur", leave)
            reducedMotion.removeEventListener("change", resize)
        }
    }, [])

    return <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-[min(45vh,440px)] min-h-48 w-full" />
}

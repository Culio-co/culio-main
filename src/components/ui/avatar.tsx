"use client"

import * as React from "react"
import { Avatar as AvatarPrimitive } from "@base-ui/react/avatar"

import { cn } from "@/lib/utils"

function Avatar({
  className,
  size = "default",
  ...props
}: AvatarPrimitive.Root.Props & {
  size?: "default" | "sm" | "lg"
}) {
  return (
    <AvatarPrimitive.Root
      data-slot="avatar"
      data-size={size}
      className={cn(
        "group/avatar relative flex size-9.5 shrink-0 rounded-full select-none after:absolute after:inset-0 after:rounded-full after:border after:border-border after:mix-blend-darken data-[size=lg]:size-10 data-[size=sm]:size-6 dark:after:mix-blend-lighten",
        className
      )}
      {...props}
    />
  )
}

function AvatarImage({ className, ...props }: AvatarPrimitive.Image.Props) {
  return (
    <AvatarPrimitive.Image
      data-slot="avatar-image"
      className={cn(
        "absolute inset-0 size-full rounded-[inherit] object-cover data-starting-style:opacity-0",
        className
      )}
      {...props}
    />
  )
}

const ditherSize = 20
const bayerMatrix = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]

function avatarPattern(seed: string) {
  let hash = 2166136261
  for (let i = 0; i < seed.length; i++) {
    hash = Math.imul(hash ^ seed.charCodeAt(i), 16777619)
  }
  const angle = ((hash >>> 8) & 255) / 256 * Math.PI * 2
  const horizontal = Math.cos(angle)
  const vertical = Math.sin(angle)
  const phase = ((hash >>> 16) & 255) / 256 * Math.PI * 2
  const paths = ["", "", ""]

  for (let y = 0; y < ditherSize; y++) {
    for (let x = 0; x < ditherSize; x++) {
      const u = (x + 0.5) / ditherSize - 0.5
      const v = (y + 0.5) / ditherSize - 0.5
      const along = u * horizontal + v * vertical
      const across = v * horizontal - u * vertical
      const tone = 1 + along * 2.35 + Math.cos(across * 6 + phase) * 0.45
      const threshold = (bayerMatrix[(y % 4) * 4 + (x % 4)] + 0.5) / 16
      const shade = Math.min(2, Math.max(0, Math.floor(tone + threshold)))
      if (shade > 0) paths[shade] += `M${x} ${y}h1v1h-1z`
    }
  }

  return paths
}

function AvatarFallback({ className, seed = "Culio", ...props }: Omit<AvatarPrimitive.Fallback.Props, "children"> & {
  seed?: string
}) {
  const paths = React.useMemo(() => avatarPattern(seed), [seed])
  return (
    <AvatarPrimitive.Fallback
      data-slot="avatar-fallback"
      className={cn("absolute inset-0 overflow-hidden rounded-[inherit]", className)}
      {...props}
    >
      <svg aria-hidden="true" viewBox={`0 0 ${ditherSize} ${ditherSize}`} shapeRendering="crispEdges" className="block size-full">
        <rect width={ditherSize} height={ditherSize} className="fill-[color-mix(in_oklab,var(--primary)_32%,white)]" />
        <path d={paths[1]} className="fill-primary" />
        <path d={paths[2]} className="fill-[color-mix(in_oklab,var(--primary)_74%,black)]" />
      </svg>
    </AvatarPrimitive.Fallback>
  )
}

function ProfileAvatar({ seed, src, ...props }: Omit<React.ComponentProps<typeof Avatar>, "children"> & {
  seed: string
  src?: string | null
}) {
  const photo = src?.trim() || undefined
  return (
    <Avatar key={photo} {...props}>
      <AvatarFallback seed={seed} aria-hidden="true" />
      {photo && <AvatarImage src={photo} alt="" />}
    </Avatar>
  )
}

function AvatarBadge({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="avatar-badge"
      className={cn(
        "absolute right-0 bottom-0 z-10 inline-flex items-center justify-center rounded-full bg-primary text-primary-foreground bg-blend-color ring-2 ring-background select-none",
        "group-data-[size=sm]/avatar:size-2 group-data-[size=sm]/avatar:[&>svg]:hidden",
        "group-data-[size=default]/avatar:size-2.5 group-data-[size=default]/avatar:[&>svg]:size-2",
        "group-data-[size=lg]/avatar:size-3 group-data-[size=lg]/avatar:[&>svg]:size-2",
        className
      )}
      {...props}
    />
  )
}

function AvatarGroup({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="avatar-group"
      className={cn(
        "group/avatar-group flex -space-x-2 *:data-[slot=avatar]:ring-2 *:data-[slot=avatar]:ring-background",
        className
      )}
      {...props}
    />
  )
}

function AvatarGroupCount({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="avatar-group-count"
      className={cn(
        "relative flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs text-muted-foreground ring-2 ring-background group-has-data-[size=lg]/avatar-group:size-10 group-has-data-[size=sm]/avatar-group:size-6 [&>svg]:size-4 group-has-data-[size=lg]/avatar-group:[&>svg]:size-5 group-has-data-[size=sm]/avatar-group:[&>svg]:size-3",
        className
      )}
      {...props}
    />
  )
}

export {
  Avatar,
  AvatarImage,
  AvatarFallback,
  AvatarGroup,
  AvatarGroupCount,
  AvatarBadge,
  ProfileAvatar,
}

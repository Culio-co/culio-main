"use client"

import Link from "next/link"
import type { ComponentProps, ReactNode } from "react"
import { IconArrowRight, IconChevronDown, IconPlus } from "@tabler/icons-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { deepLinks } from "@/lib/dashboard/deep-links"

/** A rounded page with its corner folded at the top left, open at the bottom right for a glyph. */
function FileGlyph({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="size-[1.375rem]">
      {children}
    </svg>
  )
}

function FileImportIcon() {
  return (
    <FileGlyph>
      <path d="M12 21H7.5a3 3 0 0 1-3-3V9L10 3h6.5a3 3 0 0 1 3 3v11h-7.5" />
      <path d="M4.5 9H8a2 2 0 0 0 2-2V3" />
      <path d="m14.5 14.5-2.5 2.5 2.5 2.5" />
    </FileGlyph>
  )
}

function FileCodeIcon() {
  return (
    <FileGlyph>
      <path d="M10.5 21h-3a3 3 0 0 1-3-3V9L10 3h6.5a3 3 0 0 1 3 3v5.5" />
      <path d="M4.5 9H8a2 2 0 0 0 2-2V3" />
      <path d="m14.5 15-2 2 2 2" />
      <path d="m18 15 2 2-2 2" />
    </FileGlyph>
  )
}

function Option({ icon, title, body, ...props }: { icon: ReactNode; title: string; body: string } & Omit<ComponentProps<typeof DropdownMenuItem>, "children">) {
  return (
    <DropdownMenuItem
      className="gap-3 rounded-xl px-2.5 py-2.5 text-sm focus:bg-muted/70 [&_svg:not([class*='size-'])]:size-5"
      {...props}
    >
      <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted text-foreground/70!">{icon}</span>
      <span className="grid min-w-0 flex-1 leading-tight">
        <span className="text-[0.9375rem] text-foreground!">{title}</span>
        <span className="truncate text-muted-foreground!">{body}</span>
      </span>
      <IconArrowRight aria-hidden className="size-4.5! text-foreground/70! opacity-0 transition-opacity group-focus/dropdown-menu-item:opacity-100 group-data-highlighted/dropdown-menu-item:opacity-100" />
    </DropdownMenuItem>
  )
}

/** The page's primary action: Add contact, with a menu of every way to bring contacts in. */
export function AddContactMenu({ onManual }: { onManual: () => void }) {
  return (
    <div role="group" aria-label="Add contacts" className="flex">
      <Button size="md" className="rounded-r-none border-r-0" onClick={onManual}>
        <IconPlus aria-hidden /> Add contact
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label="More ways to add contacts"
          render={<Button size="icon-md" className="aspect-square rounded-l-none border-l-white/35 px-0" />}
        >
          <IconChevronDown aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" sideOffset={8} className="w-84 rounded-2xl p-2">
          <DropdownMenuGroup>
            <DropdownMenuLabel className="px-2.5 pt-1.5 pb-2 text-base font-medium text-foreground">Add contact</DropdownMenuLabel>
            <Option icon={<IconPlus />} title="Manual" body="Add one contact at a time" onClick={onManual} />
            <Option icon={<FileImportIcon />} title="CSV" body="Import list from a spreadsheet" render={<Link href={deepLinks.importContacts} />} />
            <Option icon={<FileCodeIcon />} title="JSON" body="Import structured data" render={<Link href={deepLinks.importContactsJson} />} />
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

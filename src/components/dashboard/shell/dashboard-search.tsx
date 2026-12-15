"use client"

import { SearchIcon } from "@/components/ui/search-icon"
import {
  IconBolt,
  IconFilter,
  IconInbox,
  IconSpeakerphone,
  IconTemplate,
  IconUsers,
} from "@tabler/icons-react"
import { useConvexAuth, useQueries, type RequestForQueries } from "convex/react"
import type { FunctionReturnType } from "convex/server"
import { useRouter } from "next/navigation"
import { Fragment, useEffect, useMemo, useRef, useState, type RefObject } from "react"

import { useWorkspace } from "@/components/dashboard/kit/workspace"
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Kbd, KbdGroup } from "@/components/ui/kbd"
import { deepLinks } from "@/lib/dashboard/deep-links"
import { navigation } from "@/lib/dashboard/nav"

import { api } from "../../../../convex/_generated/api"

type Results = FunctionReturnType<typeof api.search.queries.global>

type Result = {
  _id: string
  label: string
  detail?: string
}

const groups = [
  { key: "contacts", label: "Contacts", icon: IconUsers, href: deepLinks.contact },
  { key: "conversations", label: "Conversations", icon: IconInbox, href: deepLinks.conversation },
  { key: "campaigns", label: "Campaigns", icon: IconSpeakerphone, href: deepLinks.campaignDetail },
  { key: "templates", label: "Templates", icon: IconTemplate, href: deepLinks.templateDetail },
  { key: "segments", label: "Segments", icon: IconFilter, href: deepLinks.segmentDetail },
  { key: "automations", label: "Automations", icon: IconBolt, href: deepLinks.automationDetail },
] as const

const shortcuts = [
  {
    description: "Open or close workspace search",
    combinations: [["Control", "k"], ["Meta", "k"]],
  },
  {
    description: "Move between search results",
    combinations: [["ArrowUp"], ["ArrowDown"]],
  },
  { description: "Open the selected result", combinations: [["Enter"]] },
  { description: "Close the dialog", combinations: [["Escape"]] },
  { description: "Show keyboard shortcuts", combinations: [["Control", "/"], ["Meta", "/"]] },
]
const keyLabels: Record<string, string> = {
  Control: "Ctrl",
  Meta: "⌘",
  ArrowUp: "↑",
  ArrowDown: "↓",
  Escape: "Esc",
  k: "K",
}

type SearchPaletteProps = {
  inputRef: RefObject<HTMLInputElement | null>
  onSelect: (href: string) => void
}

function SearchPalette({ inputRef, onSelect }: SearchPaletteProps) {
  const { businessId, can } = useWorkspace()
  const { isAuthenticated } = useConvexAuth()
  const [input, setInput] = useState("")
  const [settled, setSettled] = useState("")
  const term = input.trim().replace(/\s+/g, " ")
  const hasSearchTerm = /[\p{L}\p{N}]/u.test(term)

  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(term), 200)
    return () => window.clearTimeout(timer)
  }, [term])

  const request = useMemo((): RequestForQueries => {
    if (!isAuthenticated || !hasSearchTerm || term !== settled) return {}

    return {
      global: {
        query: api.search.queries.global,
        args: { businessId, q: settled },
      },
    }
  }, [businessId, hasSearchTerm, isAuthenticated, settled, term])

  const result: Results | Error | undefined = useQueries(request).global
  const data = result instanceof Error ? undefined : result
  const sections = navigation.filter(
    (section) =>
      (!section.permission || can(section.permission)) &&
      section.label.toLowerCase().includes(term.toLowerCase()),
  )
  const hasResults = data && groups.some((group) => data[group.key].length)

  let message: string | undefined
  if (hasSearchTerm && result === undefined) {
    message = "Searching…"
  } else if (result instanceof Error) {
    message = "Workspace records couldn’t be searched. You can still open sections."
  } else if (term && !hasResults && !sections.length) {
    message = "No results."
  }

  return (
    <Command shouldFilter={false} loop className="min-h-0 bg-background">
      <CommandInput
        ref={inputRef}
        aria-label="Search contacts and workspace records"
        placeholder="Search this workspace…"
        value={input}
        onValueChange={setInput}
        autoComplete="off"
        maxLength={120}
        className="text-base md:text-sm"
      />
      {message && (
        <p role="status" className="px-2 pt-3 text-sm text-muted-foreground">
          {message}
        </p>
      )}
      <CommandList className="min-h-0 max-h-none flex-1 overscroll-contain pt-2 md:max-h-[50dvh]">
        {groups.map((group) => {
          const rows: Result[] = data?.[group.key] ?? []
          if (!rows.length) return null

          return (
            <CommandGroup key={group.key} heading={group.label}>
              {rows.map((row) => (
                <CommandItem
                  key={row._id}
                  value={group.key + ":" + row._id}
                  className="min-h-10 cursor-pointer md:min-h-9"
                  onSelect={() => onSelect(group.href(row._id))}
                >
                  <group.icon aria-hidden />
                  <span className="min-w-0 flex-1 text-sm [overflow-wrap:anywhere]">
                    {row.label}
                  </span>
                  {row.detail && (
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {row.detail}
                    </span>
                  )}
                </CommandItem>
              ))}
            </CommandGroup>
          )
        })}
        {!!sections.length && (
          <CommandGroup heading="Sections">
            {sections.map((section) => (
              <CommandItem
                key={section.href}
                value={section.href}
                className="min-h-10 cursor-pointer text-sm md:min-h-9"
                onSelect={() => onSelect(section.href)}
              >
                <section.icon aria-hidden /> {section.label}
              </CommandItem>
            ))}
          </CommandGroup>
        )}
      </CommandList>
    </Command>
  )
}

export function DashboardSearch() {
  const [open, setOpen] = useState(false)
  const [showShortcuts, setShowShortcuts] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const beforeSearch = useRef<HTMLElement | null>(null)
  const router = useRouter()

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.repeat) return

      const target = event.target instanceof HTMLElement ? event.target : null
      const inOverlay = target?.closest('[role="dialog"], [role="alertdialog"], [role="menu"]')
      const commandKey = (event.metaKey || event.ctrlKey) && !event.altKey
      if (!commandKey) return

      if (
        event.key.toLowerCase() === "k" &&
        !event.shiftKey &&
        !showShortcuts &&
        (open || !inOverlay)
      ) {
        event.preventDefault()
        if (!open) beforeSearch.current = target
        setOpen(!open)
      } else if (event.key === "/" && !open && !showShortcuts && !inOverlay) {
        event.preventDefault()
        setShowShortcuts(true)
      }
    }

    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [open, showShortcuts])

  function handleOpenChange(next: boolean) {
    if (next) beforeSearch.current = null
    setOpen(next)
  }

  function openResult(href: string) {
    setOpen(false)
    router.push(href)
  }

  function openShortcuts() {
    setOpen(false)
    setShowShortcuts(true)
  }

  return (
    <>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogTrigger
          aria-label="Search workspace"
          aria-keyshortcuts="Control+K Meta+K"
          title="Search workspace (Ctrl+K or ⌘K)"
          className="flex size-9 min-w-0 items-center justify-center justify-self-end rounded-xl text-muted-foreground
                     hover:bg-muted hover:text-foreground focus-visible:bg-muted focus-visible:text-foreground
                     md:w-full md:max-w-md md:justify-start md:justify-self-center md:gap-2 md:border md:border-edge md:px-2.5 lg:pr-[5.5px]"
        >
          <SearchIcon className="size-5 shrink-0" aria-hidden />
          <span className="hidden min-w-0 flex-1 truncate text-left text-sm md:block">
            Search…
          </span>
          <KbdGroup className="hidden shrink-0 gap-0.5 lg:inline-flex" aria-hidden>
            <Kbd size="sm" className="border-border text-muted-foreground">
              ⌘
            </Kbd>
            <Kbd size="sm" className="border-border text-muted-foreground">
              K
            </Kbd>
          </KbdGroup>
        </DialogTrigger>
        <DialogContent
          initialFocus={inputRef}
          finalFocus={() => beforeSearch.current ?? true}
          className="md:max-w-xl"
          bodyClassName="grid-rows-[auto_minmax(0,1fr)_auto] gap-3"
        >
          <div>
            <DialogTitle className="text-base">Search workspace</DialogTitle>
            <DialogDescription className="sr-only">
              Find contacts, conversations, campaigns, templates, segments, automations, or a dashboard section.
            </DialogDescription>
          </div>
          <SearchPalette inputRef={inputRef} onSelect={openResult} />
          <div className="flex items-center justify-end border-t pt-2">
            <button
              type="button"
              aria-keyshortcuts="Control+/ Meta+/"
              className="min-h-9 px-2 text-xs text-muted-foreground hover:text-foreground"
              onClick={openShortcuts}
            >
              Keyboard shortcuts
            </button>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={showShortcuts} onOpenChange={setShowShortcuts}>
        <DialogContent>
          <DialogTitle className="text-base">Keyboard shortcuts</DialogTitle>
          <dl className="divide-y">
            {shortcuts.map(({ combinations, description }) => (
              <div key={description} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <dt className="text-sm">{description}</dt>
                <dd className="flex items-center gap-2">
                  {combinations.map((keys, index) => (
                    <Fragment key={keys.join("+")}>
                      {index > 0 && (
                        <span className="text-xs text-muted-foreground">or</span>
                      )}
                      <KbdGroup>
                        {keys.map((key) => (
                          <Kbd key={key} size="sm" listenKey={key} aria-label={key}>
                            {keyLabels[key] ?? key}
                          </Kbd>
                        ))}
                      </KbdGroup>
                    </Fragment>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
        </DialogContent>
      </Dialog>
    </>
  )
}

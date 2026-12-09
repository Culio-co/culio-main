"use client"

import { Checkbox } from "@/components/ui/checkbox"
import { useMemo, useSyncExternalStore, type ReactNode } from "react"
import {
  tableFeatures,
  createSortedRowModel,
  rowSortingFeature,
  rowSelectionFeature,
  columnVisibilityFeature,
  sortFn_alphanumeric,
  useTable,
  type ColumnDef,
} from "@tanstack/react-table"
import { Button } from "@/components/ui/button"
import { ListSkeleton } from "./states"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"
import { IconAdjustmentsHorizontal, IconArrowDown, IconArrowUp, IconArrowsSort, IconSelector } from "@tabler/icons-react"

const visibilityChanged = "dashboard-columns-changed"
const emptyVisibility = () => "{}"

/** Columns can set `meta: { align: "right" }` to right-align numbers. */
const alignOf = (meta: unknown) => (meta as { align?: "left" | "right" } | undefined)?.align === "right"

const features = tableFeatures({
  rowSortingFeature,
  rowSelectionFeature,
  columnVisibilityFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric },
})
export function DataTable<T extends object>({
  rows,
  columns,
  getRowId,
  bulkActions,
  empty,
  loading,
  loadMore,
  loadingMore,
  columnStorageKey,
  selectLabel,
  label = "Results",
  mobileCards = false,
}: {
  rows: T[]
  columns: ColumnDef<typeof features, T>[]
  getRowId: (row: T) => string
  bulkActions?: (rows: T[]) => ReactNode
  empty: ReactNode
  loading?: boolean
  loadMore?: () => void
  loadingMore?: boolean
  columnStorageKey?: string
  selectLabel?: (row: T) => string
  label?: string
  mobileCards?: boolean
}) {
  const persisted = useSyncExternalStore(
    (listener) => {
      if (!columnStorageKey) return () => {}
      window.addEventListener("storage", listener)
      window.addEventListener(visibilityChanged, listener)
      return () => {
        window.removeEventListener("storage", listener)
        window.removeEventListener(visibilityChanged, listener)
      }
    },
    () => {
      try { return columnStorageKey ? localStorage.getItem(columnStorageKey) ?? "{}" : "{}" }
      catch { return "{}" }
    },
    emptyVisibility,
  )
  const visibility = useMemo(() => {
    try {
      return Object.fromEntries(Object.entries(JSON.parse(persisted)).filter(([, value]) => typeof value === "boolean")) as Record<string, boolean>
    } catch { return {} }
  }, [persisted])
  const table = useTable({
    features, data: rows, columns, getRowId,
    ...(columnStorageKey && {
      state: { columnVisibility: visibility },
      onColumnVisibilityChange: (updater) => {
        try {
          localStorage.setItem(columnStorageKey, JSON.stringify(typeof updater === "function" ? updater(visibility) : updater))
          window.dispatchEvent(new Event(visibilityChanged))
        } catch { /* Storage may be disabled. */ }
      },
    }),
  })
  if (loading) return <ListSkeleton label={`Loading ${label.toLowerCase()}…`} rows={5} />
  const loadButton = loadMore && (
    <Button type="button" size="sm" variant="outline" loading={loadingMore} focusableWhenDisabled
      onClick={() => { if (!loadingMore) loadMore() }}>
      Load more
    </Button>
  )
  if (!rows.length) return <>{empty}{loadButton && <div className="flex justify-center">{loadButton}</div>}</>
  const selected = table.getSelectedRowModel().rows.map((row) => row.original)
  const allSelected = table.getIsAllRowsSelected()
  const selectAll = () => (
    <Checkbox
      aria-label="Select all loaded rows"
      checked={allSelected}
      indeterminate={selected.length > 0 && !allSelected}
      onCheckedChange={checked => table.toggleAllRowsSelected(checked)}
    />
  )
  const sortable = mobileCards ? table.getVisibleLeafColumns().filter(col => col.getCanSort()) : []
  const hideable = table.getAllLeafColumns().length > 1
  const cellEdge = mobileCards ? "md:border-t md:border-edge" : "border-t border-edge"
  return (
    <section className="grid min-w-0 gap-3">
      {mobileCards && (
        <div className="flex flex-wrap items-center gap-2 text-sm md:hidden">
          {sortable.length > 0 && <details className="w-full">
            <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 rounded-lg border border-edge bg-card px-2.5 py-1 text-sm [&::-webkit-details-marker]:hidden">
              <IconArrowsSort aria-hidden className="size-4 text-muted-foreground" /> Sort rows
            </summary>
            <div className="mt-2 flex flex-wrap gap-2">
              {sortable.map(col => {
                const label = typeof col.columnDef.header === "string" ? col.columnDef.header : col.id
                const sort = col.getIsSorted()
                const direction = sort === "asc" ? "ascending" : "descending"
                return <Button key={col.id} size="sm" variant="outline" aria-pressed={!!sort}
                  className="aria-pressed:border-primary/40 aria-pressed:bg-primary/8 aria-pressed:text-primary"
                  aria-label={sort ? `${label}, ${direction}` : undefined} onClick={col.getToggleSortingHandler()}>
                  {label}{sort && <span aria-hidden>{sort === "asc" ? "↑" : "↓"}</span>}
                </Button>
              })}
            </div>
          </details>}
          {bulkActions && <label className="inline-flex cursor-pointer items-center gap-2 py-1">{selectAll()} Select all loaded rows</label>}
        </div>
      )}
      {bulkActions && <span className="sr-only" role="status">{selected.length} selected</span>}
      {bulkActions && selected.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-primary/20 bg-primary/5 px-3 py-2 text-sm" role="group" aria-label="Bulk actions">
          <span aria-hidden="true" className="mr-1 font-medium text-primary tabular-nums">{selected.length} selected</span> {bulkActions(selected)}
        </div>
      )}
      <div className={cn(
        "overflow-x-auto rounded-xl border border-edge bg-card focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
        mobileCards && "max-md:overflow-visible max-md:rounded-none max-md:border-0 max-md:bg-transparent",
      )}
        role="region" aria-label={label + " table"} tabIndex={0}>
        <table role="table" data-responsive-table={mobileCards ? "" : undefined} className="w-full text-left text-sm">
          <caption className="sr-only">{label}</caption>
          <thead role="rowgroup" className="bg-muted/45 text-xs text-muted-foreground">
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id} role="row">
                {bulkActions && (
                  <th role="columnheader" scope="col" className="w-10 py-2.5 pr-1 pl-4 align-middle">
                    <span className={cn("flex", mobileCards && "hidden md:flex")}>{selectAll()}</span>
                  </th>
                )}
                {group.headers.map((h) => (
                  <th
                    key={h.id}
                    role="columnheader"
                    scope={h.colSpan > 1 ? "colgroup" : "col"}
                    colSpan={h.colSpan}
                    className={cn("h-10 px-3 font-medium whitespace-nowrap first:pl-4 last:pr-4", alignOf(h.column.columnDef.meta) && "md:text-right")}
                    aria-sort={
                      h.column.getIsSorted() === "asc"
                        ? "ascending"
                        : h.column.getIsSorted() === "desc"
                          ? "descending"
                          : undefined
                    }
                  >
                    {!h.isPlaceholder &&
                      (h.column.getCanSort() ? (
                        <>
                          {mobileCards && <span className="md:hidden"><table.FlexRender header={h} /></span>}
                          <button className={cn(
                            alignOf(h.column.columnDef.meta) && "md:flex-row-reverse",
                            "group/sort items-center gap-1 rounded-md text-left hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring",
                            mobileCards ? "hidden md:inline-flex" : "inline-flex",
                            h.column.getIsSorted() && "text-foreground",
                          )}
                            onClick={h.column.getToggleSortingHandler()}>
                            <table.FlexRender header={h} />
                            {h.column.getIsSorted() === "asc" ? <IconArrowUp aria-hidden className="size-3.5" />
                              : h.column.getIsSorted() === "desc" ? <IconArrowDown aria-hidden className="size-3.5" />
                                : <IconSelector aria-hidden className="size-3.5 opacity-0 transition-opacity group-hover/sort:opacity-60 group-focus-visible/sort:opacity-60" />}
                          </button>
                        </>
                      ) : (
                        <table.FlexRender header={h} />
                      ))}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody role="rowgroup">
            {table.getRowModel().rows.map((row) => (
              <tr key={row.id} role="row" data-defer-card={mobileCards && rows.length > 50 ? true : undefined}
                className={cn(
                  "transition-colors hover:bg-muted/35 aria-selected:bg-primary/4",
                  mobileCards && "max-md:bg-card",
                )}
                aria-selected={bulkActions ? row.getIsSelected() : undefined}>
                {bulkActions && (
                  <td role="cell" data-card-select="" className={cn("py-3 pr-1 pl-4 align-middle", cellEdge)}>
                    <label className="flex">
                      <Checkbox
                        aria-label={selectLabel ? `Select ${selectLabel(row.original)}` : `Select row ${row.id}`}
                        checked={row.getIsSelected()}
                        onCheckedChange={checked => row.toggleSelected(checked)}
                      />
                    </label>
                  </td>
                )}
                {row.getVisibleCells().map((cell, index) => (
                  <td role="cell" className={cn("px-3 py-3 align-middle first:pl-4 last:pr-4", cellEdge, alignOf(cell.column.columnDef.meta) && "tabular-nums md:text-right")} key={cell.id}
                    data-card-title={index === 0 ? "" : undefined}
                    data-label={index > 0 && typeof cell.column.columnDef.header === "string" ? cell.column.columnDef.header : undefined}>
                    <table.FlexRender cell={cell} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 px-1 text-sm text-muted-foreground">
        <p className="tabular-nums">
          Showing {rows.length.toLocaleString()} {rows.length === 1 ? "row" : "rows"}{loadMore ? " so far" : ""}
        </p>
        <div className="flex items-center gap-2">
          {loadButton}
          {hideable && (
            <Popover>
              <PopoverTrigger render={<Button type="button" size="sm" variant="ghost" />}>
                <IconAdjustmentsHorizontal aria-hidden /> Manage fields
              </PopoverTrigger>
              <PopoverContent align="end" className="w-60 gap-1 rounded-xl p-1.5 text-sm">
                <p className="px-2 pt-1 pb-1.5 text-xs font-medium text-muted-foreground">Show columns</p>
                {table.getAllLeafColumns().map((col) => (
                  <label key={col.id} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-muted has-disabled:cursor-default has-disabled:opacity-60">
                    <Checkbox
                      checked={col.getIsVisible()}
                      onCheckedChange={checked => col.toggleVisibility(checked)}
                      disabled={!col.getCanHide() || (col.getIsVisible() && table.getVisibleLeafColumns().length === 1)}
                    />
                    {typeof col.columnDef.header === "string" ? col.columnDef.header : col.id}
                  </label>
                ))}
              </PopoverContent>
            </Popover>
          )}
        </div>
      </div>
    </section>
  )
}

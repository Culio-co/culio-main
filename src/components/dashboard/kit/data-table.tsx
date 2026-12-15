"use client"

import { Checkbox } from "@/components/ui/checkbox"
import { useMemo, useSyncExternalStore, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { useRouter } from "next/navigation"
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
import { CellSkeleton, LineSkeleton, type CellSkeletonKind } from "./states"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"
import { IconAdjustmentsHorizontal, IconArrowDown, IconArrowUp, IconArrowsSort, IconSelector } from "@tabler/icons-react"
import { RiCloseLine } from "react-icons/ri"

const visibilityChanged = "dashboard-columns-changed"
const emptyVisibility = () => "{}"

type ColumnMeta = { align?: "left" | "right"; skeleton?: CellSkeletonKind } | undefined
/** Columns can set `meta: { align: "right" }` to right-align numbers. */
const alignOf = (meta: unknown) => (meta as ColumnMeta)?.align === "right"
/** Columns can set `meta: { skeleton }` to choose the shape their cells show while rows load (see `CellSkeleton`). */
const skeletonOf = (meta: unknown) => (meta as ColumnMeta)?.skeleton ?? (alignOf(meta) ? "number" : "text")

const tableClassName = "w-full border-separate border-spacing-0 text-left text-sm"
const selectHeadClassName = "h-11 w-10 pr-1 pl-4 align-middle"
const selectCellClassName = "py-3 pr-1 pl-4 align-middle"
const cellClassName = "px-3 py-3 align-middle first:pl-4 last:pr-4"
const headClassName = (meta: unknown) => cn("h-11 px-3 font-normal whitespace-nowrap first:pl-4 last:pr-4", alignOf(meta) && "md:text-right")
const checkboxShape = <span className="size-4 shrink-0 rounded-[4px] border border-edge bg-card" />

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
  loadingRows = 8,
  loadMore,
  loadingMore,
  columnStorageKey,
  selectLabel,
  label = "Results",
  mobileCards = false,
  rowHref,
}: {
  rows: T[]
  columns: ColumnDef<typeof features, T>[]
  getRowId: (row: T) => string
  bulkActions?: (rows: T[]) => ReactNode
  empty: ReactNode
  loading?: boolean
  /** How many placeholder rows to draw while loading: about a page for lists, fewer for tables that usually hold a handful. */
  loadingRows?: number
  loadMore?: () => void
  loadingMore?: boolean
  columnStorageKey?: string
  selectLabel?: (row: T) => string
  label?: string
  mobileCards?: boolean
  /** Makes the whole row open this page. Keep a real link in the row too, for keyboard and screen reader users. */
  rowHref?: (row: T) => string
}) {
  const router = useRouter()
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
  const loadButton = loadMore && (
    <Button type="button" size="md" variant="outline" loading={loadingMore} loadingText="Loading…" focusableWhenDisabled
      onClick={() => { if (!loadingMore) loadMore() }}>
      Load more
    </Button>
  )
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
  const lastRow = table.getRowModel().rows.length - 1
  /* Body cells draw the inner card: rows sit on a white card inset in the muted frame that holds the header. */
  const bodyCell = (rowIndex: number, last = lastRow) => cn(
    "border-t border-edge transition-colors first:border-l last:border-r",
    rowIndex === 0 && "first:rounded-tl-xl last:rounded-tr-xl",
    rowIndex === last && "border-b first:rounded-bl-xl last:rounded-br-xl",
    // Phone cards tint the whole row instead, so cell fills only apply at table widths.
    mobileCards
      ? "md:bg-card md:group-hover/row:bg-[color-mix(in_oklab,var(--color-card),var(--color-muted)_45%)] md:group-aria-selected/row:bg-background"
      : "bg-card group-hover/row:bg-[color-mix(in_oklab,var(--color-card),var(--color-muted)_45%)] group-aria-selected/row:bg-background",
  )
  const frameClassName = cn(
    "overflow-x-auto rounded-2xl border border-edge bg-muted/60 px-1.5 pb-1.5",
    mobileCards && "max-md:overflow-visible max-md:rounded-none max-md:border-0 max-md:bg-transparent max-md:p-0",
  )
  if (loading) {
    const columns = table.getVisibleLeafColumns()
    // The loaded table's frame, real column headings, and rows of bars shaped like each column's cells.
    return (
      <section role="status" className="grid min-w-0 gap-3">
        <span className="sr-only">{`Loading ${label.toLowerCase()}…`}</span>
        <div aria-hidden className={frameClassName}>
          <table data-responsive-table={mobileCards ? "" : undefined} className={tableClassName}>
            <thead className="text-muted-foreground">
              {table.getHeaderGroups().map(group => (
                <tr key={group.id}>
                  {bulkActions && <th className={selectHeadClassName}><span className={cn("flex", mobileCards && "hidden md:flex")}>{checkboxShape}</span></th>}
                  {group.headers.map(h => (
                    <th key={h.id} colSpan={h.colSpan} className={headClassName(h.column.columnDef.meta)}>
                      {!h.isPlaceholder && <table.FlexRender header={h} />}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody>
              {Array.from({ length: loadingRows }, (_, rowIndex) => (
                <tr key={rowIndex} className={cn(mobileCards && "max-md:bg-card")}>
                  {bulkActions && <td data-card-select="" className={cn(selectCellClassName, bodyCell(rowIndex, loadingRows - 1))}><span className="flex">{checkboxShape}</span></td>}
                  {columns.map((column, index) => (
                    <td key={column.id} className={cn(cellClassName, bodyCell(rowIndex, loadingRows - 1))}
                      data-card-title={index === 0 ? "" : undefined}
                      data-label={index > 0 && typeof column.columnDef.header === "string" ? column.columnDef.header : undefined}>
                      <CellSkeleton kind={skeletonOf(column.columnDef.meta)} seed={rowIndex + index} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div aria-hidden className="flex h-9 items-center px-1">
          <LineSkeleton className="text-sm" bar="w-24" />
        </div>
      </section>
    )
  }
  // Directly inside PageBody, the empty state stretches to the bottom of the visible panel (see PageBody).
  if (!rows.length) return (
    <div data-table-fill="" className="flex flex-1 flex-col gap-3 [&>:first-child]:flex-1 [&>:first-child]:content-center">
      {empty}{loadButton && <div className="flex justify-center">{loadButton}</div>}
    </div>
  )
  return (
    <section className={cn("grid min-w-0 gap-3", bulkActions && selected.length > 0 && "pb-20")}>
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
      <div className={frameClassName}
        role="region" aria-label={label + " table"} tabIndex={0}>
        <table role="table" data-responsive-table={mobileCards ? "" : undefined} className={tableClassName}>
          <caption className="sr-only">{label}</caption>
          <thead role="rowgroup" className="text-muted-foreground">
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id} role="row">
                {bulkActions && (
                  <th role="columnheader" scope="col" className={selectHeadClassName}>
                    <span className={cn("flex", mobileCards && "hidden md:flex")}>{selectAll()}</span>
                  </th>
                )}
                {group.headers.map((h) => (
                  <th
                    key={h.id}
                    role="columnheader"
                    scope={h.colSpan > 1 ? "colgroup" : "col"}
                    colSpan={h.colSpan}
                    className={headClassName(h.column.columnDef.meta)}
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
                            "group/sort items-center gap-1 rounded-md text-left hover:text-foreground",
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
            {table.getRowModel().rows.map((row, rowIndex) => (
              <tr key={row.id} role="row" data-defer-card={mobileCards && rows.length > 50 ? true : undefined}
                className={cn("group/row", rowHref && "cursor-pointer", mobileCards && "max-md:bg-card max-md:aria-selected:bg-background")}
                onClick={rowHref && ((event) => {
                  // Controls and links in the row handle their own clicks, and selecting text shouldn't navigate.
                  if ((event.target as Element).closest("a, button, input, label, select, textarea, [role=checkbox], [data-card-select]")) return
                  if (window.getSelection()?.toString()) return
                  const href = rowHref(row.original)
                  if (event.metaKey || event.ctrlKey) window.open(href, "_blank", "noopener")
                  else router.push(href)
                })}
                aria-selected={bulkActions ? row.getIsSelected() : undefined}>
                {bulkActions && (
                  <td role="cell" data-card-select="" className={cn(selectCellClassName, bodyCell(rowIndex))}>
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
                  <td role="cell" className={cn(cellClassName, bodyCell(rowIndex), alignOf(cell.column.columnDef.meta) && "tabular-nums md:text-right")} key={cell.id}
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
              <PopoverTrigger render={<Button type="button" size="md" variant="ghost" />}>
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
      {bulkActions && selected.length > 0 && (
        <SelectionBar count={selected.length} onClear={() => table.resetRowSelection()}>{bulkActions(selected)}</SelectionBar>
      )}
    </section>
  )
}

/**
 * Floats at the bottom of the dashboard's content panel (beside the sidebar), whatever the table's height.
 * It only renders after the user selects rows, so reading `document` here never runs on the server.
 */
function SelectionBar({ count, onClear, children }: { count: number; onClear: () => void; children: ReactNode }) {
  const panel = document.getElementById("workspace-main")?.parentElement
  return createPortal(
    <div className={cn("pointer-events-none inset-x-0 bottom-6 z-40 flex justify-center px-4", panel ? "absolute" : "fixed")}>
      <div role="group" aria-label="Bulk actions" className={cn(
        "pointer-events-auto flex max-w-full flex-wrap items-center gap-1 rounded-full border border-edge bg-popover py-1.5 pr-1.5 pl-5 text-sm text-popover-foreground",
        "shadow-[0_8px_24px_-6px_rgb(0_0_0/0.12),0_2px_6px_-2px_rgb(0_0_0/0.06)]",
        "animate-in duration-200 fade-in slide-in-from-bottom-3 motion-reduce:animate-none",
      )}>
        <span aria-hidden="true" className="whitespace-nowrap tabular-nums">
          <span className="font-medium">{count.toLocaleString()}</span> <span className="text-muted-foreground">selected</span>
        </span>
        <span aria-hidden="true" className="-my-1.5 mx-2.5 w-px self-stretch bg-edge" />
        {children}
        <span aria-hidden="true" className="-my-1.5 mx-1 w-px self-stretch bg-edge" />
        <Button type="button" size="icon" variant="ghost" aria-label="Clear selection" onClick={onClear}
          className="rounded-full text-muted-foreground hover:text-foreground">
          <RiCloseLine aria-hidden className="size-5" />
        </Button>
      </div>
    </div>,
    panel ?? document.body,
  )
}

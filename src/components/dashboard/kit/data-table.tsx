"use client"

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
import { Skeleton } from "@/components/ui/skeleton"

const visibilityChanged = "dashboard-columns-changed"
const emptyVisibility = () => "{}"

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
  if (loading)
    return (
      <div aria-busy="true" aria-label="Loading rows" className="grid gap-2">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-10" />
        ))}
      </div>
    )
  if (!rows.length) return <>{empty}{loadMore && <Button variant="outline" onClick={loadMore} disabled={loadingMore}>{loadingMore ? "Loading…" : "Load more"}</Button>}</>
  const selected = table.getSelectedRowModel().rows.map((row) => row.original)
  const selectAll = () => (
    <input
      aria-label="Select all loaded rows"
      type="checkbox"
      checked={table.getIsAllRowsSelected()}
      onChange={table.getToggleAllRowsSelectedHandler()}
    />
  )
  const sortable = mobileCards ? table.getVisibleLeafColumns().filter(col => col.getCanSort()) : []
  return (
    <section className="grid min-w-0 gap-3">
      <details>
        <summary className="cursor-pointer">Columns</summary>
        <div className="flex flex-wrap gap-3">
          {table.getAllLeafColumns().map((col) => (
            <label key={col.id}>
              <input
                type="checkbox"
                checked={col.getIsVisible()}
                onChange={col.getToggleVisibilityHandler()}
                disabled={!col.getCanHide() || (col.getIsVisible() && table.getVisibleLeafColumns().length === 1)}
              />{" "}
              {typeof col.columnDef.header === "string" ? col.columnDef.header : col.id}
            </label>
          ))}
        </div>
      </details>
      {mobileCards && (
        <div className="space-y-2 text-sm md:hidden">
          {sortable.length > 0 && <details>
            <summary className="cursor-pointer">Sort rows</summary>
            <div className="mt-2 flex flex-wrap gap-2">
              {sortable.map(col => {
                const label = typeof col.columnDef.header === "string" ? col.columnDef.header : col.id
                const sort = col.getIsSorted()
                const direction = sort === "asc" ? "ascending" : "descending"
                return <Button key={col.id} size="sm" variant="outline" aria-pressed={!!sort}
                  aria-label={sort ? `${label}, ${direction}` : undefined} onClick={col.getToggleSortingHandler()}>
                  {label}{sort && <span aria-hidden>{sort === "asc" ? "↑" : "↓"}</span>}
                </Button>
              })}
            </div>
          </details>}
          {bulkActions && <label className="inline-flex cursor-pointer items-center gap-2 py-1">{selectAll()} Select all loaded rows</label>}
        </div>
      )}
      {bulkActions && selected.length > 0 && (
        <div className="flex flex-wrap items-center gap-3" role="group" aria-label="Bulk actions">
          {selected.length} selected {bulkActions(selected)}
        </div>
      )}
      <div className="overflow-x-auto">
        <table role="table" data-responsive-table={mobileCards ? "" : undefined} className="w-full text-left text-sm">
          <thead role="rowgroup">
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id} role="row">
                {bulkActions && (
                  <th role="columnheader">
                    <span className={mobileCards ? "hidden md:inline" : undefined}>{selectAll()}</span>
                  </th>
                )}
                {group.headers.map((h) => (
                  <th
                    key={h.id}
                    role="columnheader"
                    colSpan={h.colSpan}
                    className="border-b p-2"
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
                          <button className={mobileCards ? "hidden items-center gap-1 text-left md:inline-flex" : "inline-flex items-center gap-1 text-left"}
                            onClick={h.column.getToggleSortingHandler()}>
                            <table.FlexRender header={h} /><span aria-hidden>↕</span>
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
              <tr key={row.id} role="row">
                {bulkActions && (
                  <td role="cell" data-card-select="">
                    <label>
                      <input
                        aria-label={selectLabel ? `Select ${selectLabel(row.original)}` : `Select row ${row.id}`}
                        type="checkbox"
                        checked={row.getIsSelected()}
                        onChange={row.getToggleSelectedHandler()}
                      />
                    </label>
                  </td>
                )}
                {row.getVisibleCells().map((cell, index) => (
                  <td role="cell" className="border-b p-2" key={cell.id}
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
      {loadMore && (
        <Button variant="outline" onClick={loadMore} disabled={loadingMore}>
          {loadingMore ? "Loading…" : "Load more"}
        </Button>
      )}
    </section>
  )
}

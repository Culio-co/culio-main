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
  return (
    <section className="grid gap-3">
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
      {bulkActions && selected.length > 0 && (
        <div className="flex flex-wrap items-center gap-3" role="group" aria-label="Bulk actions">
          {selected.length} selected {bulkActions(selected)}
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {bulkActions && (
                  <th>
                    <input
                      aria-label="Select all loaded rows"
                      type="checkbox"
                      checked={table.getIsAllRowsSelected()}
                      onChange={table.getToggleAllRowsSelectedHandler()}
                    />
                  </th>
                )}
                {group.headers.map((h) => (
                  <th
                    key={h.id}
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
                        <button className="inline-flex items-center gap-1 text-left" onClick={h.column.getToggleSortingHandler()}>
                          <table.FlexRender header={h} /><span aria-hidden>↕</span>
                        </button>
                      ) : (
                        <table.FlexRender header={h} />
                      ))}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => (
              <tr key={row.id}>
                {bulkActions && (
                  <td>
                    <input
                      aria-label={selectLabel ? `Select ${selectLabel(row.original)}` : `Select row ${row.id}`}
                      type="checkbox"
                      checked={row.getIsSelected()}
                      onChange={row.getToggleSelectedHandler()}
                    />
                  </td>
                )}
                {row.getVisibleCells().map((cell) => (
                  <td className="border-b p-2" key={cell.id}>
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

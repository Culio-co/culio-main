"use client"

import { useLayoutEffect, useRef } from "react"

const activeTab = '[aria-selected="true"], [aria-current="page"]'

/**
 * The active tab's pill and underline, drawn once for the whole row so they
 * slide between tabs instead of jumping. Put it first inside an element using
 * `tabListClassName`; it follows whichever child tab is selected or current.
 */
export function TabIndicator() {
  const ref = useRef<HTMLSpanElement>(null)

  useLayoutEffect(() => {
    const indicator = ref.current
    const list = indicator?.parentElement
    if (!indicator || !list) return

    function place() {
      if (!indicator || !list) return
      const tab = list.querySelector<HTMLElement>(activeTab)
      if (!tab) {
        indicator.dataset.hidden = ""
        return
      }
      // Slide only once the pill has a first position, so the page doesn't open with it gliding in from the left.
      if (indicator.style.getPropertyValue("--tab-w")) indicator.dataset.ready = ""
      delete indicator.dataset.hidden
      indicator.style.setProperty("--tab-x", `${tab.offsetLeft}px`)
      indicator.style.setProperty("--tab-w", `${tab.offsetWidth}px`)
    }

    place()
    const sizes = new ResizeObserver(place)
    sizes.observe(list)
    for (const tab of list.children) if (tab !== indicator) sizes.observe(tab)
    const changes = new MutationObserver(() => {
      for (const tab of list.children) if (tab !== indicator) sizes.observe(tab)
      place()
    })
    changes.observe(list, { subtree: true, childList: true, attributes: true, attributeFilter: ["aria-selected", "aria-current"] })
    return () => {
      sizes.disconnect()
      changes.disconnect()
    }
  }, [])

  return (
    <span
      ref={ref}
      aria-hidden
      className="pointer-events-none absolute top-0 bottom-0 left-0 w-(--tab-w) translate-x-(--tab-x) data-hidden:opacity-0 data-ready:transition-[translate,width,opacity] data-ready:duration-300 data-ready:ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none!"
    >
      <span className="absolute inset-x-0 top-0 h-8 rounded-lg bg-primary/10" />
      <span className="absolute inset-x-0 bottom-0 h-0.5 bg-primary" />
    </span>
  )
}

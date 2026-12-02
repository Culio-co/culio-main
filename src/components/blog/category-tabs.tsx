"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { cn } from "@/lib/utils";

type Tab = { label: string; href: string; key: string };

/**
 * Blog category tabs. The highlight slides to the clicked tab straight away, before the
 * filtered list arrives from the server.
 */
export function CategoryTabs({ tabs, active, className }: { tabs: Tab[]; active: string; className?: string }) {
  const [selected, setSelected] = useState(active);
  const reduceMotion = useReducedMotion();

  // Follow the server's answer, e.g. after back/forward navigation.
  const [lastActive, setLastActive] = useState(active);
  if (active !== lastActive) {
    setLastActive(active);
    setSelected(active);
  }

  return <ul className={cn("flex overflow-x-auto [scrollbar-width:none]", className)}>
    {tabs.map(tab => {
      const isSelected = tab.key === selected;
      return <li key={tab.key} className="shrink-0 border-r border-dashed border-border md:min-w-44">
        <Link
          href={tab.href}
          scroll={false}
          onClick={() => setSelected(tab.key)}
          aria-current={isSelected ? "page" : undefined}
          className="group flex h-16 items-center justify-center px-3 focus-visible:outline-none"
        >
          <span className={cn(
            "relative isolate rounded-xl px-5 py-2.5 text-sm font-medium whitespace-nowrap transition-colors group-focus-visible:outline-2 group-focus-visible:outline-primary",
            isSelected ? "text-foreground" : "text-muted-foreground hover:text-foreground",
          )}>
            {isSelected && <motion.span
              layoutId="blog-category-highlight"
              className="absolute inset-0 -z-10 rounded-xl bg-secondary"
              transition={reduceMotion ? { duration: 0 } : { type: "spring", bounce: 0, visualDuration: 0.4 }}
            />}
            {tab.label}
          </span>
        </Link>
      </li>;
    })}
  </ul>;
}

"use client";

import { motion, useReducedMotion } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { cn } from "@/lib/utils";

type Heading = { id: string; title: string; subheading: boolean };
type Row = { top: number; bottom: number; x: number };

/** Horizontal position of the track for headings and subheadings. */
const TRACK_X = { heading: 1, subheading: 13 };
/** How far before and after a row the track bends when the depth changes. */
const BEND = 8;

/** Runs through every row; steps in and out for subheadings with a smooth S-bend. */
function trackPath(rows: Row[]) {
  if (rows.length === 0) return "";
  let path = `M ${rows[0].x} ${rows[0].top}`;
  rows.forEach((row, index) => {
    const next = rows[index + 1];
    if (!next || next.x === row.x) {
      path += ` L ${row.x} ${row.bottom}`;
      return;
    }
    const from = row.bottom - BEND;
    const to = next.top + BEND;
    const middle = (from + to) / 2;
    path += ` L ${row.x} ${from} C ${row.x} ${middle} ${next.x} ${middle} ${next.x} ${to}`;
  });
  return path;
}

/**
 * "Table of contents" card. A thin track runs down the left of the links, bending in for
 * subheadings, and a primary highlight slides along it to the section being read.
 */
export function ArticleToc({ headings }: { headings: Heading[] }) {
  const [active, setActive] = useState(headings[0]?.id);
  const [rows, setRows] = useState<Row[]>([]);
  const listRef = useRef<HTMLUListElement>(null);
  // After a click, keep that link active until the smooth scroll settles; a short section's
  // heading can otherwise end up above the "next" heading's line and lose the highlight.
  const pinned = useRef<string | null>(null);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const elements = headings.map(heading => document.getElementById(heading.id)).filter((el): el is HTMLElement => el !== null);
    if (elements.length === 0) return;
    // The active section is the last heading that has reached the top of the screen, just below
    // where a clicked heading lands (scroll-mt-25), so short sections still get their turn.
    let settle: ReturnType<typeof setTimeout> | undefined;
    const release = () => { pinned.current = null; };
    const update = () => {
      if (pinned.current) {
        clearTimeout(settle);
        settle = setTimeout(release, 300);
        return;
      }
      const line = 160;
      let current = elements[0].id;
      for (const el of elements) if (el.getBoundingClientRect().top <= line) current = el.id;
      setActive(current);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    window.addEventListener("scrollend", release);
    return () => {
      clearTimeout(settle);
      window.removeEventListener("scrollend", release);
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [headings]);

  // Measure each row so the track and highlight follow the links, including wrapped titles.
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const measure = () => setRows([...list.children].map((item, index) => {
      const el = item as HTMLElement;
      return { top: el.offsetTop, bottom: el.offsetTop + el.offsetHeight, x: headings[index]?.subheading ? TRACK_X.subheading : TRACK_X.heading };
    }));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    return () => observer.disconnect();
  }, [headings]);

  const scrollTo = (event: MouseEvent<HTMLAnchorElement>, id: string) => {
    const target = document.getElementById(id);
    if (!target) return;
    event.preventDefault();
    pinned.current = id;
    setActive(id);
    target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    history.replaceState(null, "", `#${id}`);
  };

  const activeIndex = Math.max(0, headings.findIndex(heading => heading.id === active));
  const activeRow = rows[activeIndex];
  const path = trackPath(rows);
  const height = rows.at(-1)?.bottom ?? 0;

  return <nav aria-labelledby="article-toc-title" className="rounded-xl border border-border bg-card p-5 shadow-[0_1px_2px_rgb(0_0_0/.04)] 2xl:p-6">
    <h2 id="article-toc-title" className="mb-3 text-sm font-medium">Table of contents</h2>
    <div className="max-h-[calc(100dvh-14rem)] overflow-y-auto">
      <div className="relative">
        {path && <svg aria-hidden="true" className="pointer-events-none absolute top-0 left-0 overflow-visible" width={TRACK_X.subheading + 2} height={height}>
          <defs>
            <clipPath id="article-toc-highlight">
              {activeRow && <motion.rect
                x={-2}
                width={TRACK_X.subheading + 6}
                initial={false}
                animate={{ attrY: activeRow.top, height: activeRow.bottom - activeRow.top }}
                transition={reduceMotion ? { duration: 0 } : { type: "spring", bounce: 0, visualDuration: 0.4 }}
              />}
            </clipPath>
          </defs>
          <path d={path} fill="none" strokeWidth={1.5} strokeLinecap="round" className="stroke-border" />
          <path d={path} fill="none" strokeWidth={2} strokeLinecap="round" clipPath="url(#article-toc-highlight)" className="stroke-primary" />
        </svg>}
        <ul ref={listRef}>{headings.map(heading => <li key={heading.id}>
          <a
            href={`#${heading.id}`}
            onClick={event => scrollTo(event, heading.id)}
            aria-current={active === heading.id ? "location" : undefined}
            title={heading.title}
            className={cn(
              "block truncate py-1.5 pe-1 text-sm leading-snug transition-colors hover:text-foreground",
              heading.subheading ? "ps-7" : "ps-4",
              active === heading.id ? "text-foreground" : "text-muted-foreground",
            )}
          >{heading.title}</a>
        </li>)}</ul>
      </div>
    </div>
  </nav>;
}

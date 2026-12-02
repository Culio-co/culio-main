"use client";

import { motion, useReducedMotion } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * The floating cards beside an article: contents on the left, sign-up on the right.
 * Each is centred vertically in the viewport and horizontally in the empty lane between the
 * screen edge and the frame's dashed side line, and they slide in from the edges only while the
 * reader is inside the article body. Shown from 2xl, where those lanes are wide enough.
 *
 * Lane widths mirror the marketing FRAME widths (2xl 73rem, 3xl 78rem): each lane is half the
 * viewport minus half the frame.
 */
export function ArticleRails({ bodyId, left, right }: { bodyId: string; left?: ReactNode; right: ReactNode }) {
  const [shown, setShown] = useState(false);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const body = document.getElementById(bodyId);
    if (!body) return;
    const update = () => {
      const { top, bottom } = body.getBoundingClientRect();
      const viewport = window.innerHeight;
      // In once the body's first lines reach the middle of the screen; out once its end has scrolled past it.
      setShown(top < viewport * 0.5 && bottom > viewport * 0.5);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [bodyId]);

  // A slide with no fade: each lane moves its full width, so the card travels right off the screen edge.
  const transition = reduceMotion ? { duration: 0 } : { type: "tween" as const, ease: [0.32, 0.72, 0, 1] as const, duration: 0.6 };
  const lane = "pointer-events-none fixed inset-y-0 z-30 hidden items-center justify-center px-4 2xl:flex w-[calc(50%_-_36.5rem)] 3xl:w-[calc(50%_-_39rem)]";
  const card = cn("w-full max-w-80", shown && "pointer-events-auto");

  return <>
    {left && <motion.div
      initial={false}
      animate={{ x: shown ? "0%" : "-100%" }}
      transition={transition}
      inert={!shown}
      className={cn(lane, "left-0")}
    ><div className={card}>{left}</div></motion.div>}
    <motion.div
      initial={false}
      animate={{ x: shown ? "0%" : "100%" }}
      transition={transition}
      inert={!shown}
      className={cn(lane, "right-0")}
    ><div className={card}>{right}</div></motion.div>
  </>;
}

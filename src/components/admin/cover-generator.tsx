"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { IconSparkles } from "@tabler/icons-react";
import { blogRequest } from "./blog-client";
import styles from "./post-editor.module.css";

export function CoverGenerator({ disabled, onSelect }: {
  disabled: boolean;
  onSelect: (file: File) => Promise<void>;
}) {
  const [brief, setBrief] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [generating, setGenerating] = useState(false);
  const [applying, setApplying] = useState<number | null>(null);
  const [error, setError] = useState("");
  const generation = useRef<AbortController | null>(null);

  useEffect(() => () => generation.current?.abort(), []);

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!brief.trim() || disabled || generation.current || applying !== null) return;

    const controller = new AbortController();
    generation.current = controller;
    setGenerating(true);
    setError("");
    try {
      const result = await blogRequest<{ images: string[] }>("/api/admin/blog/cover", {
        method: "POST",
        body: JSON.stringify({ brief }),
        signal: controller.signal,
      });
      setImages(result.images);
    } catch (failure) {
      if (!controller.signal.aborted) {
        setError(failure instanceof Error ? failure.message : "Couldn't generate covers.");
      }
    } finally {
      generation.current = null;
      if (!controller.signal.aborted) setGenerating(false);
    }
  }

  async function choose(url: string, index: number) {
    if (disabled || generating || applying !== null) return;
    setApplying(index);
    setError("");
    try {
      const [header, base64] = url.split(",", 2);
      const type = header.slice("data:".length, -";base64".length);
      const bytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0));
      await onSelect(new File([bytes], "generated-cover", { type }));
      setImages([]);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Couldn't apply this cover.");
    } finally {
      setApplying(null);
    }
  }

  const pending = disabled || generating || applying !== null;
  return <div className={styles.coverGenerator}>
    <form className={styles.coverBrief} onSubmit={generate}>
      <label>
        Cover idea
        <input
          value={brief}
          onChange={event => setBrief(event.target.value)}
          placeholder="e.g. A florist packing orders at the counter"
          maxLength={600}
          disabled={pending}
          required
        />
      </label>
      <button type="submit" disabled={pending || !brief.trim()}>
        <IconSparkles size={16} />
        {generating ? "Generating…" : "Generate 3 covers"}
      </button>
    </form>
    {generating && <p className={styles.muted} role="status">Creating on-brand options. This can take a minute or two.</p>}
    {error && <p className={styles.error} role="alert">{error}</p>}
    {images.length > 0 && <>
      <p className={styles.muted} role="status">{images.length === 3 ? "Choose a cover for this draft." : `Received ${images.length} of 3 covers. Choose one or generate again.`}</p>
      <div className={styles.coverOptions}>
        {images.map((url, index) => <button
          key={index}
          type="button"
          aria-label={`Use cover ${index + 1}`}
          disabled={pending}
          onClick={() => void choose(url, index)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt="" />
          <span>{applying === index ? "Applying…" : `Use cover ${index + 1}`}</span>
        </button>)}
      </div>
    </>}
  </div>;
}

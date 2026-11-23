"use client";
import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { TableKit } from "@tiptap/extension-table";
import StarterKit from "@tiptap/starter-kit";
import ImageExtension from "@tiptap/extension-image";
import Placeholder from "@tiptap/extension-placeholder";
import type { RichNode } from "../../../convex/lib/blog";
import { uploadBlogImage } from "./blog-client";
import styles from "./post-editor.module.css";

export function RichEditor({ content, onChange }: { content: RichNode; onChange: (body: RichNode) => void }) {
  const [link, setLink] = useState<string | null>(null);
  const [imageOpen, setImageOpen] = useState(false);
  const [tableOpen, setTableOpen] = useState(false);
  const tableButton = useRef<HTMLButtonElement>(null);
  const [alt, setAlt] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const editor = useEditor({
    extensions: [StarterKit.configure({ heading: { levels: [2, 3] }, link: { openOnClick: false } }), TableKit.configure({ table: { renderWrapper: true } }), ImageExtension, Placeholder.configure({ placeholder: "Tell your story…" })],
    content, immediatelyRender: false,
    editorProps: { attributes: { "aria-label": "Post content", role: "textbox", "aria-multiline": "true" } },
    onUpdate: ({ editor: current }) => onChange(current.getJSON() as RichNode),
  });
  const state = useEditorState({ editor, selector: ({ editor: current }) => ({ table: current?.isActive("table"), bold: current?.isActive("bold"), italic: current?.isActive("italic"), heading2: current?.isActive("heading", { level: 2 }), heading3: current?.isActive("heading", { level: 3 }), bullet: current?.isActive("bulletList"), ordered: current?.isActive("orderedList"), quote: current?.isActive("blockquote"), image: current?.isActive("image"), imageAlt: current?.getAttributes("image").alt ?? "" }) });
  if (!editor) return <p className={styles.muted}>Loading editor…</p>;
  async function insertImage() {
    if (!file || !alt.trim() || !editor) return; setUploading(true); setError("");
    try { const asset = await uploadBlogImage(file); editor.chain().focus().setImage({ src: asset.url, alt: alt.trim() }).run(); setImageOpen(false); setFile(null); setAlt(""); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "Image upload failed."); }
    finally { setUploading(false); }
  }
  function insertTable(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || editor.isActive("table")) return;
    const size = new FormData(event.currentTarget);
    const rows = Number(size.get("rows"));
    const cols = Number(size.get("columns"));
    if (![rows, cols].every(value => Number.isInteger(value) && value >= 1 && value <= 20)) return;
    if (editor.chain().focus().insertTable({ rows, cols, withHeaderRow: true }).run()) {
      setTableOpen(false);
    }
  }
  function setEditorLink() {
    if (!link?.trim()) { editor?.chain().focus().extendMarkRange("link").unsetLink().run(); setLink(null); return; }
    try {
      const url = new URL(link); if (!["http:", "https:", "mailto:"].includes(url.protocol)) throw new Error();
      editor?.chain().focus().extendMarkRange("link").setLink({ href: link.trim() }).run(); setLink(null); setError("");
    } catch { setError("Use a complete https:// address or mailto: link."); }
  }
  return <div>
    <div className={styles.stickyFormatting}>
      <div className={styles.richToolbar} role="toolbar" aria-label="Text formatting">
        <button type="button" aria-label="Bold" aria-pressed={state?.bold} onClick={() => editor.chain().focus().toggleBold().run()}><strong>B</strong></button>
        <button type="button" aria-label="Italic" aria-pressed={state?.italic} onClick={() => editor.chain().focus().toggleItalic().run()}><em>I</em></button>
        <button type="button" aria-label="Heading 2" aria-pressed={state?.heading2} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}>H2</button>
        <button type="button" aria-label="Heading 3" aria-pressed={state?.heading3} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}>H3</button>
        <button type="button" aria-pressed={state?.bullet} onClick={() => editor.chain().focus().toggleBulletList().run()}>Bullets</button>
        <button type="button" aria-pressed={state?.ordered} onClick={() => editor.chain().focus().toggleOrderedList().run()}>Numbered</button>
        <button type="button" aria-pressed={state?.quote} onClick={() => editor.chain().focus().toggleBlockquote().run()}>Quote</button>
        <button type="button" onClick={() => { setLink(editor.getAttributes("link").href ?? ""); setImageOpen(false); setTableOpen(false); }}>Link</button>
        <button type="button" onClick={() => { setImageOpen(!imageOpen); setLink(null); setTableOpen(false); }}>Image</button>
        <button
          ref={tableButton}
          type="button"
          disabled={state?.table}
          aria-expanded={tableOpen}
          onClick={() => { setTableOpen(!tableOpen); setLink(null); setImageOpen(false); }}
        >Insert table</button>
        <button type="button" onClick={() => editor.chain().focus().undo().run()}>Undo</button>
        <button type="button" onClick={() => editor.chain().focus().redo().run()}>Redo</button>
      </div>
      {state?.table && <div className={styles.richToolbar} role="group" aria-label="Table editing">
        <button type="button" onClick={() => editor.chain().focus().addRowAfter().run()}>Add row below</button>
        <button type="button" onClick={() => editor.chain().focus().addColumnAfter().run()}>Add column right</button>
        <button type="button" onClick={() => editor.chain().focus().deleteRow().run()}>Delete row</button>
        <button type="button" onClick={() => editor.chain().focus().deleteColumn().run()}>Delete column</button>
        <button type="button" onClick={() => editor.chain().focus().deleteTable().run()}>Delete table</button>
      </div>}
      {tableOpen && <form
        className={styles.tableSize}
        aria-label="Table size"
        onSubmit={insertTable}
        onKeyDown={event => {
          if (event.key === "Escape") {
            setTableOpen(false);
            tableButton.current?.focus();
          }
        }}
      >
        <label>Rows<input name="rows" type="number" min={1} max={20} defaultValue={3} required autoFocus /></label>
        <label>Columns<input name="columns" type="number" min={1} max={20} defaultValue={4} required /></label>
        <button type="submit" disabled={state?.table}>Insert</button>
        <button type="button" onClick={() => { setTableOpen(false); tableButton.current?.focus(); }}>Cancel</button>
      </form>}
      {link !== null && <div className={styles.inlineControls}><input aria-label="Link URL" value={link} onChange={event => setLink(event.target.value)} placeholder="https://…" /><button type="button" onClick={setEditorLink}>Apply link</button><button type="button" onClick={() => setLink(null)}>Cancel</button></div>}
      {imageOpen && <div className={styles.imageControls}><label>Image description<input value={alt} onChange={event => setAlt(event.target.value)} placeholder="Describe what the image shows" maxLength={300} /></label><input aria-label="Choose inline image" type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={event => setFile(event.target.files?.[0] ?? null)} /><button type="button" disabled={uploading || !file || !alt.trim()} onClick={insertImage}>{uploading ? "Uploading…" : "Upload and insert"}</button></div>}
      {state?.image && <label className={styles.imageDescription}>Selected image description<input value={state.imageAlt} onChange={event => editor.chain().updateAttributes("image", { alt: event.target.value }).run()} maxLength={300} /></label>}
      {error && <p className={styles.error} role="alert">{error}</p>}
    </div>
    <EditorContent editor={editor} className={styles.richContent} />
  </div>;
}

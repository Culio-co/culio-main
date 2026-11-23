import type { ReactNode } from "react";
import type { BlogFields, RichNode } from "../../../convex/lib/blog";
import styles from "./article.module.css";

export function articleHeadings(node: RichNode, path = "article"): { id: string; title: string; subheading: boolean }[] {
  if (node.type === "heading") {
    const title = node.content?.map(child => child.text ?? (child.type === "hardBreak" ? " " : "")).join("").trim();
    return title ? [{ id: path, title, subheading: node.attrs?.level === 3 }] : [];
  }
  return (node.content ?? []).flatMap((child, index) => articleHeadings(child, `${path}-${index + 1}`));
}

export function RichContent({ node, path = "article" }: { node: RichNode; path?: string }): ReactNode {
  const children = node.content?.map((child, index) => <RichContent key={index} node={child} path={`${path}-${index + 1}`} />);
  if (node.type === "text") {
    return (node.marks ?? []).reduce<ReactNode>((text, mark, index) => {
      if (mark.type === "bold") return <strong key={index}>{text}</strong>;
      if (mark.type === "italic") return <em key={index}>{text}</em>;
      if (mark.type === "strike") return <s key={index}>{text}</s>;
      if (mark.type === "underline") return <u key={index}>{text}</u>;
      if (mark.type === "code") return <code key={index}>{text}</code>;
      if (mark.type === "link") return <a key={index} href={mark.attrs?.href ?? "#"} rel="noopener noreferrer">{text}</a>;
      return text;
    }, node.text ?? "");
  }
  switch (node.type) {
    case "doc": return <>{children}</>;
    case "paragraph": return <p>{children ?? <br />}</p>;
    case "heading": return node.attrs?.level === 3 ? <h3 id={path}>{children}</h3> : <h2 id={path}>{children}</h2>;
    case "bulletList": return <ul>{children}</ul>;
    case "orderedList": return <ol start={typeof node.attrs?.start === "number" ? node.attrs.start : undefined}>{children}</ol>;
    case "table": return <div className={styles.tableScroll}><table><tbody>{children}</tbody></table></div>;
    case "tableRow": return <tr>{children}</tr>;
    case "tableHeader":
    case "tableCell": {
      const Cell = node.type === "tableHeader" ? "th" : "td";
      return <Cell colSpan={Number(node.attrs?.colspan ?? 1)} rowSpan={Number(node.attrs?.rowspan ?? 1)}>{children}</Cell>;
    }
    case "listItem": return <li>{children}</li>;
    case "blockquote": return <blockquote>{children}</blockquote>;
    case "codeBlock": return <pre><code>{children}</code></pre>;
    case "hardBreak": return <br />;
    case "horizontalRule": return <hr />;
    // Uploaded blog images use Convex storage URLs and retain their native aspect ratio.
    // eslint-disable-next-line @next/next/no-img-element
    case "image": return <figure><img src={String(node.attrs?.src ?? "")} alt={String(node.attrs?.alt ?? "")} loading="lazy" /></figure>;
    default: return null;
  }
}

export function Article({ fields, coverUrl, authorImageUrl, date, renderBody }: { fields: BlogFields; coverUrl: string | null; authorImageUrl?: string | null; date?: number; renderBody?: (body: ReactNode) => ReactNode }) {
  const body = <div className={styles.prose}><RichContent node={fields.body} /></div>;
  return <article className={styles.article}>
    {fields.category && <p className={styles.category}>{fields.category}</p>}
    <h1>{fields.title || "Untitled post"}</h1>
    {fields.excerpt && <p className={styles.excerpt}>{fields.excerpt}</p>}
    <div className={styles.byline}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {authorImageUrl && <img className={styles.avatar} src={authorImageUrl} alt={fields.author} width={40} height={40} />}
      <span>{fields.author}{date ? <> · <time dateTime={new Date(date).toISOString()}>{new Date(date).toLocaleDateString("en-GB", { year: "numeric", month: "long", day: "numeric", timeZone: "Africa/Accra" })}</time></> : null}</span></div>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {coverUrl && <img className={styles.cover} src={coverUrl} alt={fields.coverAlt} />}
    {renderBody ? renderBody(body) : body}
  </article>;
}

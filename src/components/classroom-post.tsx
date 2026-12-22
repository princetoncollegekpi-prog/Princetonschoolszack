import type { ReactNode } from "react";

export type Post = { id: string; kind: string; body: string; linkUrl: string; fileName: string | null; hasFile: boolean; dueOn: string | null; authorName: string; createdAt: string };

export function ClassroomPost({ post, fileHref, title, children }: { post: Post; fileHref: string; title?: string; children?: ReactNode }) {
  const day = (value: string) => new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Lagos" });
  return (
    <article className="post">
      <strong>{title ? `${title} · ` : ""}{post.kind === "assignment" ? "Assignment" : "Note"}</strong>
      <small> · {post.authorName} · {day(post.createdAt)}{post.dueOn && ` · due ${day(post.dueOn)}`}</small>
      <p>{post.body}</p>
      {post.hasFile && <a href={fileHref}>{post.fileName}</a>}
      {post.linkUrl && <a href={post.linkUrl} target="_blank" rel="noopener noreferrer">Open link</a>}
      {children}
    </article>
  );
}

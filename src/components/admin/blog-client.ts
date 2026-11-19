export class BlogRequestError extends Error {
  constructor(message: string, public code?: string, public status?: number) { super(message); }
}
export async function blogRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...init, headers: { "Content-Type": "application/json", ...init?.headers } });
  const data = await response.json();
  if (!response.ok) throw new BlogRequestError(data.error || "The request could not be completed.", data.code, response.status);
  return data as T;
}
export async function uploadBlogImage(file: File): Promise<{ storageId: string; url: string }> {
  if (file.size > 5 * 1024 * 1024 || !["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type)) throw new Error("Choose a JPEG, PNG, WebP, or GIF under 5 MB.");
  const { uploadUrl } = await blogRequest<{ uploadUrl: string }>("/api/admin/blog/images", { method: "POST", body: "{}" });
  const uploaded = await fetch(uploadUrl, { method: "POST", headers: { "Content-Type": file.type }, body: file });
  if (!uploaded.ok) throw new Error("The image upload failed. Please try again.");
  const { storageId } = await uploaded.json();
  return blogRequest("/api/admin/blog/images", { method: "POST", body: JSON.stringify({ storageId }) });
}

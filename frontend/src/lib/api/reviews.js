// Product review API — reviews are persisted in the backend, with one optional
// photo per review. Photos are served from the backend, so the browser needs
// the absolute URL rather than the relative path the API returns.

import { API_BASE_URL, api, isBackendEnabled } from "./client.js";

export function reviewsBackendEnabled() {
  return isBackendEnabled();
}

export function reviewImageUrl(path) {
  if (!path) return "";
  return path.startsWith("http") ? path : `${API_BASE_URL}${path}`;
}

export async function listReviews(sku) {
  const data = await api.get(`/api/v1/reviews/${encodeURIComponent(sku)}`);
  return (data.items || []).map((item) => ({ ...item, photo: reviewImageUrl(item.photo) }));
}

export async function createReview(payload, photo) {
  const form = new FormData();
  Object.entries(payload).forEach(([key, value]) => {
    if (value === undefined || value === null) return;
    form.append(key, typeof value === "boolean" ? String(value) : value);
  });
  if (photo) form.append("image", photo);

  // Multipart must not carry a JSON content type, so this bypasses api.post.
  const res = await fetch(`${API_BASE_URL}/api/v1/reviews`, { method: "POST", body: form });
  if (!res.ok) {
    const detail = await res.json().catch(() => ({}));
    throw new Error(detail.detail || `Review could not be posted (${res.status})`);
  }
  const saved = await res.json();
  return { ...saved, photo: reviewImageUrl(saved.photo) };
}

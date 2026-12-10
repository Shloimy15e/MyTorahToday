import type Video from "@/types/Video";

type DetailRequest = { publicRender: true } | { authToken: string | null };

export async function fetchVideoDetail(id: string, options: DetailRequest) {
  if (!/^\d+$/.test(id)) return { video: null, unauthorized: false };
  const init: RequestInit = "authToken" in options
    ? { cache: "no-store", headers: options.authToken ? { Authorization: `Token ${options.authToken}` } : {} }
    : { next: { revalidate: 300 } };
  const response = await fetch(`${process.env.BACKEND_URL}/api/videos/${id}/`, init);
  if (response.status === 404) return { video: null, unauthorized: false };
  if (response.status === 401 || (response.status === 403 && "publicRender" in options)) {
    return { video: null, unauthorized: true };
  }
  if (!response.ok) throw new Error("This teaching could not be loaded. Please try again.");
  const video: Video = await response.json();
  return { video: video?.id ? video : null, unauthorized: false };
}

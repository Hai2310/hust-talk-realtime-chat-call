const configuredOrigin = import.meta.env.VITE_API_BASE_URL?.trim();
export const backendOrigin = configuredOrigin
  ? new URL(configuredOrigin).origin
  : window.location.origin;

export function backendUrl(path: string): string {
  return backendOrigin + path;
}

export function attachmentUrl(url: string): string {
  return url.startsWith('/uploads/') ? backendUrl(url) : url;
}

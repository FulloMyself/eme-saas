const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '')
const apiUrl = (path: string) => /^https?:\/\//i.test(path) ? path : `${apiBaseUrl}${path}`

export async function apiRequest<T>(path: string, options: RequestInit = {}, tenantId?: string): Promise<T> {
  const headers = new Headers(options.headers)
  if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  if (tenantId) headers.set('X-Tenant-Id', tenantId)
  const response = await fetch(apiUrl(path), {
    credentials: 'include',
    ...options,
    headers,
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(body.error?.message ?? 'Request failed')
  return body as T
}

export async function downloadFile(path: string, tenantId: string): Promise<Blob> {
  const response = await fetch(apiUrl(path), {
    credentials: 'include',
    headers: { 'X-Tenant-Id': tenantId },
  })
  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    throw new Error(body.error?.message ?? 'Download failed')
  }
  return response.blob()
}

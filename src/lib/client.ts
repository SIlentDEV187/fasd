"use client";
export class ApiError extends Error { constructor(message: string, readonly status: number, readonly fields?: Record<string, string>, readonly code?: string) { super(message); } }
export async function apiFetch<T>(url: string, init?: Omit<RequestInit, "body"> & { body?: unknown }): Promise<T> {
  let r: Response;
  const form = init?.body instanceof FormData;
  try { r = await fetch(url, { ...init, headers: { ...(init?.body !== undefined && !form ? { "content-type": "application/json" } : {}), ...init?.headers }, body: init?.body === undefined ? undefined : form ? (init.body as FormData) : JSON.stringify(init.body) }); }
  catch { throw new ApiError("Keine Verbindung zum Server. Bitte Internetverbindung prüfen.", 0, undefined, "offline"); }
  if (r.status === 401 && typeof window !== "undefined") { window.location.href = `/anmelden?weiter=${encodeURIComponent(window.location.pathname)}`; }
  const j = (await r.json().catch(() => null)) as { error?: { message: string; fields?: Record<string, string>; code?: string } } | null;
  if (!r.ok) throw new ApiError(j?.error?.message ?? `Fehler ${r.status}`, r.status, j?.error?.fields, j?.error?.code);
  return j as T;
}
/** Führt einen Fachbefehl aus. Der Idempotenzschlüssel verhindert Doppelausführung bei Doppelklick oder Wiederholung. */
export const runCommand = <T = Record<string, unknown>>(name: string, input: unknown, key: string = crypto.randomUUID()) => apiFetch<T>(`/api/v1/commands/${name}`, { method: "POST", body: input ?? {}, headers: { "idempotency-key": key } });

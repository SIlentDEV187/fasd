import "server-only";
import { notFound as nf, redirect } from "next/navigation";
import { AppError } from "@/lib/errors";
/** Fachfehler auf Seitenebene in 404 bzw. „Kein Zugriff“ übersetzen. */
export async function pageData<T>(p: Promise<T>): Promise<T> { try { return await p; } catch (e) { if (e instanceof AppError && e.status === 404) nf(); if (e instanceof AppError && e.status === 403) redirect("/kein-zugriff"); throw e; } }
export type SP = Promise<Record<string, string | string[] | undefined>>;
/** Tabellenzustand aus der Adresszeile (Verlinkung aus Dashboard und Kennzahlen). */
export function tableState(sp: Record<string, string | string[] | undefined>) { const s = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined); let filters: Record<string, unknown> | undefined; try { filters = s("filters") ? (JSON.parse(s("filters")!) as Record<string, unknown>) : undefined; } catch { filters = undefined; } return { ...(s("q") ? { q: s("q")! } : {}), ...(s("sort") ? { sort: s("sort")!, dir: (s("dir") === "desc" ? "desc" : "asc") as "asc" | "desc" } : {}), ...(filters ? { filters } : {}), ...(s("page") ? { page: Number(s("page")) || 1 } : {}), ...(s("archived") === "1" ? { archived: true } : {}) }; }

"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Controller, useForm, type Resolver } from "react-hook-form";
import { toast } from "sonner";
import { ApiError, apiFetch } from "@/lib/client";
import { zodForFields, type Field, type ResourceMeta } from "@/lib/fields";
import { FieldInput } from "./field-input";
import { Panel } from "./layout";
import { Button } from "./ui";
export function useUnsavedWarning(dirty: boolean) { useEffect(() => { if (!dirty) return; const h = (e: BeforeUnloadEvent) => { e.preventDefault(); }; const c = (e: MouseEvent) => { const a = (e.target as HTMLElement).closest?.("a[href]"); if (a && !a.getAttribute("target") && !e.ctrlKey && !e.metaKey && !window.confirm("Ungespeicherte Änderungen verwerfen?")) { e.preventDefault(); e.stopPropagation(); } }; window.addEventListener("beforeunload", h); document.addEventListener("click", c, true); return () => { window.removeEventListener("beforeunload", h); document.removeEventListener("click", c, true); }; }, [dirty]); }
/** Generisches Formular: Validierung, Entwurf im Browser, Schutz vor Doppelabsenden und vor Datenverlust. */
export function ResourceForm({ meta, id, initial, returnTo, onSaved }: { meta: ResourceMeta; id?: string; initial: Record<string, unknown>; returnTo?: string; onSaved?: (id: string) => void }) {
  const router = useRouter(); const qc = useQueryClient(); const fields = useMemo(() => meta.fields.filter((f) => !f.readOnly && !f.hidden && !(id && f.createOnly)), [meta, id]); const draftKey = `entwurf:${meta.slug}:${id ?? "neu"}`; const [draft, setDraft] = useState<Record<string, unknown> | null>(null); const [banner, setBanner] = useState<string | null>(null); const [saved, setSaved] = useState(false);
  const defaults = useMemo(() => Object.fromEntries(fields.map((f) => [f.name, initial[f.name] ?? f.default ?? (f.type === "boolean" ? false : ["tags", "multiselect"].includes(f.type) ? [] : null)])), [fields, initial]);
  const form = useForm<Record<string, unknown>>({ defaultValues: defaults, resolver: zodResolver(zodForFields(fields) as never, undefined, { raw: true }) as unknown as Resolver<Record<string, unknown>> }); const { isDirty, isSubmitting, errors } = form.formState; const dirty = isDirty && !saved; useUnsavedWarning(dirty);
  useEffect(() => { try { const d = localStorage.getItem(draftKey); if (d) setDraft(JSON.parse(d) as Record<string, unknown>); } catch { /* defekter Entwurf wird ignoriert */ } }, [draftKey]);
  useEffect(() => { let t: ReturnType<typeof setTimeout>; const s = form.watch((v) => { clearTimeout(t); t = setTimeout(() => { if (meta.slug !== "mitarbeiter") localStorage.setItem(draftKey, JSON.stringify(v)); }, 600); }); return () => { clearTimeout(t); s.unsubscribe(); }; }, [form, draftKey, meta.slug]);
  const submit = form.handleSubmit(async (v) => {
    setBanner(null);
    try { const body = id ? { ...Object.fromEntries(Object.keys(form.formState.dirtyFields).map((k) => [k, v[k]])), expectedUpdatedAt: initial.updatedAt } : v; const r = await apiFetch<{ id: string }>(`/api/v1/${meta.slug}${id ? `/${id}` : ""}`, { method: id ? "PATCH" : "POST", body }); setSaved(true); localStorage.removeItem(draftKey); toast.success(id ? "Änderungen gespeichert" : `${meta.label.one} angelegt`); await qc.invalidateQueries(); if (onSaved) onSaved(r.id); else { router.push(returnTo ?? `/${meta.slug}/${r.id}`); router.refresh(); } }
    catch (e) { const x = e as ApiError; if (x.fields) for (const [k, m] of Object.entries(x.fields)) if (fields.some((f) => f.name === k)) form.setError(k, { message: m }, { shouldFocus: true }); setBanner(x.message); }
  });
  const groups = [...Map.groupBy(fields, (f: Field) => f.group ?? "")];
  return <form onSubmit={submit} noValidate className="flex max-w-4xl flex-col gap-4 pb-20">
    {draft && !isDirty && <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-info-soft px-4 py-2 text-info"><span>Es gibt einen nicht gespeicherten Entwurf auf diesem Gerät.</span><span className="flex gap-2"><Button size="sm" onClick={() => { for (const f of fields) if (f.name in draft) form.setValue(f.name, draft[f.name], { shouldDirty: true }); setDraft(null); }}>Entwurf übernehmen</Button><Button size="sm" variant="ghost" onClick={() => { localStorage.removeItem(draftKey); setDraft(null); }}>Verwerfen</Button></span></div>}
    {banner && <div role="alert" className="rounded-md bg-crit-soft px-4 py-3 text-crit">{banner}</div>}
    {groups.map(([g, fs]) => { const inner = <div className="grid gap-4 sm:grid-cols-2">{fs.map((f) => <Controller key={f.name} control={form.control} name={f.name} render={({ field }) => <FieldInput field={f} value={field.value} onChange={field.onChange} error={errors[f.name]?.message as string | undefined} />} />)}</div>; return <Panel key={g} title={g || (groups.length > 1 ? "Weitere Angaben" : undefined)}>{inner}</Panel>; })}
    <div className="sticky bottom-0 z-10 -mx-4 flex items-center gap-3 border-t bg-bg px-4 py-3 md:mx-0 md:px-0"><Button type="submit" variant="primary" loading={isSubmitting}>{id ? "Änderungen speichern" : `${meta.label.one} anlegen`}</Button><Button onClick={() => { if (!dirty || window.confirm("Ungespeicherte Änderungen verwerfen?")) { localStorage.removeItem(draftKey); setSaved(true); router.back(); } }}>Abbrechen</Button>{dirty && <span className="text-[13px] text-muted">Nicht gespeichert</span>}</div>
  </form>;
}

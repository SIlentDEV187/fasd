"use client";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronsUpDown, X } from "lucide-react";
import { Popover } from "radix-ui";
import { useState } from "react";
import { Command } from "cmdk";
import { apiFetch } from "@/lib/client";
import { cn } from "@/lib/cn";
import { inputStyle } from "./ui";
export type Option = { value: string; label: string; hint?: string };
/** Suchbare Auswahl verknüpfter Datensätze. multiple ⇒ Wert ist string[]. */
export function RelationPicker({ id, resource, value, onChange, multiple, invalid, disabled, placeholder = "Auswählen", describedBy }: { id?: string; resource: string; value: string | string[] | null | undefined; onChange: (v: string | string[] | null, o?: Option) => void; multiple?: boolean; invalid?: boolean; disabled?: boolean; placeholder?: string; describedBy?: string }) {
  const [open, setOpen] = useState(false); const [q, setQ] = useState(""); const sel = Array.isArray(value) ? value : value ? [value] : [];
  const opts = useQuery({ queryKey: ["lookup", resource, q], queryFn: () => apiFetch<Option[]>(`/api/v1/lookup/${resource}?q=${encodeURIComponent(q)}`), enabled: open, placeholderData: (p) => p }); const cur = useQuery({ queryKey: ["lookup-ids", resource, sel.join(",")], queryFn: () => apiFetch<Option[]>(`/api/v1/lookup/${resource}?ids=${sel.join(",")}`), enabled: sel.length > 0, staleTime: 60_000, placeholderData: (p) => p });
  const text = sel.length ? sel.map((s) => cur.data?.find((o) => o.value === s)?.label ?? opts.data?.find((o) => o.value === s)?.label ?? "…").join(", ") : placeholder;
  const pick = (o: Option) => { if (multiple) onChange(sel.includes(o.value) ? sel.filter((s) => s !== o.value) : [...sel, o.value], o); else { onChange(o.value, o); setOpen(false); } };
  return <Popover.Root open={open} onOpenChange={setOpen}><div className="relative"><Popover.Trigger id={id} disabled={disabled} aria-invalid={invalid || undefined} aria-describedby={describedBy} role="combobox" aria-expanded={open} className={cn(inputStyle, "flex items-center justify-between gap-2 text-left")}><span className={cn("truncate", !sel.length && "text-muted")}>{text}</span><ChevronsUpDown className="size-4 shrink-0 text-muted" aria-hidden /></Popover.Trigger>{sel.length > 0 && !disabled && <button type="button" onClick={() => onChange(multiple ? [] : null)} aria-label="Auswahl entfernen" className="absolute right-8 top-1/2 -translate-y-1/2 rounded bg-surface p-0.5 text-muted hover:text-ink"><X className="size-4" /></button>}</div>
    <Popover.Portal><Popover.Content align="start" sideOffset={4} className="pop z-[60] w-[max(var(--radix-popover-trigger-width),16rem)] rounded-md border bg-raised shadow-lg"><Command shouldFilter={false}><Command.Input value={q} onValueChange={setQ} placeholder="Suchen" className="w-full border-b bg-transparent px-3 py-2 outline-none" /><Command.List className="max-h-64 overflow-y-auto p-1">{opts.isError ? <p className="px-3 py-4 text-crit">{opts.error.message}</p> : opts.isPending ? <p className="px-3 py-4 text-muted">Lädt …</p> : <Command.Empty className="px-3 py-4 text-muted">Keine Treffer</Command.Empty>}{opts.data?.map((o) => <Command.Item key={o.value} value={o.value} onSelect={() => pick(o)} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 data-[selected=true]:bg-hover"><Check className={cn("size-4 shrink-0", sel.includes(o.value) ? "text-accent" : "invisible")} aria-hidden /><span className="min-w-0 flex-1 truncate">{o.label}</span>{o.hint && <span className="text-[12px] text-muted">{o.hint}</span>}</Command.Item>)}</Command.List></Command></Popover.Content></Popover.Portal></Popover.Root>;
}

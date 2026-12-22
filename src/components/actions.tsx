"use client";
import { useQueryClient } from "@tanstack/react-query";
import { MoreHorizontal } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { ApiError, runCommand } from "@/lib/client";
import type { ActionMeta } from "@/lib/fields";
import { FieldInput } from "./field-input";
import { Button, Dialog, Menu, MenuItem, type ButtonProps } from "./ui";
/** Führt einen Befehl aus; öffnet bei Eingaben oder Rückfragen einen Dialog. */
export function useAction(onDone?: (r: Record<string, unknown>) => void) {
  const router = useRouter(); const qc = useQueryClient(); const [act, setAct] = useState<ActionMeta | null>(null); const [vals, setVals] = useState<Record<string, unknown>>({}); const [errs, setErrs] = useState<Record<string, string>>({}); const [msg, setMsg] = useState<string | null>(null); const [busy, setBusy] = useState(false); const key = useRef("");
  const exec = async (a: ActionMeta, v: Record<string, unknown>) => {
    if (busy) return; setBusy(true); setErrs({}); setMsg(null);
    try { const r = await runCommand<Record<string, unknown>>(a.command, { ...a.input, ...v }, key.current); toast.success(a.success ?? `${a.label}: erledigt`); setAct(null); await qc.invalidateQueries(); if (a.redirect) router.push(a.redirect.replace(/\{(\w+)\}/g, (_, k: string) => String(r?.[k] ?? ""))); router.refresh(); onDone?.(r); }
    catch (e) { const x = e as ApiError; key.current = crypto.randomUUID(); if (a.fields?.length || a.confirm) { setErrs(x.fields ?? {}); setMsg(x.message); } else toast.error(x.fields ? Object.values(x.fields)[0] ?? x.message : x.message); } finally { setBusy(false); }
  };
  const start = (a: ActionMeta) => { key.current = crypto.randomUUID(); setErrs({}); setMsg(null); if (a.fields?.length || a.confirm) { setVals(Object.fromEntries((a.fields ?? []).map((f) => [f.name, f.default ?? null]))); setAct(a); } else void exec(a, {}); };
  const dialog = <Dialog open={Boolean(act)} onOpenChange={(o) => !o && !busy && setAct(null)} title={act?.label ?? ""} description={act?.confirm}>{act && <form noValidate onSubmit={(e) => { e.preventDefault(); void exec(act, vals); }} className="flex flex-col gap-4">{msg && <p role="alert" className="rounded-md bg-crit-soft px-3 py-2 text-crit">{msg}</p>}{act.fields?.map((f) => <FieldInput key={f.name} idPrefix="a" field={f} value={vals[f.name]} error={errs[f.name]} onChange={(v) => setVals((s) => ({ ...s, [f.name]: v }))} />)}<div className="flex justify-end gap-2"><Button onClick={() => setAct(null)} disabled={busy}>Abbrechen</Button><Button type="submit" variant={act.variant === "danger" ? "danger" : "primary"} loading={busy}>{act.label}</Button></div></form>}</Dialog>;
  return { start, dialog, busy };
}
export function ActionBar({ actions, onDone }: { actions: ActionMeta[]; onDone?: (r: Record<string, unknown>) => void }) {
  const { start, dialog, busy } = useAction(onDone); const main = actions.filter((a) => a.variant === "primary").slice(0, 2); const visible = main.length ? main : actions.slice(0, 1); const rest = actions.filter((a) => !visible.includes(a));
  return <>{visible.map((a) => <Button key={a.command + a.label} variant={a.variant ?? "secondary"} disabled={busy || Boolean(a.disabledReason)} title={a.disabledReason} onClick={() => start(a)}>{a.label}</Button>)}{rest.length === 1 ? <Button variant={rest[0]!.variant ?? "secondary"} disabled={busy} onClick={() => start(rest[0]!)}>{rest[0]!.label}</Button> : rest.length > 1 && <Menu trigger={<Button aria-label="Weitere Aktionen"><MoreHorizontal />Weitere</Button>}>{rest.map((a) => <MenuItem key={a.command + a.label} disabled={Boolean(a.disabledReason)} onSelect={() => setTimeout(() => start(a))} className={a.variant === "danger" ? "text-crit" : ""}>{a.label}</MenuItem>)}</Menu>}{dialog}</>;
}
export function ActionButton({ action, onDone, ...p }: { action: ActionMeta; onDone?: (r: Record<string, unknown>) => void } & Omit<ButtonProps, "onClick">) { const { start, dialog, busy } = useAction(onDone); return <><Button variant={action.variant ?? "secondary"} {...p} loading={busy} onClick={() => start(action)}>{p.children ?? action.label}</Button>{dialog}</>; }

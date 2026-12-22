"use client";
import type { VariantProps } from "class-variance-authority";
import { Loader2, X } from "lucide-react";
import { Dialog as RD, DropdownMenu as RM, Tabs as RT } from "radix-ui";
import * as React from "react";
import { cn } from "@/lib/cn";
import { buttonStyle } from "./button-style";
import { label as lbl, tone, type Tone } from "@/lib/labels";

export type ButtonProps = React.ComponentProps<"button"> & VariantProps<typeof buttonStyle> & { loading?: boolean };
export function Button({ className, variant, size, loading, children, disabled, type = "button", ...p }: ButtonProps) { return <button type={type} className={cn(buttonStyle({ variant, size }), className)} disabled={disabled || loading} aria-busy={loading || undefined} {...p}>{loading && <Loader2 className="animate-spin" aria-hidden />}{children}</button>; }
export const inputStyle = "w-full rounded-md border border-line-strong bg-surface px-3 h-9 text-ink placeholder:text-muted/80 focus:outline-2 focus:outline-accent focus:-outline-offset-1 disabled:bg-hover disabled:text-muted aria-invalid:border-crit";
export const Input = (p: React.ComponentProps<"input">) => <input {...p} className={cn(inputStyle, p.className)} />;
export const Textarea = (p: React.ComponentProps<"textarea">) => <textarea rows={4} {...p} className={cn(inputStyle, "h-auto py-2", p.className)} />;
export const Select = (p: React.ComponentProps<"select">) => <select {...p} className={cn(inputStyle, "pr-8", p.className)} />;
export function FormField({ label, id, error, help, required, unit, children, className }: { label: string; id: string; error?: string; help?: string; required?: boolean; unit?: string; children: React.ReactNode; className?: string }) {
  return <div className={cn("flex min-w-0 flex-col gap-1", className)}><label htmlFor={id} className="text-[13px] font-medium">{label}{required && <span className="text-crit after:content-['_*']" aria-hidden />}{unit && <span className="font-normal text-muted"> in {unit}</span>}</label>{children}{error ? <p id={`${id}-fehler`} role="alert" className="text-[13px] text-crit">{error}</p> : help ? <p id={`${id}-hilfe`} className="text-[13px] text-muted">{help}</p> : null}</div>;
}
const TONES: Record<Tone, string> = { neutral: "bg-hover text-muted", info: "bg-info-soft text-info", ok: "bg-ok-soft text-ok", warn: "bg-warn-soft text-warn", crit: "bg-crit-soft text-crit" };
export const Badge = ({ children, tone: t = "neutral", className }: { children: React.ReactNode; tone?: Tone; className?: string }) => <span className={cn("inline-flex items-center whitespace-nowrap rounded px-1.5 py-0.5 text-[12px] font-medium leading-4", TONES[t], className)}>{children}</span>;
export const StatusBadge = ({ value }: { value: unknown }) => (value ? <Badge tone={tone(value)}>{lbl(value)}</Badge> : null);
/** Kennfarbe des Geschäftsbereichs – immer zusammen mit Text verwenden. */
export const DivisionMark = ({ value, text = true }: { value?: unknown; text?: boolean }) => (value ? <span className="inline-flex items-center gap-1.5 whitespace-nowrap"><span aria-hidden className={cn("h-3.5 w-1 rounded-sm", { reinigung: "bg-reinigung", waescherei: "bg-waescherei", entruempelung: "bg-entruempelung" }[String(value)])} />{text ? lbl(value) : <span className="sr-only">{lbl(value)}</span>}</span> : null);

export function Dialog({ open, onOpenChange, title, description, children, wide }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: string; children: React.ReactNode; wide?: boolean }) {
  return <RD.Root open={open} onOpenChange={onOpenChange}><RD.Portal><RD.Overlay className="fixed inset-0 z-50 bg-brand-deep/50" /><RD.Content {...(description ? {} : { "aria-describedby": undefined })} className={cn("pop fixed z-50 flex max-h-[92dvh] w-full flex-col overflow-y-auto bg-raised p-5 shadow-xl max-sm:inset-x-0 max-sm:bottom-0 max-sm:rounded-t-xl sm:left-1/2 sm:top-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-lg", wide ? "sm:max-w-3xl" : "sm:max-w-lg")}><div className="mb-4 flex items-start justify-between gap-4"><div><RD.Title className="text-lg font-semibold">{title}</RD.Title>{description && <RD.Description className="mt-1 text-muted">{description}</RD.Description>}</div><RD.Close className="rounded p-1 text-muted hover:bg-hover" aria-label="Schließen"><X className="size-5" /></RD.Close></div>{children}</RD.Content></RD.Portal></RD.Root>;
}
export function Menu({ trigger, children, align = "end" }: { trigger: React.ReactNode; children: React.ReactNode; align?: "start" | "end" }) { return <RM.Root><RM.Trigger asChild>{trigger}</RM.Trigger><RM.Portal><RM.Content align={align} sideOffset={6} className="pop z-50 max-h-[70dvh] min-w-52 overflow-y-auto rounded-md border bg-raised p-1 shadow-lg">{children}</RM.Content></RM.Portal></RM.Root>; }
export const MenuItem = ({ className, ...p }: React.ComponentProps<typeof RM.Item>) => <RM.Item className={cn("flex cursor-pointer select-none items-center gap-2 rounded px-2.5 py-1.5 outline-none data-[highlighted]:bg-hover data-[disabled]:opacity-50 [&_svg]:size-4 [&_svg]:text-muted", className)} {...p} />;
export const MenuCheck = ({ className, children, ...p }: React.ComponentProps<typeof RM.CheckboxItem>) => <RM.CheckboxItem onSelect={(e) => e.preventDefault()} className={cn("flex cursor-pointer select-none items-center gap-2 rounded px-2.5 py-1.5 outline-none data-[highlighted]:bg-hover", className)} {...p}><span aria-hidden className={cn("size-3.5 rounded-sm border border-line-strong", p.checked && "border-accent bg-accent")} />{children}</RM.CheckboxItem>;
export const MenuLabel = ({ children }: { children: React.ReactNode }) => <RM.Label className="px-2.5 py-1.5 text-[12px] text-muted">{children}</RM.Label>;
export const MenuSeparator = () => <RM.Separator className="my-1 h-px bg-line" />;
export function Tabs({ tabs, defaultValue }: { tabs: Array<{ id: string; label: string; content: React.ReactNode }>; defaultValue?: string }) {
  const [v, setV] = React.useState(defaultValue && tabs.some((t) => t.id === defaultValue) ? defaultValue : tabs[0]?.id);
  return <RT.Root value={v} onValueChange={(x) => { setV(x); const u = new URL(window.location.href); u.searchParams.set("tab", x); window.history.replaceState(null, "", u); }}><RT.List className="-mx-4 mb-4 flex gap-1 overflow-x-auto border-b px-4 md:mx-0 md:px-0" aria-label="Bereiche">{tabs.map((t) => <RT.Trigger key={t.id} value={t.id} className="-mb-px whitespace-nowrap border-b-2 border-transparent px-3 py-2 text-muted hover:text-ink data-[state=active]:border-accent data-[state=active]:font-medium data-[state=active]:text-ink">{t.label}</RT.Trigger>)}</RT.List>{tabs.map((t) => <RT.Content key={t.id} value={t.id} tabIndex={-1}>{t.content}</RT.Content>)}</RT.Root>;
}

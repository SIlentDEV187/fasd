import type { ReactNode } from "react";
import type { Ctx } from "@/lib/server/context";
import type { Row } from "@/lib/server/db";
import type { Permission } from "@/lib/permissions";
/** Fachspezifische Erweiterung der generischen Detailseite. top = oberhalb der Tabs, tab = eigener Reiter (vor den Listen). */
export interface PanelDef { slug: string; id: string; label: string; placement: "top" | "tab"; permission?: Permission; Component: (p: { id: string; row: Row; ctx: Ctx }) => Promise<ReactNode> | ReactNode }

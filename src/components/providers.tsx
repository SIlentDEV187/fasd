"use client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Toaster } from "sonner";
export function Providers({ children }: { children: React.ReactNode }) { const [qc] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 10_000, retry: 1 } } })); useEffect(() => { const h = () => void qc.invalidateQueries(); window.addEventListener("bz:refresh", h); return () => window.removeEventListener("bz:refresh", h); }, [qc]); return <QueryClientProvider client={qc}>{children}<Toaster position="bottom-right" toastOptions={{ style: { background: "var(--raised)", color: "var(--ink)", border: "1px solid var(--line)" } }} closeButton /></QueryClientProvider>; }

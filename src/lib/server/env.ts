import "server-only";
export function env(name: string): string { const v = process.env[name]; if (!v) throw new Error(`Umgebungsvariable ${name} fehlt (siehe .env.example)`); return v; }
export const optEnv = (name: string) => process.env[name] || undefined;

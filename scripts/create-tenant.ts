import pg from "pg";
import { env } from "./_env";
import { addMember, createTenant } from "../src/lib/server/bootstrap";
/** Ersteinrichtung: ADMIN_EMAIL, ADMIN_NAME, ADMIN_PASSWORD, TENANT_NAME, TENANT_SLUG setzen und ausführen. Firmendaten danach in den Einstellungen vervollständigen. */
const c = new pg.Client({ connectionString: env("OWNER_DATABASE_URL") }); await c.connect();
if (env("ADMIN_PASSWORD").length < 12) throw new Error("ADMIN_PASSWORD muss mindestens 12 Zeichen haben");
const name = env("TENANT_NAME"); const t = await createTenant(c, { name, slug: env("TENANT_SLUG"), company: { name, street: "", zip: "", city: "", country: "DE", phone: "", email: env("ADMIN_EMAIL"), taxNumber: "", vatId: "", iban: "", bic: "", bankName: "", contactName: env("ADMIN_NAME") }, branch: { name: "Hauptsitz", code: "HQ", city: "", state: "BE" } });
await addMember(c, t, { email: env("ADMIN_EMAIL"), name: env("ADMIN_NAME"), password: env("ADMIN_PASSWORD"), role: "superadmin" }); await c.end(); console.log(`Mandant ${name} angelegt.`); process.exit(0);

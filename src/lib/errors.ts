/** Fachlicher Fehler mit verständlicher deutscher Meldung für die Oberfläche. */
export class AppError extends Error {
  constructor(message: string, readonly status = 400, readonly fields?: Record<string, string>, readonly code = "fehler") { super(message); this.name = "AppError"; }
}
export const notFound = (what = "Datensatz") => new AppError(`${what} wurde nicht gefunden.`, 404, undefined, "nicht_gefunden");
export const forbidden = (m = "Dafür fehlt Ihnen die Berechtigung.") => new AppError(m, 403, undefined, "verboten");
export const conflict = (m: string) => new AppError(m, 409, undefined, "konflikt");

type PgError = { code?: string; constraint?: string; message?: string; cause?: unknown };
/** Übersetzt Datenbankfehler in fachliche Fehler. Unbekannte Fehler werden unverändert zurückgegeben. */
export function translateError(e: unknown): unknown {
  if (e instanceof AppError) return e;
  let cur = e as PgError | undefined;
  while (cur && !(typeof cur.code === "string" && /^[0-9A-Z]{5}$/.test(cur.code)) && cur.cause) cur = cur.cause as PgError;
  if (!cur?.code) return e;
  switch (cur.code) {
    case "P0001": return new AppError(cur.message ?? "Vorgang nicht zulässig", 409, undefined, "regel");
    case "23P01": {
      const what = cur.constraint?.includes("vehicle") ? "Das Fahrzeug" : cur.constraint?.includes("equipment") ? "Die Maschine" : "Der Mitarbeiter";
      return new AppError(`${what} ist in diesem Zeitraum bereits verplant.`, 409, undefined, "doppelbuchung");
    }
    case "23505": return new AppError("Ein Datensatz mit diesen Angaben existiert bereits.", 409, undefined, "duplikat");
    case "23503": return new AppError("Ein verknüpfter Datensatz existiert nicht oder wird noch verwendet.", 409, undefined, "verknuepfung");
    case "23514": return new AppError("Ein Wert liegt außerhalb des zulässigen Bereichs.", 422, undefined, "wertebereich");
    case "23502": return new AppError("Eine Pflichtangabe fehlt.", 422, undefined, "pflichtfeld");
    case "22P02": case "22007": case "22008": case "22003": return new AppError("Ein Wert hat ein ungültiges Format.", 422, undefined, "format");
    case "42501": return new AppError("Zugriff verweigert.", 403, undefined, "verboten");
    default: return e;
  }
}

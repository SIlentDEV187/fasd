import "server-only";
import path from "node:path";
import PDFDocument from "pdfkit";
import { fmtDate, fmtMoney, fmtNumber, fmtPercent } from "@/lib/format";
import type { TaxGroup } from "@/lib/money";
import type { CompanySettings } from "./settings";

const font = (f: string) => path.join(process.cwd(), "node_modules/@fontsource/ibm-plex-sans/files", `ibm-plex-sans-latin-${f}-normal.woff`);
const INK = "#10243f", MUTED = "#5b6b80", LINE = "#d5dce5";
export interface LetterLine { pos?: string; description: string; quantity?: string; unit?: string; unitPrice?: string; discountPercent?: string; net?: string; kind?: string }
export interface Letter { title: string; number: string; company: CompanySettings; recipient: string[]; meta: Array<[string, string]>; intro?: string | null; lines?: LetterLine[]; sums?: { net: string; taxes: TaxGroup[]; gross: string; extra?: Array<[string, string, boolean?]> }; discountPercent?: string; closing?: Array<string | null | undefined>; signature?: { name: string; at: Date; strokes?: number[][][] | null }; table?: { head: string[]; widths: number[]; rows: string[][] }; pdfa?: { xml: Buffer; fileName: string; xmp: string }; demo?: boolean }
export type Doc = PDFKit.PDFDocument;

/** Geschäftsbrief in Anlehnung an DIN 5008. Enthält ausschließlich Kundendaten – nie Kosten oder Margen. */
export function renderLetter(l: Letter, extra?: (d: Doc) => void): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const d = new PDFDocument({ size: "A4", margins: { top: 50, left: 62, right: 50, bottom: 92 }, bufferPages: true, font: font("400"), info: { Title: `${l.title} ${l.number}`, Author: l.company.name }, lang: "de-DE", displayTitle: true, ...(l.pdfa ? { subset: "PDF/A-3b", pdfVersion: "1.7", tagged: true } : {}) } as PDFKit.PDFDocumentOptions);
    const chunks: Buffer[] = []; d.on("data", (c: Buffer) => chunks.push(c)); d.on("end", () => resolve(Buffer.concat(chunks))); d.on("error", reject);
    d.registerFont("r", font("400")); d.registerFont("b", font("600")); const c = l.company; const L = 62, R = 545, W = R - L;
    if (l.pdfa) { (d as unknown as { appendXML: (x: string) => void }).appendXML?.(l.pdfa.xmp); d.file(l.pdfa.xml, { name: l.pdfa.fileName, type: "text/xml", relationship: "Alternative", description: "Strukturierte Rechnungsdaten" } as never); }
    d.font("b").fontSize(15).fillColor(INK).text(c.name, L, 46); d.font("r").fontSize(8).fillColor(MUTED).text([c.street, `${c.zip} ${c.city}`, c.phone, c.email].filter(Boolean).join("  ·  "), L, 66);
    d.fontSize(7).text(`${c.name} · ${c.street} · ${c.zip} ${c.city}`, L, 128, { width: 240 }); d.fontSize(10).fillColor("#111"); let y = 142; for (const r of l.recipient.filter(Boolean)) { d.text(r, L, y, { width: 240 }); y = d.y; }
    let my = 128; for (const [k, v] of l.meta) { d.font("r").fontSize(8.5).fillColor(MUTED).text(k, 350, my, { width: 85 }); d.fillColor("#111").text(v, 437, my, { width: 108, align: "right" }); my = Math.max(d.y, my + 13) + 1; }
    d.font("b").fontSize(14).fillColor(INK).text(`${l.title} ${l.number}`, L, Math.max(y, my, 232) + 14, { width: W }); d.moveDown(0.5).font("r").fontSize(9.5).fillColor("#111"); if (l.intro) d.text(l.intro, { width: W }).moveDown(0.7);
    const bottom = () => d.page.height - 100; const ensure = (h: number) => { if (d.y + h > bottom()) { d.addPage(); d.y = 60; } };
    const X = { pos: L, desc: L + 26, qty: 322, price: 392, net: 470 };
    const head = () => { const yy = d.y; d.font("b").fontSize(8).fillColor(MUTED); d.text("Pos.", X.pos, yy); d.text("Beschreibung", X.desc, yy); d.text("Menge", X.qty, yy, { width: 65, align: "right" }); d.text("Einzelpreis", X.price, yy, { width: 70, align: "right" }); d.text("Netto", X.net, yy, { width: R - X.net, align: "right" }); d.moveTo(L, yy + 13).lineTo(R, yy + 13).strokeColor(LINE).lineWidth(0.8).stroke(); d.y = yy + 18; };
    if (l.lines) {
      head();
      for (const x of l.lines) {
        const bold = x.kind === "zwischensumme"; d.font(bold ? "b" : "r").fontSize(9); const h = d.heightOfString(x.description, { width: X.qty - X.desc - 8 }) + (Number(x.discountPercent) ? 11 : 0); if (d.y + h > bottom()) { d.addPage(); d.y = 60; head(); d.font(bold ? "b" : "r").fontSize(9); } const yy = d.y; d.fillColor("#111");
        if (x.pos) d.text(x.pos, X.pos, yy); d.text(x.description, X.desc, yy, { width: X.qty - X.desc - 8 }); const end = d.y;
        if (Number(x.discountPercent)) d.fontSize(8).fillColor(MUTED).text(`abzüglich ${fmtPercent(x.discountPercent!)} Rabatt`, X.desc, end).fontSize(9).fillColor("#111"); const e2 = d.y;
        if (x.quantity && !bold && x.kind !== "text") { d.text(`${fmtNumber(x.quantity, 3)} ${x.unit ?? ""}`, X.qty, yy, { width: 65, align: "right" }); d.text(fmtMoney(x.unitPrice), X.price, yy, { width: 70, align: "right" }); } if (x.net && x.kind !== "text") d.text(fmtMoney(x.net), X.net, yy, { width: R - X.net, align: "right" }); d.y = Math.max(end, e2, yy + 12) + 5;
      }
      d.moveTo(L, d.y).lineTo(R, d.y).strokeColor(LINE).stroke(); d.y += 8;
    }
    if (l.table) { const t = l.table; const row = (cells: string[], b: boolean) => { d.font(b ? "b" : "r").fontSize(8.5).fillColor(b ? MUTED : "#111"); const h = Math.max(...cells.map((s, i) => d.heightOfString(s || " ", { width: t.widths[i]! - 6 }))); ensure(h + 6); const yy = d.y; let x = L; cells.forEach((s, i) => { d.text(s, x, yy, { width: t.widths[i]! - 6 }); x += t.widths[i]!; }); d.y = yy + h + 3; d.moveTo(L, d.y).lineTo(R, d.y).strokeColor(LINE).lineWidth(0.5).stroke(); d.y += 4; }; row(t.head, true); for (const r of t.rows) row(r, false); d.y += 6; }
    if (l.sums) {
      const s = (k: string, v: string, b = false) => { ensure(16); const yy = d.y; d.font(b ? "b" : "r").fontSize(b ? 11 : 9.5).fillColor(b ? INK : "#111").text(k, 300, yy, { width: 165, align: "right" }); d.text(v, X.net, yy, { width: R - X.net, align: "right" }); d.y = yy + (b ? 18 : 14); };
      if (Number(l.discountPercent)) s("Gesamtrabatt", `- ${fmtPercent(l.discountPercent!)}`); s("Nettobetrag", fmtMoney(l.sums.net)); for (const t of l.sums.taxes) s(`Umsatzsteuer ${fmtPercent(t.rate)} auf ${fmtMoney(t.net)}`, fmtMoney(t.tax)); s("Gesamtbetrag", fmtMoney(l.sums.gross), true); for (const [k, v, b] of l.sums.extra ?? []) s(k, v, b);
    }
    d.x = L; d.y += 8; d.font("r").fontSize(9.5).fillColor("#111"); for (const t of l.closing ?? []) if (t) { ensure(d.heightOfString(t, { width: W })); d.text(t, L, d.y, { width: W }).moveDown(0.6); }
    extra?.(d);
    if (l.signature) { ensure(90); const y0 = d.y + 6; if (l.signature.strokes?.length) { d.save().translate(L, y0).scale(0.4); for (const st of l.signature.strokes) { st.forEach(([sx, sy], i) => (i ? d.lineTo(sx!, sy!) : d.moveTo(sx!, sy!))); d.strokeColor(INK).lineWidth(3).stroke(); } d.restore(); } d.y = y0 + 66; d.moveTo(L, d.y).lineTo(L + 220, d.y).strokeColor(MUTED).stroke(); d.y += 4; d.fontSize(8.5).fillColor(MUTED).text(`${l.signature.name}, ${fmtDate(l.signature.at)}`, L, d.y); }
    const n = d.bufferedPageRange().count;
    for (let i = 0; i < n; i++) {
      d.switchToPage(i); const m = d.page.margins.bottom; d.page.margins.bottom = 0; const fy = d.page.height - 78; d.moveTo(L, fy).lineTo(R, fy).strokeColor(LINE).lineWidth(0.8).stroke(); d.font("r").fontSize(7).fillColor(MUTED);
      [[c.name, c.owner, `${c.street}, ${c.zip} ${c.city}`], [`Tel. ${c.phone}`, c.email, c.web], [`USt-IdNr. ${c.vatId}`, `Steuernr. ${c.taxNumber}`, c.register], [c.bankName, `IBAN ${c.iban}`, `BIC ${c.bic}`]].forEach((col, j) => d.text(col.filter(Boolean).join("\n"), L + j * 122, fy + 7, { width: 118, lineGap: 1.5 })); d.text(`Seite ${i + 1} von ${n}`, R - 80, fy + 44, { width: 80, align: "right", lineBreak: false });
      if (c.isDemo) d.text("DEMO – synthetische Daten, kein gültiger Beleg", L, 26, { width: W, align: "center", lineBreak: false }); d.page.margins.bottom = m;
    }
    d.end();
  });
}

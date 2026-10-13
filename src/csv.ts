import { Currency, Entry, dateKey, decimalMoney, parseMoney, validateEntry } from './domain';
import { validateImportText } from './file-limits';
const columns = ['id', 'type', 'date', 'platform', 'category', 'amount', 'fees', 'tips', 'payment', 'note', 'currency'];
function quote(text: string): string {
  const safe = /^[=+\-@'\s]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}
export function exportCSV(entries: Entry[], currency: Currency): string {
  return '\uFEFF' + [columns.join(','), ...entries.map(e => [e.id, e.type, e.date, e.platform, e.category, decimalMoney(e.amount), decimalMoney(e.fees), decimalMoney(e.tips), e.payment, e.note, currency].map(quote).join(','))].join('\r\n');
}
// RFC 4180-style parsing: quoted commas, escaped quotes and newlines are supported.
export function parseCSV(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let cell = ''; let quoted = false; let closed = false;
  const source = text.replace(/^\uFEFF/, '');
  const finishCell = () => {
    if (row.length >= 100) throw new Error('The CSV has too many columns. Use a ShiftLedger export as your template.');
    if (cell.length > 10000) throw new Error('A CSV field is too long. Notes must be 1,000 characters or fewer.');
    row.push(cell); cell = ''; closed = false;
  };
  const finishRow = () => {
    finishCell();
    if (row.some(c => c.length)) {
      if (rows.length >= 50001) throw new Error('Import up to 50,000 records at a time.');
      rows.push(row);
    }
    row = [];
  };
  for (let i = 0; i < source.length; i++) {
    if (cell.length > 10000) throw new Error('A CSV field is too long. Notes must be 1,000 characters or fewer.');
    const ch = source[i];
    if (quoted) {
      if (ch === '"') { if (source[i + 1] === '"') { cell += '"'; i++; } else { quoted = false; closed = true; } }
      else cell += ch;
    } else if (ch === '"') { if (cell || closed) throw new Error('Malformed CSV quote.'); quoted = true; }
    else if (ch === ',') finishCell();
    else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && source[i + 1] === '\n') i++;
      finishRow();
    } else { if (closed) throw new Error('Unexpected text after a CSV quote.'); cell += ch; }
  }
  if (quoted) throw new Error('CSV contains an unclosed quote.');
  finishRow();
  return rows;
}
export function importCSV(text: string, currency: Currency, id: () => string): Entry[] {
  validateImportText(text);
  const [header, ...rows] = parseCSV(text);
  if (!header || !rows.length) throw new Error('The CSV has no records.');
  const headers = header.map(c => c.trim().toLowerCase());
  if (new Set(headers).size !== headers.length) throw new Error('The CSV has duplicate column names.');
  for (const key of columns.filter(k => k !== 'id')) if (!headers.includes(key)) throw new Error(`Missing column: ${key}. Export a CSV to get the template.`);
  if (rows.length > 50000) throw new Error('Import up to 50,000 records at a time.');
  return rows.map((row, i) => {
    try {
      if (row.length !== headers.length) throw new Error('Wrong number of columns.');
      const read = (name: string) => {
        const value = row[headers.indexOf(name)] ?? '';
        return /^'[=+\-@'\s]/.test(value) ? value.slice(1) : value;
      };
      if (read('currency').trim() !== currency) throw new Error(`Currency must be ${currency}. Currency conversion is not performed.`);
      const e: Entry = { id: read('id') || id(), type: read('type') as Entry['type'], date: read('date'), platform: read('platform'), category: read('category'), amount: parseMoney(read('amount')), fees: parseMoney(read('fees') || '0'), tips: parseMoney(read('tips') || '0'), payment: read('payment'), note: read('note') };
      validateEntry(e); if (e.date > dateKey()) throw new Error('Records cannot be dated in the future.'); return e;
    } catch (error) { throw new Error(`Row ${i + 2}: ${error instanceof Error ? error.message : 'Invalid record.'}`); }
  });
}
export function mergeEntries(existing: Entry[], incoming: Entry[]): { entries: Entry[]; added: number; skipped: number } {
  const ids = new Set(existing.map(e => e.id));
  const entries = [...existing]; let added = 0; let skipped = 0;
  for (const e of incoming) { if (ids.has(e.id)) { skipped++; continue; } ids.add(e.id); entries.push(e); added++; }
  return { entries, added, skipped };
}

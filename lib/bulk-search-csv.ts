// Parses a small CSV of query/location pairs for the Dashboard's bulk
// search upload. Reuses xlsx (already a dependency for export) rather than
// hand-rolling CSV parsing, real locations routinely contain commas
// ("Austin, TX"), which needs correct quoted-field handling to parse
// safely, exactly the kind of edge case a naive split(",") gets wrong.
import * as XLSX from "xlsx";

export interface BulkSearchRow {
  query: string;
  location: string;
  radius?: string;
}

export interface ParseBulkSearchCsvResult {
  rows: BulkSearchRow[];
  errors: string[];
}

// Caps how many searches one upload can queue, protecting both the user's
// own provider costs and the worker's queue from an accidentally huge file.
// Someone with a genuinely larger list splits it into multiple uploads.
export const MAX_BULK_SEARCH_ROWS = 50;

const QUERY_HEADERS = new Set(["query", "keyword", "keywords", "search", "term", "business", "business type", "category", "name"]);
const LOCATION_HEADERS = new Set(["location", "city", "place", "area", "town", "region", "address", "where"]);

export function parseBulkSearchCsv(csvText: string): ParseBulkSearchCsvResult {
  const trimmedInput = csvText.trim();
  if (!trimmedInput) {
    return { rows: [], errors: ["The file is empty."] };
  }

  const workbook = XLSX.read(csvText, { type: "string" });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const raw = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, blankrows: false });

  if (raw.length === 0) {
    return { rows: [], errors: ["The file is empty."] };
  }

  // A header row ("query,location") and a file with no header at all (just
  // straight into data) are both reasonable things for someone exporting
  // from a spreadsheet to produce, so detect rather than require one. A
  // header is matched by column name, in any order and with common
  // spreadsheet names ("Business, City"), so it is never queued as a search
  // and "location,query" doesn't swap the two.
  const first = raw[0].map((c) => String(c ?? "").trim().toLowerCase());
  const queryCol = first.findIndex((c) => QUERY_HEADERS.has(c));
  const locationCol = first.findIndex((c) => LOCATION_HEADERS.has(c));
  const hasHeader = queryCol !== -1 || locationCol !== -1;
  const radiusIdx = first.indexOf("radius");
  const cols = hasHeader
    ? {
        query: queryCol !== -1 ? queryCol : locationCol === 0 ? 1 : 0,
        location: locationCol !== -1 ? locationCol : queryCol === 1 ? 0 : 1,
        radius: radiusIdx !== -1 ? radiusIdx : 2,
      }
    : { query: 0, location: 1, radius: 2 };
  const dataRows = hasHeader ? raw.slice(1) : raw;

  const rows: BulkSearchRow[] = [];
  const errors: string[] = [];

  dataRows.forEach((cells, i) => {
    const rowNum = i + (hasHeader ? 2 : 1); // 1-indexed, accounts for the header line
    const query = String(cells[cols.query] ?? "").trim();
    const location = String(cells[cols.location] ?? "").trim();
    const radiusCell = cells[cols.radius];
    const radius = radiusCell != null && String(radiusCell).trim() ? String(radiusCell).trim() : undefined;

    if (!query && !location) return; // fully blank row (trailing newline, etc.), skip silently
    if (!query || !location) {
      errors.push(`Row ${rowNum}: needs both a query and a location, got "${query || "(empty)"}" and "${location || "(empty)"}".`);
      return;
    }
    rows.push({ query, location, radius });
  });

  if (rows.length > MAX_BULK_SEARCH_ROWS) {
    errors.push(`Only the first ${MAX_BULK_SEARCH_ROWS} rows will be queued (the file has ${rows.length}). Split a larger list into multiple uploads.`);
    rows.length = MAX_BULK_SEARCH_ROWS;
  }

  return { rows, errors };
}

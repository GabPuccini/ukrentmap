import { countyName } from "./format";
import { RENT_INDEX, type Beds, type DistrictData } from "./types";

/**
 * Counties for search, built on the device from the district data: each
 * district already knows its county (the one holding most of its postcodes),
 * so a county is simply the set of districts that name it.
 */

export interface County {
  /** name as stored in the data, e.g. "City and County of the City of London" */
  name: string;
  /** name as shown, e.g. "City of London" */
  label: string;
  districts: string[];
  /** [w, s, e, n] around its districts */
  bbox: [number, number, number, number];
  /** where to anchor its card: the county's label point */
  at: [number, number];
}

/** Lower case, "&" as "and", punctuation as spaces: "Tyne & Wear" -> "tyne and wear". */
export function normaliseName(s: string): string {
  return s
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function buildCounties(data: DistrictData, labels?: GeoJSON.FeatureCollection | null): County[] {
  const byName = new Map<string, County>();
  for (const [code, d] of Object.entries(data.d)) {
    if (!d.ct) continue;
    let c = byName.get(d.ct);
    if (!c) {
      c = { name: d.ct, label: countyName(d.ct), districts: [], bbox: [180, 90, -180, -90], at: d.p };
      byName.set(d.ct, c);
    }
    c.districts.push(code);
    const [w, s, e, n] = d.b ?? [d.p[0], d.p[1], d.p[0], d.p[1]];
    c.bbox = [Math.min(c.bbox[0], w), Math.min(c.bbox[1], s), Math.max(c.bbox[2], e), Math.max(c.bbox[3], n)];
  }
  for (const f of labels?.features ?? []) {
    const c = byName.get(String(f.properties?.n));
    if (c && f.geometry.type === "Point") c.at = f.geometry.coordinates as [number, number];
  }
  return [...byName.values()].sort((a, b) => a.label.localeCompare(b.label));
}

/**
 * Counties matching what has been typed. An exact name wins outright;
 * otherwise any county with a word starting with what was typed, whole-name
 * matches first ("york" -> North Yorkshire, South Yorkshire, West Yorkshire,
 * East Riding of Yorkshire). Anything with a digit is a postcode, never a county.
 */
export function matchCounties(query: string, counties: County[]): County[] {
  if (/\d/.test(query)) return [];
  const q = normaliseName(query);
  if (q.length < 2) return [];
  const exact = counties.filter((c) => normaliseName(c.label) === q || normaliseName(c.name) === q);
  if (exact.length) return exact;
  const starts = counties.filter((c) => normaliseName(c.label).startsWith(q));
  const words = counties.filter((c) => !starts.includes(c) && normaliseName(c.label).split(" ").some((w) => w.startsWith(q.split(" ")[0])) && normaliseName(c.label).includes(q));
  return [...starts, ...words];
}

export interface CountySummary {
  /** median of its districts' average rents for the bedroom count, or null if none published */
  median: number | null;
  /** its rent areas, cheapest first; those without a figure last */
  areas: { name: string; v: number | null; n: number }[];
  /** E, W or S: the country most of its districts are in */
  country: string | undefined;
}

export function summarise(c: County, data: DistrictData, beds: Beds): CountySummary {
  const idx = RENT_INDEX[beds];
  const values: number[] = [];
  const areas = new Map<string, { name: string; v: number | null; n: number }>();
  const countries = new Map<string, number>();
  for (const code of c.districts) {
    const d = data.d[code];
    const a = data.a[d.ra];
    const v = a?.r[idx] ?? null;
    if (v != null) values.push(v);
    const e = areas.get(d.ra) ?? { name: a?.n ?? d.la, v, n: 0 };
    e.n++;
    areas.set(d.ra, e);
    countries.set(d.cy, (countries.get(d.cy) ?? 0) + 1);
  }
  values.sort((x, y) => x - y);
  const m = values.length;
  const median = m ? (m % 2 ? values[(m - 1) / 2] : Math.round((values[m / 2 - 1] + values[m / 2]) / 2)) : null;
  const list = [...areas.values()].sort((x, y) => (x.v ?? Infinity) - (y.v ?? Infinity));
  return { median, areas: list, country: [...countries.entries()].sort((x, y) => y[1] - x[1])[0]?.[0] };
}

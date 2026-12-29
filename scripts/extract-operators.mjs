import fs from 'node:fs';
import path from 'node:path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const MODULE_ID = 'e09fd6ca-29cd-445a-9a75-99bc52cffd1d';
const NT_API_BASE = `https://appnt.gold.extension.gopublic.dk/api/${MODULE_ID}/koereplaner`;
const CACHE_DIR = path.resolve('data/nt_cache');
const PDF_DIR = path.join(CACHE_DIR, 'pdfs');
const PDF_PARSED_CACHE_PATH = path.resolve('data/pdf-operators-cache.json');
const OUT_DIR = path.resolve('public/data');
const ROUTES_DIR = path.join(OUT_DIR, 'routes');

const USE_CACHED = process.argv.includes('--cached');
const DRY_RUN = process.argv.includes('--dry-run');

// Officiel fallback fra ntrejse.dk/om-nt/vores-partnere til ruter uden PDF eller hvor PDF ikke angiver vognmand
const FALLBACK_OPERATORS = {
  // Midtbus Jylland (Telebusser)
  '30': ['MBJ'], '31': ['MBJ'], '32': ['MBJ'], '33': ['MBJ'], '37': ['MBJ'], '38': ['MBJ'],
  // Terndrup Taxa & Turistbusser (Telebusser)
  '34': ['TTT'], '35': ['TTT'], '39': ['TTT'], '40@Aalborg': ['TTT'], '41': ['TTT'],
  '43': ['TTT'], '44': ['TTT'], '47': ['TTT'], '48': ['TTT'], '49': ['TTT'],
  // Tide Bus (Aalborg by/ekspres/nat)
  '18E': ['TID'],
  '21N': ['TID'], '22N': ['TID'], '23N': ['TID'], '24N': ['TID'],
  '25N': ['TID'], '26N': ['TID'], '27N': ['TID'],
  // Nordjyske Jernbaner (regionaltog – fallback hvis PDF mangler i NT API)
  '75': ['NJ'], '76': ['NJ'],
  // Øvrige fra vores-partnere hvor PDF ikke gav match
  '213': ['KEO', 'TTT'],
  '276': ['KEO', 'SOL'],
  '470': ['DØS'],
};

// Canonical operator names and default short codes (matching NT's own PDF abbreviations)
const KNOWN_OPERATORS = [
  { code: 'TTT', name: 'Terndrup Taxa & Turistbusser', aliases: ['Terndrup Taxa & Turistbusser', 'Terndrup Taxa'] },
  { code: 'KEO', name: 'Keolis Tylstrup', aliases: ['Keolis Tylstrup'] },
  { code: 'KEO', name: 'Keolis', aliases: ['Keolis'] },
  { code: 'TID', name: 'Tidebus', aliases: ['Tidebus', 'Tide Bus'] },
  { code: 'MBJ', name: 'Midtbus Jylland', aliases: ['Midtbus Jylland'] },
  { code: 'DT', name: 'Ditobus Linjetrafik', aliases: ['Ditobus Linjetrafik', 'Ditobus'] },
  { code: 'GC', name: 'GoCollective', aliases: ['GoCollective'] },
  { code: 'FAA', name: 'Fårup Rute- og Turistbusser', aliases: ['Fårup Rute- og Turistbusser'] },
  { code: 'OL', name: 'Olesens Busser', aliases: ['Olesens Busser'] },
  { code: 'NJ', name: 'Nordjyske Jernbaner', aliases: ['Nordjyske Jernbaner'] },
  { code: 'DØS', name: 'Døstrup Turistfart', aliases: ['Døstrup Turistfart'] },
  { code: 'SOL', name: 'Solsidens Turistfart', aliases: ['Solsidens Turistfart'] },
  { code: 'VEB', name: 'Vebbestrup Turistfart', aliases: ['Vebbestrup Turistfart'] },
];

const DEFAULT_CODE_BY_NAME = new Map(KNOWN_OPERATORS.map((o) => [o.name, o.code]));

const CITY_PREFIX_MAP = {
  Aalborg: ['AA'],
  Frederikshavn: ['FR'],
  Hobro: ['HO'],
  Hjørring: ['HJ'],
  Thisted: ['TH'],
  'Nykøbing Mors': ['NY'],
  Brønderslev: ['BR'],
};

function norm(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/æ/g, 'ae')
    .replace(/ø/g, 'oe')
    .replace(/å/g, 'aa')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function urlToPdfPath(url) {
  const safeName = url.replace(/^https?:\/\//i, '').replace(/[^a-zA-Z0-9._-]/g, '_');
  return path.join(PDF_DIR, safeName);
}

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let i = 0;
  async function worker() {
    while (i < items.length) {
      const idx = i++;
      results[idx] = await fn(items[idx], idx);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

async function loadNtScheduleDetails() {
  fs.mkdirSync(PDF_DIR, { recursive: true });
  const detailsPath = path.join(CACHE_DIR, 'details.json');

  if (USE_CACHED && fs.existsSync(detailsPath)) {
    return JSON.parse(fs.readFileSync(detailsPath, 'utf8'));
  }

  console.log('Henter køreplan-oversigt fra ntrejse.dk API...');
  const schedules = await fetchJson(`${NT_API_BASE}/schedules`);
  const list = Array.isArray(schedules) ? schedules : schedules.schedules || schedules.items || [];
  fs.writeFileSync(path.join(CACHE_DIR, 'schedules.json'), JSON.stringify(schedules, null, 2));

  console.log(`Henter detaljer for ${list.length} NT-køreplaner...`);
  const details = await mapLimit(list, 10, async (item) => {
    const id = item.id || item.Id;
    const sid = item.sid || item.Sid || '';
    try {
      const detail = await fetchJson(
        `${NT_API_BASE}/schedule-detail?id=${encodeURIComponent(id)}&sid=${encodeURIComponent(sid)}`
      );
      return { item, detail };
    } catch (err) {
      return { item, error: err.message };
    }
  });
  fs.writeFileSync(detailsPath, JSON.stringify(details, null, 2));

  // Download all missing timetable PDFs
  const pdfUrls = new Set();
  for (const entry of details) {
    for (const p of getSchedulePdfUrls(entry)) {
      pdfUrls.add(p.url);
    }
  }

  console.log(`Sikrer ${pdfUrls.size} PDF-køreplaner i cache...`);
  let downloaded = 0;
  let failed = 0;
  let consecutiveFailures = 0;
  let abortedDownloads = false;
  await mapLimit([...pdfUrls], 10, async (url) => {
    const outPath = urlToPdfPath(url);
    if (fs.existsSync(outPath) && fs.statSync(outPath).size > 0) return;
    if (abortedDownloads) return;
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; NT-Koereplaner/1.0)' },
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) {
        failed++;
        return;
      }
      const buf = Buffer.from(await res.arrayBuffer());
      fs.writeFileSync(outPath, buf);
      downloaded++;
      consecutiveFailures = 0;
    } catch {
      failed++;
      consecutiveFailures++;
      if (downloaded === 0 && consecutiveFailures >= 12 && !abortedDownloads) {
        abortedDownloads = true;
        console.warn(
          'Advarsel: media.ntbus.dk svarer ikke (timeout/blokeret) – springer resterende PDF-downloads over og bruger data/pdf-operators-cache.json.'
        );
      }
    }
  });
  if (downloaded > 0) console.log(`Hentede ${downloaded} nye PDF-filer.`);
  if (failed > 0) console.log(`Kunne ikke hente ${failed} PDF-filer (bruger cachede operatørdata hvor tilgængelig).`);
  return details;
}

function getSchedulePdfUrls(entry) {
  const urls = [];
  const seen = new Set();
  const pushUrl = (url, text) => {
    if (!url || !/\.pdf(\?|$)/i.test(url)) return;
    if (/Ferieperioder|terminalKort|Natbuskort/i.test(url)) return;
    if (seen.has(url)) return;
    seen.add(url);
    urls.push({ url, text: text || '' });
  };

  if (entry.detail?.fileLinks) {
    for (const fl of entry.detail.fileLinks) {
      pushUrl(fl.url, `${fl.text1 || ''} ${fl.text2 || ''} ${fl.buttonText || ''}`.trim());
    }
  }
  if (entry.item?.timetableFileUrl) {
    pushUrl(entry.item.timetableFileUrl, entry.item.timetableFileLinkText || '');
  }

  // Prefer regular/year-round PDF over summer/holiday-only variants
  urls.sort((a, b) => {
    const aSpec = /sommer|ferie|flex/i.test(a.url + ' ' + a.text) ? 1 : 0;
    const bSpec = /sommer|ferie|flex/i.test(b.url + ' ' + b.text) ? 1 : 0;
    return aSpec - bSpec;
  });
  return urls;
}

function matchGtfsRouteToNtSchedule(route, details) {
  // Never match ferry to bus timetable PDF
  if (route.badge === 'Færge') return null;

  const sn = route.shortName.trim().toUpperCase();
  const area = route.area || '';
  const prefixes = CITY_PREFIX_MAP[area] || [];
  const candidates = [];

  for (const entry of details) {
    const rn = String(entry.item.routeNumber || '').trim().toUpperCase();
    const city = String(entry.item.cityName || '').trim();
    const sid = String(entry.item.sid || '').trim().toUpperCase();
    const pdfs = getSchedulePdfUrls(entry);
    let score = 0;

    // Special: Læsø bus 840 -> NT routeNumber "LÆSØ"
    if (sn === '840' && (rn === 'LÆSØ' || pdfs.some((p) => /\/840\.pdf/i.test(p.url)))) {
      score += 120;
    }

    // Flexbus routes like 68F, 77F, 275F whose PDF is attached to base route
    if (/^\d+F$/.test(sn)) {
      const matchPdf = pdfs.find((p) => new RegExp(`/${sn}\\.pdf`, 'i').test(p.url));
      if (matchPdf) {
        return { entry, score: 150, pdfs: [matchPdf] };
      }
    }

    // Exact prefixed match (e.g. FR12 for Frederikshavn 12)
    for (const p of prefixes) {
      if (rn === p + sn) score += 110;
    }

    if (rn === sn) {
      score += 80;
      const numMatch = sn.match(/^(\d+)/);
      const num = numMatch ? Number(numMatch[1]) : null;
      if (num !== null && num <= 29 && !/N$/i.test(sn)) {
        if (area === 'Aalborg' && (city === 'Aalborg' || sid.startsWith('AA'))) score += 35;
        else if (city && norm(city).includes(norm(area))) score += 35;
        else if (city && !norm(city).includes(norm(area))) score -= 70;
      } else if (area === 'Aalborg' && (city === 'Aalborg' || sid.startsWith('AA'))) {
        score += 35;
      }
    }

    // Train match: RE75 -> routeNumber 75 + Tog
    if (/^RE(\d+)$/.test(sn) && rn === sn.slice(2) && entry.item.bustypeName === 'Tog') {
      score += 110;
    }

    if (sn === '951' && rn === '951X') score += 110;

    if (score > 0) {
      const ntText = norm(`${entry.item.routeName} ${entry.item.routeDescription} ${entry.item.cityName}`);
      const summaryWords = norm(route.summary)
        .split(' ')
        .filter((w) => w.length >= 4);
      let overlap = 0;
      for (const w of summaryWords) {
        if (ntText.includes(w)) overlap++;
      }
      score += overlap * 3;
      if (pdfs.length > 0) score += 5;
      candidates.push({ entry, score, pdfs });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  const best = candidates[0];
  if (!best || best.score < 30) return null;

  // Exclude flexbus PDFs from non-flex regular routes (e.g. 77F attached to 77)
  const filteredPdfs = /^\d+F$/.test(sn)
    ? best.pdfs
    : best.pdfs.filter((p) => !/\/\d+F\.pdf$/i.test(p.url));

  return { ...best, pdfs: filteredPdfs };
}

/* ---------- PDF Parsing ---------- */

async function readPdfPages(filePath) {
  const data = new Uint8Array(fs.readFileSync(filePath));
  const doc = await getDocument({ data, useSystemFonts: true, verbosity: 0 }).promise;
  const pages = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    const items = tc.items
      .filter((it) => it.str && it.str.trim() !== '')
      .map((it) => {
        const x = Math.round(it.transform[4] * 10) / 10;
        const y = Math.round(it.transform[5] * 10) / 10;
        const w = Math.round((it.width || 0) * 10) / 10;
        return {
          str: it.str.trim(),
          x,
          y,
          w,
          cx: Math.round((x + w / 2) * 10) / 10,
          font: it.fontName || '',
        };
      });
    pages.push({ pageNum: p, width: Math.round(vp.width), height: Math.round(vp.height), items });
  }
  if (typeof doc.destroy === 'function') await doc.destroy();
  else if (typeof doc.cleanup === 'function') await doc.cleanup();
  return pages;
}

function groupIntoLines(items, yTol = 2.6) {
  const sorted = [...items].sort((a, b) => b.y - a.y || a.x - b.x);
  const lines = [];
  for (const it of sorted) {
    let line = lines.find((l) => Math.abs(l.y - it.y) <= yTol);
    if (!line) {
      line = { y: it.y, items: [] };
      lines.push(line);
    }
    line.items.push(it);
  }
  for (const l of lines) {
    l.items.sort((a, b) => a.x - b.x);
    l.text = l.items.map((i) => i.str).join(' ');
  }
  return lines;
}

function parsePdfTimeToMinutes(str) {
  const m = str.match(/^(\d{1,2})\.(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 29 || min > 59) return null;
  return h * 60 + min;
}

function classifyDayHeader(text) {
  const t = text.toLowerCase();
  if (/nat efter|fredag og lørdag|søndag til torsdag/.test(t)) return 'night';
  if (/alle dage/.test(t)) return 'all';
  if (/weekend|lørdag.*søndag|lør.*søn/.test(t)) return 'weekend';
  if (/søn-?\s*og\s*hellig|søndag/.test(t)) return 'sunday';
  if (/lørdag/.test(t)) return 'saturday';
  if (/hverdag|mandag|skoledag|man-fre/.test(t)) return 'weekday';
  return 'unknown';
}

function isDayHeaderText(text) {
  if (/^\*|\bruten\s+kører\b|serviceres|kører ikke|kører kun|bemærk|se sommerkøreplan|ferieperioder|bestil|forbindelse|afgår|område|rute\s+\d|skift mellem|flexbus|busskifte|eksprestur|direkte tur/i.test(text)) {
    return false;
  }
  return /\b(?:hverdage|lørdage?|søn-?\s*og\s*helligdage|søndage?|weekender|alle dage|mandag-fredag|nat efter|søndag til torsdag|fredag og lørdag|1\/1\s*20\d\d)/i.test(
    text
  );
}

function extractOperatorsFromFooterLines(footerLines) {
  const legendMap = new Map(); // code -> fullName
  const plainOperators = []; // ordered unique full names

  for (const l of footerLines) {
    const txt = l.text;

    // 1. Check explicit "CODE : Operator Name" legends (e.g., "TTT : Terndrup Taxa & Turistbusser")
    const re = /\b([A-ZÆØÅ]{2,5})\s*:\s*([A-ZÆØÅ][A-Za-zÆØÅæøå&.\-\s]{2,50})/g;
    let m;
    while ((m = re.exec(txt)) !== null) {
      const code = m[1].trim();
      let name = m[2].trim();
      if (/^(?:NB|OBS|TLF|FAX|KL|SE|MOD|VIA|RE|FRA|TIL|OBS)$/i.test(code)) continue;
      // Clean trailing footnote text if anything bled in
      name = name.replace(/\s{2,}.*$/, '').trim();
      // Match against known operators for clean canonical name
      const known = KNOWN_OPERATORS.find((ko) => ko.aliases.some((al) => name.startsWith(al)));
      if (known) name = known.name;
      legendMap.set(code, name);
    }

    // 2. Check known operator names appearing directly (usually right-aligned in footer)
    for (const ko of KNOWN_OPERATORS) {
      for (const alias of ko.aliases) {
        // Avoid matching "Keolis" when "Keolis Tylstrup" is already matched on the same line
        if (ko.name === 'Keolis' && txt.includes('Keolis Tylstrup')) continue;
        // Avoid matching inside a footnote explanation in parentheses like "(Døstrup Turistfart)"
        const idx = txt.indexOf(alias);
        if (idx === -1) continue;
        if (idx > 0 && txt[idx - 1] === '(') continue;
        if (!plainOperators.includes(ko.name)) {
          plainOperators.push(ko.name);
        }
      }
    }
  }

  return { legendMap, plainOperators };
}

/**
 * Parse a single PDF into:
 * - allOperators: Map<code, name> (or canonical list)
 * - columns: array of extracted trip columns:
 *   { pageNum, dirHint, dayType, opCode, opName, times: [{ stop, mins }], firstMin, lastMin }
 * - hasPerTripRow: boolean
 * - hasAmbiguousMultiBlock: boolean
 */
async function parseTimetablePdf(filePath) {
  const pages = await readPdfPages(filePath);
  const allOpsByName = new Map(); // name -> code
  const globalLegend = new Map(); // code -> name
  const columns = [];
  let hasPerTripRow = false;
  let hasAmbiguousMultiBlock = false;

  // Carry over page-level direction header (e.g. Aalborg "mod Sønderholm")
  let currentDirHint = '';

  for (const pg of pages) {
    const lines = groupIntoLines(pg.items);

    // Split page lines into timetable blocks.
    // A new block starts at a day-header line (e.g. "Hverdage", "Lørdage", "Zone Hverdage - Skoledage")
    // or a "Busselskab" line if no day-header preceded it.
    const blockIndices = [];
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      const timeCount = l.items.filter((it) => parsePdfTimeToMinutes(it.str) !== null).length;
      if (timeCount >= 2) continue;

      if (/^busselskab\b/i.test(l.text)) {
        // Only start a new block if the previous block start wasn't just 1-2 lines above (day header)
        const prevStart = blockIndices[blockIndices.length - 1];
        if (prevStart === undefined || i - prevStart > 2) {
          blockIndices.push(i);
        }
        continue;
      }

      if (isDayHeaderText(l.text)) {
        // Exclude date-validity headers like "Gyldig 10/8 2026"
        if (/^gyldig\b|^gældende\b/i.test(l.text)) continue;
        // If previous line was ALSO a day header (e.g. "Alle dage undt. højsommer" followed by "Alle dage 2026..."), replace
        const prevStart = blockIndices[blockIndices.length - 1];
        if (prevStart !== undefined && i - prevStart === 1) {
          blockIndices[blockIndices.length - 1] = i;
        } else {
          blockIndices.push(i);
        }
      }
    }

    // Also update currentDirHint from lines above first block on page
    const scanHeaderEnd = blockIndices.length > 0 ? blockIndices[0] : Math.min(5, lines.length);
    for (let i = 0; i < scanHeaderEnd; i++) {
      const txt = lines[i].text;
      if (/^mod\s+/i.test(txt) || (txt.includes(' - ') && !/gyldig|gældende/i.test(txt))) {
        currentDirHint = txt.replace(/\bGyldig.*$/i, '').replace(/^\d+[A-Z]?\s+/, '').trim();
      }
    }

    // Process each block on this page (keep per-page block records so stacked blocks without own footer can inherit page footer)
    const pageBlocks = [];
    for (let b = 0; b < blockIndices.length; b++) {
      const startIdx = blockIndices[b];
      const nextStart = b + 1 < blockIndices.length ? blockIndices[b + 1] : lines.length;

      // Check 1-4 lines BEFORE startIdx (after previous block's stop rows) for a block-specific direction title
      const prevLimit = b === 0 ? 0 : blockIndices[b - 1] + 1;
      let blockDirHint = currentDirHint;
      for (let k = Math.max(prevLimit, startIdx - 4); k < startIdx; k++) {
        const txt = lines[k].text;
        if (/^mod\s+/i.test(txt)) {
          blockDirHint = txt.trim();
          currentDirHint = blockDirHint;
        } else if (
          txt.includes(' - ') &&
          !/gyldig|gældende|kører|ferie|bemærk|forbindelse|bestil|flexbus/i.test(txt) &&
          (txt.match(/\b\d{1,2}\.\d{2}\b/g) || []).length === 0
        ) {
          blockDirHint = txt.replace(/\bGyldig.*$/i, '').replace(/^\d+[A-Z]?\s+/, '').trim();
          currentDirHint = blockDirHint;
        }
      }

      // Inspect lines from startIdx to nextStart:
      // Separate into: dayHeaderLine, busselskabLine, stopRows, footerLines
      const dayHeaderLine = lines[startIdx];
      let busselskabLine = null;
      const stopRows = [];
      let lastStopRowIdx = startIdx;

      for (let i = startIdx; i < nextStart; i++) {
        const l = lines[i];
        if (i === startIdx && /^busselskab\b/i.test(l.text)) {
          busselskabLine = l;
          continue;
        }
        if (i <= startIdx + 2 && /^busselskab\b/i.test(l.text)) {
          busselskabLine = l;
          continue;
        }

        // Detect timetable stop rows: has at least one time item OR multiple '....' / '|' placeholders
        const timeItems = l.items.filter((it) => parsePdfTimeToMinutes(it.str) !== null);
        const placeholderCount = l.items.filter((it) => /^\.{3,}$|^\|$/.test(it.str)).length;
        // Skip "Tog mod..." connection rows? Actually keep all stop rows, or check x
        if (timeItems.length >= 1 && (timeItems.length + placeholderCount >= 2 || l.items.some((it) => /^(?:af|an)$/i.test(it.str)))) {
          stopRows.push({ line: l, timeItems });
          lastStopRowIdx = i;
        }
      }

      // Footer lines are lines between lastStopRowIdx + 1 and nextStart (excluding next block's title header!)
      const footerLines = [];
      for (let i = lastStopRowIdx + 1; i < nextStart; i++) {
        const l = lines[i];
        // Stop before next block's title if nextStart is another block
        if (b + 1 < blockIndices.length && i >= nextStart - 3) {
          if (/^gyldig\b|^gældende\b|^mod\s+/i.test(l.text)) break;
          if (/^\d{1,4}[A-Z]?$/.test(l.items[0]?.str || '') && l.items.length <= 4 && !/:/.test(l.text)) break;
        }
        footerLines.push(l);
      }

      const { legendMap, plainOperators } = extractOperatorsFromFooterLines(footerLines);
      for (const [c, n] of legendMap.entries()) {
        globalLegend.set(c, n);
        allOpsByName.set(n, c);
      }
      for (const n of plainOperators) {
        if (!allOpsByName.has(n)) {
          allOpsByName.set(n, DEFAULT_CODE_BY_NAME.get(n) || n.slice(0, 3).toUpperCase());
        }
      }

      // Check if this block has day-header split across X ranges (e.g., "Hverdage" on left, "Weekender" on right)
      const daySegments = [];
      for (const it of dayHeaderLine.items) {
        if (isDayHeaderText(it.str)) {
          daySegments.push({ x: it.x, cx: it.cx, type: classifyDayHeader(it.str), text: it.str });
        }
      }
      const fallbackDayType = daySegments.length === 1 ? daySegments[0].type : classifyDayHeader(dayHeaderLine.text);

      // Build column X-clusters from all time items in stopRows
      if (stopRows.length === 0) continue;

      // Handle side-by-side tables (rare, e.g. 270.pdf where a second stop-name column starts around x > 280):
      // Actually clustering time items by X naturally separates ALL columns across the page!
      // Just make sure each stop row's time item gets the nearest stop name to its LEFT.
      const colClusters = []; // { cx, sumCx, count, entries: [{ y, stop, mins, x }] }
      const COL_TOL = 11;

      const italicFont = busselskabLine?.items?.find((it) => /^busselskab$/i.test(it.str))?.font || null;

      for (const { line, timeItems } of stopRows) {
        // Find left-side stop label (text items before first time/placeholder item)
        const firstDataX = Math.min(
          ...line.items
            .filter((it) => parsePdfTimeToMinutes(it.str) !== null || /^\.{3,}$|^\|$/.test(it.str))
            .map((it) => it.x)
        );
        const labelItems = line.items.filter((it) => it.x < firstDataX - 4 && !/^(?:af|an|\d{1,3})$/i.test(it.str));
        const stopLabel = labelItems
          .map((it) => it.str)
          .join(' ')
          .trim();

        // Skip connecting train/bus transfer rows (grey italic rows like "52 mod Aars", "52 fra Aars", "67, Gedsted", "Tog mod Struer")
        if (/^(?:(?:tog|bus|færge|rute|linje|\d{1,4}[A-Z]?)\s+(?:mod|fra)\b|\d{1,4}[A-Z]?,\s+|tog\b)/i.test(stopLabel)) {
          continue;
        }
        if (italicFont && labelItems.length > 0 && labelItems.every((it) => it.font === italicFont)) {
          continue;
        }

        for (const ti of timeItems) {
          const mins = parsePdfTimeToMinutes(ti.str);
          if (mins === null) continue;
          let bestCol = null;
          let bestDist = Infinity;
          for (const col of colClusters) {
            const d = Math.abs(col.cx - ti.cx);
            if (d <= COL_TOL && d < bestDist) {
              bestDist = d;
              bestCol = col;
            }
          }
          if (!bestCol) {
            bestCol = { cx: ti.cx, sumCx: 0, count: 0, entries: [] };
            colClusters.push(bestCol);
          }
          bestCol.sumCx += ti.cx;
          bestCol.count += 1;
          bestCol.cx = bestCol.sumCx / bestCol.count;
          bestCol.entries.push({ y: line.y, stop: stopLabel, mins, x: ti.x });
        }
      }

      colClusters.sort((a, b) => a.cx - b.cx);

      // Extract Busselskab codes if present in this block
      const codeItems = [];
      if (busselskabLine) {
        hasPerTripRow = true;
        for (const it of busselskabLine.items) {
          if (/^busselskab$/i.test(it.str)) continue;
          if (/^[A-ZÆØÅ0-9]{1,5}$/.test(it.str)) {
            codeItems.push(it);
          }
        }
      }

      // Compute median inter-column distance for safe Busselskab matching
      let minGap = 25;
      for (let c = 1; c < colClusters.length; c++) {
        const gap = colClusters[c].cx - colClusters[c - 1].cx;
        if (gap > 12 && gap < minGap) minGap = gap;
      }
      const maxCodeDist = Math.max(18, minGap * 0.65);

      // Determine block-level single operator (when no Busselskab row)
      let blockSingleOp = null;
      if (!busselskabLine) {
        if (plainOperators.length === 1) {
          const name = plainOperators[0];
          blockSingleOp = { code: allOpsByName.get(name) || DEFAULT_CODE_BY_NAME.get(name) || name.slice(0, 3).toUpperCase(), name };
        } else if (plainOperators.length > 1) {
          hasAmbiguousMultiBlock = true;
        }
      }

      const blockCols = [];
      for (const col of colClusters) {
        if (col.entries.length === 0) continue;
        // Entries are in top-to-bottom order (descending y)
        col.entries.sort((a, b) => b.y - a.y);

        // Normalize midnight crossing within a trip (e.g., 23:45 -> 00:05 becomes 1425 -> 1445)
        const normalizedTimes = [];
        let dayOffset = 0;
        let prevM = -1;
        for (const e of col.entries) {
          let m = e.mins + dayOffset;
          if (prevM !== -1 && m < prevM - 60) {
            dayOffset += 1440;
            m = e.mins + dayOffset;
          }
          prevM = m;
          normalizedTimes.push({ stop: e.stop, mins: m });
        }

        // Determine dayType for this column
        let colDayType = fallbackDayType;
        if (daySegments.length >= 2) {
          // Pick closest segment header
          let chosen = daySegments[0];
          for (const seg of daySegments) {
            if (Math.abs(seg.cx - col.cx) < Math.abs(chosen.cx - col.cx)) {
              chosen = seg;
            }
          }
          colDayType = chosen.type;
        }

        // Determine operator for this column
        let opCode = null;
        let opName = null;
        if (busselskabLine) {
          let bestCode = null;
          let bestDist = Infinity;
          for (const ci of codeItems) {
            const d = Math.abs(ci.cx - col.cx);
            if (d <= maxCodeDist && d < bestDist) {
              bestDist = d;
              bestCode = ci;
            }
          }
          if (bestCode) {
            opCode = bestCode.str;
            opName = legendMap.get(opCode) || globalLegend.get(opCode) || null;
            if (!opName) {
              const ko = KNOWN_OPERATORS.find((k) => k.code === opCode);
              if (ko) opName = ko.name;
            }
            if (opName) {
              allOpsByName.set(opName, opCode);
            }
          }
        } else if (blockSingleOp) {
          opCode = blockSingleOp.code;
          opName = blockSingleOp.name;
        }

        const colObj = {
          pageNum: pg.pageNum,
          dirHint: blockDirHint,
          dayType: colDayType,
          opCode,
          opName,
          times: normalizedTimes,
          firstMin: normalizedTimes[0].mins,
          lastMin: normalizedTimes[normalizedTimes.length - 1].mins,
        };
        blockCols.push(colObj);
        columns.push(colObj);
      }

      pageBlocks.push({
        dayType: fallbackDayType,
        hasBusselskab: Boolean(busselskabLine),
        plainOperators,
        blockSingleOp,
        cols: blockCols,
      });
    }

    // Inherit footer operator for stacked continuation blocks on the same page (e.g. Aalborg template where 3-4 Hverdage/Lørdage blocks share one footer at the bottom of the page)
    for (let i = 0; i < pageBlocks.length; i++) {
      const pb = pageBlocks[i];
      if (pb.hasBusselskab || pb.plainOperators.length > 0) continue;
      for (let j = i + 1; j < pageBlocks.length; j++) {
        const next = pageBlocks[j];
        if (next.plainOperators.length > 0) {
          if (next.dayType === pb.dayType || next.dayType === 'unknown' || pb.dayType === 'unknown') {
            if (next.blockSingleOp) {
              for (const col of pb.cols) {
                col.opCode = next.blockSingleOp.code;
                col.opName = next.blockSingleOp.name;
              }
            }
          }
          break;
        }
      }
    }

    // Fallback: if no operators were found in blocks on this page, scan all non-time lines on the page
    if (allOpsByName.size === 0) {
      const nonTimeLines = lines.filter(
        (l) => l.items.filter((it) => parsePdfTimeToMinutes(it.str) !== null).length < 2
      );
      const { legendMap, plainOperators } = extractOperatorsFromFooterLines(nonTimeLines);
      for (const [c, n] of legendMap.entries()) {
        globalLegend.set(c, n);
        allOpsByName.set(n, c);
      }
      for (const n of plainOperators) {
        if (!allOpsByName.has(n)) {
          allOpsByName.set(n, DEFAULT_CODE_BY_NAME.get(n) || n.slice(0, 3).toUpperCase());
        }
      }
    }
  }

  // Fallback: if some blocks didn't have a footer (e.g. Aalborg multi-page continuation where footer is only on last block of page)
  // and the entire PDF only has 1 operator across all pages, assign it to columns missing an operator
  const uniqueOps = [...allOpsByName.entries()].map(([name, code]) => ({ code, name }));
  if (uniqueOps.length === 1) {
    for (const col of columns) {
      if (!col.opCode) {
        col.opCode = uniqueOps[0].code;
        col.opName = uniqueOps[0].name;
      }
    }
  }

  // Also back-fill columns on pages where the footer was placed once at the bottom of the page (e.g. Aalborg Page 1 has 2-4 Hverdage blocks and 1 footer at bottom!)
  if (uniqueOps.length > 1 && !hasPerTripRow) {
    // Check if any block had a single operator vs multi
    // Keep columns with null opCode as null (ambiguous multi-operator block)
  }

  // Back-fill opName from globalLegend if legend was on another page of same PDF
  for (const col of columns) {
    if (col.opCode && !col.opName) {
      col.opName = globalLegend.get(col.opCode) || KNOWN_OPERATORS.find((k) => k.code === col.opCode)?.name || col.opCode;
      allOpsByName.set(col.opName, col.opCode);
    }
  }

  const finalOps = [...allOpsByName.entries()].map(([name, code]) => ({ code, name }));
  return {
    operators: finalOps,
    columns,
    hasPerTripRow,
    hasAmbiguousMultiBlock,
  };
}

/* ---------- GTFS Trip Matching ---------- */

function hhmmToMins(hhmm) {
  if (!hhmm) return null;
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function serviceMatchesDayType(svc, dayType) {
  if (!svc || !dayType || dayType === 'unknown' || dayType === 'all') return 0;
  const d = svc.days || [0, 0, 0, 0, 0, 0, 0];
  const hasWd = d[0] || d[1] || d[2] || d[3] || d[4];
  const hasSat = d[5];
  const hasSun = d[6];
  // Pure exception-only service (e.g. "Kun sidste skoledag" add: ["20261218"])
  if (!hasWd && !hasSat && !hasSun && svc.add && svc.add.length > 0) {
    const sample = svc.add[0];
    const dt = new Date(Number(sample.slice(0, 4)), Number(sample.slice(4, 6)) - 1, Number(sample.slice(6, 8)), 12);
    const wd = dt.getDay(); // 0=Sun, 6=Sat
    if (dayType === 'weekday') return wd >= 1 && wd <= 5 ? 1 : -1;
    if (dayType === 'saturday') return wd === 6 ? 1 : -1;
    if (dayType === 'sunday') return wd === 0 ? 1 : -1;
    if (dayType === 'weekend') return wd === 0 || wd === 6 ? 1 : -1;
    return 0;
  }

  if (dayType === 'weekday') {
    if (hasWd && !hasSat && !hasSun) return 2;
    if (hasWd) return 1;
    return -2;
  }
  if (dayType === 'saturday') {
    if (hasSat && !hasWd && !hasSun) return 2;
    if (hasSat) return 1;
    return -2;
  }
  if (dayType === 'sunday') {
    if (hasSun && !hasWd && !hasSat) return 2;
    if (hasSun) return 1;
    return -2;
  }
  if (dayType === 'weekend') {
    if ((hasSat || hasSun) && !hasWd) return 2;
    if (hasSat || hasSun) return 1;
    return -2;
  }
  if (dayType === 'night') {
    if (d[4] || d[5]) return 1;
    return 0;
  }
  return 0;
}

function scoreTripAgainstColumn(tripMins, tripStopWords, dirTextNorm, svc, col) {
  if (!col.opCode || col.times.length === 0 || tripMins.length === 0) return -1;

  // Reject hard day-type conflict (e.g. Saturday-only PDF block vs Weekday-only GTFS service)
  const dayCompat = serviceMatchesDayType(svc, col.dayType);
  if (dayCompat <= -2) return -1;

  // Try both same-day (offset=0) and post-midnight GTFS (+1440 for night departures 00:xx -> 24:xx)
  let bestMatchScore = -1;
  for (const offset of [0, 1440]) {
    const colFirst = col.firstMin + offset;
    const colLast = col.lastMin + offset;
    const tripFirst = tripMins[0];
    const tripLast = tripMins[tripMins.length - 1];

    // Quick reject: if PDF column's time range doesn't even overlap GTFS trip's range (±15 min)
    if (colFirst > tripLast + 15 || colLast < tripFirst - 15) continue;

    // Count how many PDF timepoints appear in monotonic order inside GTFS tripMins
    let exactHits = 0;
    let closeHits = 0;
    let cursor = 0;
    let matchedStopWordsHits = 0;
    for (const ct of col.times) {
      const target = ct.mins + offset;
      let foundIdx = -1;
      let isExact = false;
      for (let j = cursor; j < tripMins.length; j++) {
        const diff = Math.abs(tripMins[j] - target);
        if (diff === 0) {
          foundIdx = j;
          isExact = true;
          break;
        }
        if (diff <= 1 && foundIdx === -1) {
          foundIdx = j;
        }
      }
      if (foundIdx !== -1) {
        if (isExact) exactHits++;
        else closeHits++;
        const words = norm(ct.stop)
          .split(' ')
          .filter((w) => w.length >= 4);
        if (words.some((w) => tripStopWords.has(w))) matchedStopWordsHits++;
        cursor = foundIdx + 1;
      }
    }

    const totalHits = exactHits + closeHits;
    const colHitRatio = totalHits / col.times.length;
    // Also measure how many PDF timepoints within the GTFS trip's time window [tripFirst-1, tripLast+1] matched!
    // This handles loop halves (e.g. 321 Hurup-Agger-Hurup) and split transfer / Christmas Eve short-turn legs (e.g. 68, 77, 104, 971X).
    const colTimesInTripWindow = col.times.filter(
      (ct) => ct.mins + offset >= tripFirst - 1 && ct.mins + offset <= tripLast + 1
    );
    const uniqueWindowMins = new Set(colTimesInTripWindow.map((ct) => ct.mins)).size;
    const windowHitRatio = uniqueWindowMins > 0 ? Math.min(1, totalHits / uniqueWindowMins) : 0;
    const isSubLegMatch =
      exactHits >= 2 &&
      uniqueWindowMins >= 2 &&
      windowHitRatio >= 0.7 &&
      matchedStopWordsHits >= 1;

    if (totalHits === 0) continue;
    if (col.times.length >= 3 && colHitRatio < 0.5 && !isSubLegMatch) continue;
    if (col.times.length === 2 && totalHits < 2) continue;

    let score = exactHits * 10 + closeHits * 5 + Math.max(colHitRatio, windowHitRatio * 0.85) * 30;

    // Strong bonus for exact start and end time match
    if (Math.abs(colFirst - tripFirst) === 0) score += 25;
    else if (Math.abs(colFirst - tripFirst) <= 1) score += 12;
    else if (col.times.some((ct) => Math.abs(ct.mins + offset - tripFirst) === 0)) score += 10;

    if (Math.abs(colLast - tripLast) === 0) score += 25;
    else if (Math.abs(colLast - tripLast) <= 1) score += 12;
    else if (col.times.some((ct) => Math.abs(ct.mins + offset - tripLast) === 0)) score += 10;

    // Day-type bonus / penalty
    score += dayCompat * 12;

    // Stop-name overlap bonus
    if (totalHits > 0) {
      score += (matchedStopWordsHits / totalHits) * 20;
    }

    // Direction header check (compare PDF "A - B" end with GTFS direction "from → to")
    if (col.dirHint && dirTextNorm) {
      const hintParts = col.dirHint.split(/\s+-\s+/);
      if (hintParts.length >= 2) {
        const hintEnd = norm(hintParts[hintParts.length - 1]);
        const hintStart = norm(hintParts[0]);
        if (hintEnd && dirTextNorm.to.includes(hintEnd.split(' ')[0])) score += 12;
        if (hintStart && dirTextNorm.from.includes(hintStart.split(' ')[0])) score += 8;
      }
    }

    if (score > bestMatchScore) bestMatchScore = score;
  }

  return bestMatchScore;
}

/* ---------- Main Pipeline ---------- */

async function main() {
  const startMs = Date.now();
  const details = await loadNtScheduleDetails();
  const indexPath = path.join(OUT_DIR, 'index.json');
  const indexData = JSON.parse(fs.readFileSync(indexPath, 'utf8'));

  // Load committed pre-parsed PDF operator cache (used when media.ntbus.dk blocks cloud runners like GitHub Actions)
  const committedPdfCache = fs.existsSync(PDF_PARSED_CACHE_PATH)
    ? JSON.parse(fs.readFileSync(PDF_PARSED_CACHE_PATH, 'utf8'))
    : {};
  let committedCacheUpdated = false;
  let usedFallbackCacheCount = 0;

  function pdfCacheKey(url) {
    try {
      return path.basename(new URL(url).pathname).toLowerCase();
    } catch {
      return String(url || '').toLowerCase();
    }
  }

  function compactParsedPdf(parsed) {
    if (!parsed) return null;
    if (parsed.operators.length <= 1) {
      return {
        operators: parsed.operators,
        hasPerTripRow: false,
        hasAmbiguousMultiBlock: false,
        columns: [],
      };
    }
    return {
      operators: parsed.operators,
      hasPerTripRow: Boolean(parsed.hasPerTripRow),
      hasAmbiguousMultiBlock: Boolean(parsed.hasAmbiguousMultiBlock),
      columns: parsed.columns
        .filter((c) => c.opCode && c.times && c.times.length > 0)
        .map((c) => ({
          dirHint: c.dirHint || '',
          dayType: c.dayType || 'all',
          opCode: c.opCode,
          firstMin: c.firstMin,
          lastMin: c.lastMin,
          times: c.times,
        })),
    };
  }

  // Cache parsed PDFs by file path (in case multiple routes reference the same PDF)
  const parsedPdfCache = new Map();
  async function getParsedPdf(url) {
    const key = pdfCacheKey(url);
    if (parsedPdfCache.has(key)) return parsedPdfCache.get(key);

    const fp = urlToPdfPath(url);
    if (fs.existsSync(fp) && fs.statSync(fp).size > 0) {
      const parsed = await parseTimetablePdf(fp);
      parsedPdfCache.set(key, parsed);
      const compact = compactParsedPdf(parsed);
      if (compact && compact.operators.length > 0) {
        committedPdfCache[key] = compact;
        committedCacheUpdated = true;
      }
      return parsed;
    }

    if (committedPdfCache[key]) {
      usedFallbackCacheCount++;
      parsedPdfCache.set(key, committedPdfCache[key]);
      return committedPdfCache[key];
    }

    return null;
  }

  const report = {
    generatedAt: new Date().toISOString(),
    totalRoutes: indexData.routes.length,
    withOperators: 0,
    singleOperator: 0,
    perTripOperator: 0,
    multiUnassigned: 0,
    withoutOperators: 0,
    perTripStats: { totalTrips: 0, matchedTrips: 0, unmatchedTrips: 0 },
    routes: [],
  };

  for (const idxRoute of indexData.routes) {
    const routePath = path.join(ROUTES_DIR, `${idxRoute.id}.json`);
    if (!fs.existsSync(routePath)) continue;
    const routeData = JSON.parse(fs.readFileSync(routePath, 'utf8'));

    if ((routeData.isSupplemental && idxRoute.id !== 'nt_470') || routeData.badge === 'Midttrafik') {
      report.withoutOperators++;
      continue;
    }

    const match = matchGtfsRouteToNtSchedule(idxRoute, details);
    const pdfUrl = match?.pdfs?.[0]?.url || null;

    // Parse primary PDF (and any secondary regular PDFs if present, e.g. split direction PDFs)
    let mergedOperators = new Map(); // code -> name
    let allColumns = [];
    let hasPerTripRow = false;
    let hasAmbiguousMultiBlock = false;

    if (match && match.pdfs.length > 0) {
      // Only parse non-sommer/non-ferie PDFs unless all PDFs are special
      const primaryPdfs = match.pdfs.filter((p) => !/sommer|ferie/i.test(p.url));
      const toParse = primaryPdfs.length > 0 ? primaryPdfs : [match.pdfs[0]];
      for (const p of toParse) {
        const parsed = await getParsedPdf(p.url);
        if (!parsed) continue;
        if (parsed.hasPerTripRow) hasPerTripRow = true;
        if (parsed.hasAmbiguousMultiBlock) hasAmbiguousMultiBlock = true;
        for (const op of parsed.operators) {
          // Deduplicate by name (keep canonical code)
          const existingCode = [...mergedOperators.entries()].find(([, n]) => n === op.name)?.[0];
          if (!existingCode) mergedOperators.set(op.code, op.name);
        }
        allColumns.push(...parsed.columns);
      }
    }

    // Apply fallback only when PDF parsing yielded no operators (e.g. telebusser uden PDF)
    if (mergedOperators.size === 0) {
      const areaKey = `${idxRoute.shortName}@${idxRoute.area}`;
      const fallbackCodes = FALLBACK_OPERATORS[areaKey] || (idxRoute.shortName !== '40' ? FALLBACK_OPERATORS[idxRoute.shortName] : null);
      if (fallbackCodes) {
        for (const fallbackCode of fallbackCodes) {
          const ko = KNOWN_OPERATORS.find((k) => k.code === fallbackCode);
          if (ko) mergedOperators.set(ko.code, ko.name);
        }
      }
    }

    const operators = [...mergedOperators.entries()]
      .map(([code, name]) => ({ code, name }))
      .sort((a, b) => a.code.localeCompare(b.code, 'da'));

    // Clean any previous operator / NT info fields before re-applying
    delete routeData.operators;
    delete routeData.operatorMode;
    delete routeData.pdfUrl;
    delete routeData.ntUrl;
    delete routeData.mapUrl;
    delete routeData.ntInfo;
    for (const dir of routeData.directions) {
      for (const tr of dir.trips) delete tr.o;
    }

    const ntItem = match?.entry?.item || null;
    const routeSearch = encodeURIComponent(ntItem?.routeNumber || idxRoute.shortName || '');
    const directNtUrl =
      ntItem && routeSearch
        ? `https://www.ntrejse.dk/din-rejse/find-din-koereplan#ext=${MODULE_ID}:/?view=koereplaner&search=${routeSearch}&exactMatch=1`
        : null;

    if (directNtUrl) {
      routeData.ntUrl = directNtUrl;
    }

    const firstMapToken = match?.entry?.detail?.routeMaps?.[0]?.token;
    if (firstMapToken) {
      try {
        const mapObj = JSON.parse(Buffer.from(firstMapToken, 'base64').toString('utf8'));
        if (mapObj && mapObj.id) {
          const host = String(mapObj.host || 'https://nt.vidi.gc2.io').replace(/:+$/, '');
          const db = mapObj.database || 'nt';
          const cfgPart = mapObj.config ? `&config=${encodeURIComponent(mapObj.config)}` : '';
          routeData.mapUrl = `${host}/app/${db}/?state=${encodeURIComponent(mapObj.id)}${cfgPart}&tmpl=embed.tmpl&sig=none&bur=none&bra=none`;
        }
      } catch {
        // ignore invalid map token
      }
    }

    if (pdfUrl) {
      routeData.pdfUrl = pdfUrl;
    } else if (ntItem) {
      const it = ntItem;
      const det = match.entry.detail || {};
      const topText = String(it.topText || '').replace(/\r\n/g, '\n').trim();
      const bottomText = String(it.bottomText || '').replace(/\r\n/g, '\n').trim();
      const description = String(it.routeDescription || '').replace(/\r\n/g, '\n').trim();
      const title = String(it.routeName || '').trim();
      if (topText || bottomText || description) {
        const phoneMatch = `${topText} ${bottomText}`.match(/(?:tlf\.?|telefon)\s*[:.]?\s*(\d{2}\s*\d{2}\s*\d{2}\s*\d{2})/i);
        const phone = phoneMatch ? phoneMatch[1].replace(/\s+/g, ' ').trim() : '';
        const outboundLinks = Array.isArray(det.outboundLinks)
          ? det.outboundLinks
              .filter((l) => l && l.url)
              .map((l) => ({ label: String(l.linkText || l.url).trim(), url: String(l.url).trim() }))
          : [];
        routeData.ntInfo = {
          sid: String(it.sid || '').trim(),
          title,
          topText,
          description,
          bottomText,
          phone,
          outboundLinks,
          ntUrl: directNtUrl || 'https://www.ntrejse.dk/din-rejse/find-din-koereplan',
        };
      }
    }

    let operatorMode = null;
    let routeMatchedTrips = 0;
    let routeTotalTrips = 0;

    if (operators.length === 1) {
      operatorMode = 'single';
      routeData.operators = operators;
      routeData.operatorMode = 'single';
      report.withOperators++;
      report.singleOperator++;
    } else if (operators.length > 1) {
      // Match every GTFS trip against PDF columns!
      const columnsWithOp = allColumns.filter((c) => c.opCode);
      const assignedCodes = new Set();

      for (const dir of routeData.directions) {
        const dirTextNorm = { from: norm(dir.from), to: norm(dir.to) };
        for (const tr of dir.trips) {
          routeTotalTrips++;
          const tripMins = [];
          const tripStopWords = new Set();
          for (let i = 0; i < tr.t.length; i++) {
            if (tr.t[i]) {
              const m = hhmmToMins(tr.t[i]);
              if (m !== null) tripMins.push(m);
              for (const w of norm(dir.stops[i]).split(' ')) {
                if (w.length >= 4) tripStopWords.add(w);
              }
            }
          }
          tripMins.sort((a, b) => a - b);
          const svc = routeData.services[tr.s];

          let bestCol = null;
          let bestScore = -1;
          for (const col of columnsWithOp) {
            const sc = scoreTripAgainstColumn(tripMins, tripStopWords, dirTextNorm, svc, col);
            if (sc > bestScore) {
              bestScore = sc;
              bestCol = col;
            }
          }

          if (bestCol && bestScore >= 45) {
            tr.o = bestCol.opCode;
            assignedCodes.add(bestCol.opCode);
            routeMatchedTrips++;
          }
        }
      }

      // If all matched trips ended up with the same single code AND there were no ambiguous blocks, keep operators list accurate
      if (routeMatchedTrips > 0) {
        operatorMode = 'per-trip';
        routeData.operators = operators;
        routeData.operatorMode = 'per-trip';
        report.withOperators++;
        report.perTripOperator++;
        report.perTripStats.totalTrips += routeTotalTrips;
        report.perTripStats.matchedTrips += routeMatchedTrips;
        report.perTripStats.unmatchedTrips += routeTotalTrips - routeMatchedTrips;
      } else {
        operatorMode = 'multi-unassigned';
        routeData.operators = operators;
        routeData.operatorMode = 'multi-unassigned';
        report.withOperators++;
        report.multiUnassigned++;
      }
    } else {
      report.withoutOperators++;
    }

    // Update index entry
    if (operators.length > 0) {
      idxRoute.operators = operators.map((o) => o.name);
      idxRoute.operatorMode = operatorMode;
      // Add operator names & codes to search string (idempotently)
      const opSearchTokens = operators.map((o) => `${o.code} ${o.name}`).join(' ').toLowerCase();
      if (!idxRoute.search.includes(opSearchTokens)) {
        idxRoute.search = `${idxRoute.search} ${opSearchTokens}`.trim();
      }
    } else {
      delete idxRoute.operators;
      delete idxRoute.operatorMode;
    }

    if (!DRY_RUN) {
      const payload = JSON.stringify(routeData);
      for (let attempt = 0; attempt < 5; attempt++) {
        try {
          fs.writeFileSync(routePath, payload, 'utf8');
          break;
        } catch (err) {
          if (attempt === 4) throw err;
          await new Promise((r) => setTimeout(r, 40 * (attempt + 1)));
        }
      }
    }

    report.routes.push({
      id: idxRoute.id,
      shortName: idxRoute.shortName,
      area: idxRoute.area,
      pdfUrl,
      operatorMode,
      operators,
      routeTotalTrips,
      routeMatchedTrips,
    });
  }

  if (!DRY_RUN) {
    indexData.generatedAt = new Date().toISOString();
    fs.writeFileSync(indexPath, JSON.stringify(indexData), 'utf8');

    if (committedCacheUpdated) {
      const sortedCache = {};
      for (const k of Object.keys(committedPdfCache).sort()) {
        sortedCache[k] = committedPdfCache[k];
      }
      fs.writeFileSync(PDF_PARSED_CACHE_PATH, JSON.stringify(sortedCache), 'utf8');
      console.log(`Opdaterede ${PDF_PARSED_CACHE_PATH} med ${Object.keys(sortedCache).length} PDF-poster.`);
    }
  }
  fs.writeFileSync(path.join(CACHE_DIR, 'operator-report.json'), JSON.stringify(report, null, 2), 'utf8');

  const elapsed = ((Date.now() - startMs) / 1000).toFixed(1);
  console.log(`\nFærdig på ${elapsed}s!`);
  console.log(`Ruter i alt:        ${report.totalRoutes}`);
  console.log(`Med vognmand:       ${report.withOperators} (enkelt: ${report.singleOperator}, pr. tur: ${report.perTripOperator}, flere uden turkode: ${report.multiUnassigned})`);
  console.log(`Uden vognmand:      ${report.withoutOperators}`);
  if (usedFallbackCacheCount > 0) {
    console.log(`Cache-fallback brugt på ${usedFallbackCacheCount} PDF'er fra data/pdf-operators-cache.json.`);
  }
  if (report.perTripStats.totalTrips > 0) {
    const pct = ((report.perTripStats.matchedTrips / report.perTripStats.totalTrips) * 100).toFixed(1);
    console.log(
      `Tur-matching:       ${report.perTripStats.matchedTrips} / ${report.perTripStats.totalTrips} ture matchet (${pct}%)`
    );
  }

  // Show multi-op routes with any unmatched trips
  const partial = report.routes.filter((r) => r.operatorMode === 'per-trip' && r.routeMatchedTrips < r.routeTotalTrips);
  if (partial.length > 0) {
    console.log(`\nMulti-vognmand ruter med umatchede ture (${partial.length}):`);
    for (const r of partial) {
      console.log(
        `  ${r.shortName.padEnd(6)} (${r.area.padEnd(15)}) ${r.routeMatchedTrips}/${r.routeTotalTrips}  ops=${r.operators.map((o) => o.code).join(',')}`
      );
    }
  }

  if (report.withOperators < 150) {
    throw new Error(
      `Sikkerhedsstop: Kun ${report.withOperators} ud af ${report.totalRoutes} ruter fik vognmand! Afbryder for at undgå deploy med manglende busselskaber.`
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

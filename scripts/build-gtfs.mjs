import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

const RAW_DIR = path.resolve('data/gtfs_raw');
const OUT_DIR = path.resolve('public/data');
const ROUTES_OUT_DIR = path.join(OUT_DIR, 'routes');

const NT_AGENCY_ID = '206';

function parseCsvLine(line) {
  const res = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (inQ && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQ = !inQ;
      }
    } else if (c === ',' && !inQ) {
      res.push(cur);
      cur = '';
    } else {
      cur += c;
    }
  }
  res.push(cur);
  return res;
}

function readCsvSync(filePath) {
  const text = fs.readFileSync(filePath, 'utf8');
  const lines = text.split(/\r?\n/).filter(Boolean);
  if (lines.length === 0) return { headers: [], rows: [] };
  const headers = parseCsvLine(lines[0]);
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    rows.push(parseCsvLine(lines[i]));
  }
  return { headers, rows };
}

function shortenStopName(name) {
  if (!name) return '';
  return name
    .replace(/\s*\([^)]*(?:Kommune|Komm\.|Kom\.|Km\.|kom|Vesthimmerl|Mariagerfjord K)[^)]*\)/gi, '')
    .replace(/\s*\(Område\s+[A-Z0-9]+[^)]*\)/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatTimeHHMM(gtfsTime) {
  if (!gtfsTime) return null;
  const parts = gtfsTime.split(':');
  if (parts.length < 2) return gtfsTime;
  const h = Number(parts[0]);
  const m = parts[1];
  return `${String(h).padStart(2, '0')}:${m}`;
}

function timeToMinutes(gtfsTime) {
  if (!gtfsTime) return 0;
  const parts = gtfsTime.split(':');
  return Number(parts[0]) * 60 + Number(parts[1]);
}

function detectCityForBybus(text) {
  const t = text.toLowerCase();
  // Check smaller cities first so street names like "Aalborgvej" never misclassify them as Aalborg
  if (/\b(?:frederikshavn|møllehuset|seatower|suensonsvej|lendum kirke|skærum kirke|nordstjerneskolen|ravnshøj|ålbæk|understed|haldbjerg)\b/.test(t)) {
    return 'Frederikshavn';
  }
  if (/\b(?:thisted|lerpyttervej|bjørnevej)\b/.test(t)) return 'Thisted';
  if (/\b(?:nykøbing|mors|sydbyen - centrum|nordbyen - centrum|lødderup|elsø)\b/.test(t)) return 'Nykøbing Mors';
  if (/\b(?:hobro|biesgade|bornholmsvej)\b/.test(t)) return 'Hobro';
  if (/\b(?:hjørring)\b/.test(t)) return 'Hjørring';
  if (/\b(?:brønderslev)\b/.test(t)) return 'Brønderslev';
  if (
    /\b(?:aalborg st|aalborg lufthavn|aalborg kommune|væddeløbsbanen|hospitalsbyen|city syd|lindholm|gistrup|storvorde|visse|godthåb|frejlev|sønderholm|techcollege|østhavnen|troensevej|nørresundby|skalborg|hasseris|gug|vodskov|klarup|dall|uttrup|saltumvej|strubjerg|kystvejen|turøgade|løvbakken|skelagervej|universitetet|budolfi)\b/.test(
      t
    )
  ) {
    return 'Aalborg';
  }
  return 'Nordjylland';
}

function detectKommune(num, text) {
  if (num >= 30 && num <= 49) return 'Aalborg';
  if (num >= 310 && num <= 349) return 'Thisted';
  if (num >= 360 && num <= 389) return 'Rebild';
  if (num >= 400 && num <= 429) return 'Frederikshavn';
  if (num >= 430 && num <= 469) return 'Mariagerfjord';
  if (num >= 520 && num <= 559) return 'Vesthimmerland';
  if (num >= 600 && num <= 629) return 'Jammerbugt';
  if (num >= 640 && num <= 689) return 'Brønderslev';
  if (num >= 700 && num <= 799) return 'Morsø';
  if (num >= 800 && num <= 839) return 'Hjørring';
  if (num === 840) return 'Læsø';
  const t = text.toLowerCase();
  if (/\b(?:vesthimm|aars|farsø|løgstør|aalestrup|gedsted|hvalpsund|ranum)\b/.test(t)) return 'Vesthimmerland';
  if (/\b(?:mariagerfjord|hobro|hadsund|arden|mariager|øster hurup|klejtrup)\b/.test(t)) return 'Mariagerfjord';
  if (/\b(?:rebild|støvring|skørping|terndrup|nørager|suldrup)\b/.test(t)) return 'Rebild';
  if (/\b(?:jammerbugt|fjerritslev|brovst|aabybro|pandrup|blokhus|saltum|jetsmark|kås)\b/.test(t)) return 'Jammerbugt';
  if (/\b(?:brønderslev|dronninglund|hjallerup|klokkerholm|aså|asaa)\b/.test(t)) return 'Brønderslev';
  if (/\b(?:hjørring|sindal|hirtshals|vrå|tårs|løkken|lønstrup|lendum)\b/.test(t)) return 'Hjørring';
  if (/\b(?:frederikshavn|sæby|skagen|ålbæk|østervrå|voerså)\b/.test(t)) return 'Frederikshavn';
  if (/\b(?:thisted|hanstholm|snedsted|hurup st|vorupør|klitmøller)\b/.test(t)) return 'Thisted';
  if (/\b(?:mors|nykøbing)\b/.test(t)) return 'Morsø';
  if (/\b(?:læsø)\b/.test(t)) return 'Læsø';
  if (/\b(?:aalborg|nibe|hals|vodskov|klarup|storvorde|mou|egense|dokkedal|gandrup)\b/.test(t)) return 'Aalborg';
  return 'Nordjylland';
}

function classifyRoute(route, sampleText) {
  const sn = route.shortName.trim();
  const type = Number(route.routeType);
  const numMatch = sn.match(/^(\d+)/);
  const num = numMatch ? Number(numMatch[1]) : null;
  const isTele = type === 715;
  const isNight = /N$/i.test(sn);
  const isFlex = /F$/i.test(sn);

  // 1. Natbusser (ren natbus-kategori: 21N-27N, 52N, 72N, 73N osv.)
  if (isNight) {
    const isCityNight = num !== null && num >= 1 && num <= 29;
    return {
      category: 'natbus',
      area: isCityNight ? detectCityForBybus(sampleText) : detectKommune(num ?? 0, sampleText),
      subtype: isCityNight ? 'Natbus (by)' : 'Natbus (regional)',
      badge: isCityNight ? 'By' : 'Regional',
    };
  }

  // 2. Telebusser / Bestillingsruter (GTFS route_type 715 eller Flex *F) -> samlet under Lokal
  if (isTele || isFlex) {
    return {
      category: 'lokal',
      area: detectKommune(num ?? 0, sampleText),
      subtype: isFlex ? 'Flex-/telebus' : 'Telebus',
      badge: isFlex ? 'Flex' : 'Telebus',
      isTele: true,
    };
  }

  // 3. Xbus
  if (/X$/i.test(sn) || sn === '951') {
    return {
      category: 'xbus',
      area: 'Ekspresbus',
      subtype: 'Xbus',
      badge: 'Xbus',
    };
  }

  // 2. Regionaltog & Færge -> placed under Regional with clear subtype badge
  if (type === 2) {
    return {
      category: 'regional',
      area: 'Nordjyske Jernbaner',
      subtype: 'Regionaltog',
      badge: 'Tog',
    };
  }
  if (type === 4) {
    return {
      category: 'regional',
      area: 'Læsø',
      subtype: 'Færge',
      badge: 'Færge',
    };
  }

  // 3. Bybus (1-19 + Aalborg Natbus 21N-27N, except Frederikshavn skoleruter 11-13)
  if (num !== null && num >= 1 && num <= 29) {
    const city = detectCityForBybus(sampleText);
    if (city === 'Frederikshavn' && num >= 11 && num <= 19) {
      return {
        category: 'lokal',
        area: 'Frederikshavn',
        subtype: 'Skole-/lokalbus',
        badge: null,
      };
    }
    let subtype = 'Bybus';
    let badge = null;
    if (city === 'Aalborg' && sn === '2') {
      subtype = 'Plusbus';
      badge = 'Plusbus';
    } else if (isNight) {
      subtype = 'Natbus';
      badge = 'Natbus';
    } else if (/E$/i.test(sn)) {
      subtype = 'Ekspresbybus';
      badge = 'Ekspres';
    }
    return {
      category: 'bybus',
      area: city,
      subtype,
      badge,
    };
  }

  // 4. Aalborg oplands-/regionalruter (36, 38, 42) -> Regional; øvrige 30-49 -> Lokal
  if (num !== null && num >= 30 && num <= 49) {
    if (num === 36 || num === 38 || num === 42) {
      return {
        category: 'regional',
        area: 'Aalborg',
        subtype: 'Regionalbus',
        badge: null,
      };
    }
    return {
      category: 'lokal',
      area: 'Aalborg',
      subtype: 'Lokalbus',
      badge: null,
    };
  }

  // 5. Regionalbusser 50-99 & 100-299
  if (num !== null && num >= 50 && num <= 299) {
    let subtype = 'Regionalbus';
    let badge = null;
    if (isNight) {
      subtype = 'Natbus';
      badge = 'Natbus';
    } else if (isTele || isFlex) {
      subtype = 'Flex-/telebus';
      badge = 'Bestil';
    }
    return {
      category: 'regional',
      area: detectKommune(num, sampleText),
      subtype,
      badge,
    };
  }

  // 6. Lokalbusser / skoleruter / telebusser (300-899, B1, etc.)
  return {
    category: 'lokal',
    area: detectKommune(num ?? 0, sampleText),
    subtype: isTele ? 'Telebus' : 'Lokalbus',
    badge: isTele ? 'Telebus' : null,
  };
}

/**
 * Build an ordered master stop list for a set of trips in one direction.
 * Starts from the longest (most stops, tie-broken by frequency) trip pattern,
 * then merges remaining distinct stop patterns preserving order.
 */
function buildMasterStops(tripsList) {
  if (tripsList.length === 0) return [];

  // Count distinct stop sequences
  const patternMap = new Map();
  for (const t of tripsList) {
    const key = t.stops.map((s) => s.stopId).join('|');
    const existing = patternMap.get(key);
    if (existing) {
      existing.count++;
    } else {
      patternMap.set(key, { stopIds: t.stops.map((s) => s.stopId), count: 1 });
    }
  }

  const patterns = [...patternMap.values()].sort(
    (a, b) => b.stopIds.length - a.stopIds.length || b.count - a.count
  );

  // Start master sequence with the longest pattern
  const master = [...patterns[0].stopIds];

  // Merge additional patterns
  for (let pIdx = 1; pIdx < patterns.length; pIdx++) {
    const seq = patterns[pIdx].stopIds;
    // Align seq stops to current master indices monotonically
    const matched = new Array(seq.length).fill(-1);
    let searchStart = 0;
    for (let i = 0; i < seq.length; i++) {
      const idx = master.indexOf(seq[i], searchStart);
      if (idx !== -1) {
        matched[i] = idx;
        searchStart = idx + 1;
      }
    }

    // Insert unmatched stops into master at appropriate positions
    let insertedOffset = 0;
    let i = 0;
    while (i < seq.length) {
      if (matched[i] !== -1) {
        i++;
        continue;
      }
      // Find contiguous run of unmatched stops
      const runStart = i;
      while (i < seq.length && matched[i] === -1) i++;
      const runEnd = i; // exclusive
      const toInsert = [];
      for (let k = runStart; k < runEnd; k++) {
        // Avoid duplicating a stop already present if it's only out of order
        if (!master.includes(seq[k])) {
          toInsert.push(seq[k]);
        }
      }
      if (toInsert.length === 0) continue;

      let insertPos;
      if (runStart > 0 && matched[runStart - 1] !== -1) {
        insertPos = matched[runStart - 1] + 1 + insertedOffset;
      } else if (runEnd < seq.length && matched[runEnd] !== -1) {
        insertPos = matched[runEnd] + insertedOffset;
      } else {
        insertPos = master.length;
      }
      master.splice(insertPos, 0, ...toInsert);
      insertedOffset += toInsert.length;
    }
  }

  return master;
}

/**
 * Align a single trip's stop_times to the master stop list monotonically.
 */
function alignTripToMaster(tripStops, masterStopIds) {
  const times = new Array(masterStopIds.length).fill(null);
  let cursor = 0;

  for (const st of tripStops) {
    let idx = masterStopIds.indexOf(st.stopId, cursor);
    if (idx === -1) {
      // Fallback: check earlier in master if a variant visited out of order
      idx = masterStopIds.indexOf(st.stopId);
    }
    if (idx !== -1) {
      times[idx] = st.time;
      if (idx >= cursor) cursor = idx + 1;
    }
  }
  return times;
}

async function main() {
  const startMs = Date.now();
  console.log('1/5 Indlæser NT-ruter fra routes.txt...');

  const { headers: rHead, rows: rRows } = readCsvSync(path.join(RAW_DIR, 'routes.txt'));
  const rIdx = Object.fromEntries(rHead.map((h, i) => [h, i]));

  const ntRoutes = new Map();
  for (const row of rRows) {
    if (row[rIdx.agency_id] !== NT_AGENCY_ID) continue;
    const id = row[rIdx.route_id];
    ntRoutes.set(id, {
      id,
      shortName: row[rIdx.route_short_name],
      longName: row[rIdx.route_long_name],
      routeType: row[rIdx.route_type],
      trips: [],
    });
  }
  console.log(`   Fundet ${ntRoutes.size} NT-ruter.`);

  console.log('2/5 Indlæser trips.txt for NT...');
  const { headers: tHead, rows: tRows } = readCsvSync(path.join(RAW_DIR, 'trips.txt'));
  const tIdx = Object.fromEntries(tHead.map((h, i) => [h, i]));

  const ntTrips = new Map();
  const usedServiceIds = new Set();

  for (const row of tRows) {
    const routeId = row[tIdx.route_id];
    const route = ntRoutes.get(routeId);
    if (!route) continue;
    const tripId = row[tIdx.trip_id];
    const serviceId = row[tIdx.service_id];
    const headsign = row[tIdx.trip_headsign] || '';
    const directionId = row[tIdx.direction_id] || '0';

    const tripObj = {
      tripId,
      routeId,
      serviceId,
      headsign,
      directionId,
      stops: [],
    };
    ntTrips.set(tripId, tripObj);
    route.trips.push(tripObj);
    usedServiceIds.add(serviceId);
  }
  console.log(`   Fundet ${ntTrips.size} NT-afgange fordelt på ${usedServiceIds.size} kalendere.`);

  console.log('3/5 Indlæser calendar.txt og calendar_dates.txt...');
  const { headers: cHead, rows: cRows } = readCsvSync(path.join(RAW_DIR, 'calendar.txt'));
  const cIdx = Object.fromEntries(cHead.map((h, i) => [h, i]));

  const services = new Map();
  let feedStart = '99999999';
  let feedEnd = '00000000';

  for (const row of cRows) {
    const sid = row[cIdx.service_id];
    if (!usedServiceIds.has(sid)) continue;
    const start = row[cIdx.start_date];
    const end = row[cIdx.end_date];
    if (start < feedStart) feedStart = start;
    if (end > feedEnd) feedEnd = end;
    services.set(sid, {
      days: [
        Number(row[cIdx.monday]),
        Number(row[cIdx.tuesday]),
        Number(row[cIdx.wednesday]),
        Number(row[cIdx.thursday]),
        Number(row[cIdx.friday]),
        Number(row[cIdx.saturday]),
        Number(row[cIdx.sunday]),
      ],
      start,
      end,
      add: [],
      rem: [],
    });
  }

  const { headers: cdHead, rows: cdRows } = readCsvSync(path.join(RAW_DIR, 'calendar_dates.txt'));
  const cdIdx = Object.fromEntries(cdHead.map((h, i) => [h, i]));
  for (const row of cdRows) {
    const sid = row[cdIdx.service_id];
    if (!usedServiceIds.has(sid)) continue;
    let svc = services.get(sid);
    if (!svc) {
      svc = { days: [0, 0, 0, 0, 0, 0, 0], start: '20260101', end: '20991231', add: [], rem: [] };
      services.set(sid, svc);
    }
    const dt = row[cdIdx.date];
    const exc = row[cdIdx.exception_type];
    if (exc === '1') svc.add.push(dt);
    else if (exc === '2') svc.rem.push(dt);
  }

  console.log(`4/5 Streamer stop_times.txt (ca. 227 MB)...`);
  const usedStopIds = new Set();
  await new Promise((resolve, reject) => {
    const rl = readline.createInterface({
      input: fs.createReadStream(path.join(RAW_DIR, 'stop_times.txt'), { encoding: 'utf8' }),
      crlfDelay: Infinity,
    });
    let isFirst = true;
    let stIdx = null;
    rl.on('line', (line) => {
      if (!line) return;
      if (isFirst) {
        isFirst = false;
        const headers = parseCsvLine(line);
        stIdx = Object.fromEntries(headers.map((h, i) => [h, i]));
        return;
      }
      // Fast pre-check: first column before comma is trip_id
      const firstComma = line.indexOf(',');
      if (firstComma === -1) return;
      let tripId = line.slice(0, firstComma);
      if (tripId.startsWith('"') && tripId.endsWith('"')) tripId = tripId.slice(1, -1);

      const trip = ntTrips.get(tripId);
      if (!trip) return;

      const row = parseCsvLine(line);
      const depTime = row[stIdx.departure_time] || row[stIdx.arrival_time];
      const stopId = row[stIdx.stop_id];
      const seq = Number(row[stIdx.stop_sequence]);

      trip.stops.push({
        seq,
        stopId,
        time: formatTimeHHMM(depTime),
        mins: timeToMinutes(depTime),
      });
      usedStopIds.add(stopId);
    });
    rl.on('close', resolve);
    rl.on('error', reject);
  });
  console.log(`   Fundet ${usedStopIds.size} unikke NT-stoppesteder.`);

  console.log('5/5 Indlæser stops.txt og bygger JSON-filer...');
  const { headers: sHead, rows: sRows } = readCsvSync(path.join(RAW_DIR, 'stops.txt'));
  const sIdx = Object.fromEntries(sHead.map((h, i) => [h, i]));

  const stopNames = new Map();
  const stopCoords = new Map();
  for (const row of sRows) {
    const sid = row[sIdx.stop_id];
    if (!usedStopIds.has(sid)) continue;
    stopNames.set(sid, row[sIdx.stop_name]);
    const lat = Number(row[sIdx.stop_lat]);
    const lon = Number(row[sIdx.stop_lon]);
    if (Number.isFinite(lat) && Number.isFinite(lon) && lat !== 0 && lon !== 0) {
      stopCoords.set(sid, [Math.round(lat * 1e5) / 1e5, Math.round(lon * 1e5) / 1e5]);
    }
  }

  fs.rmSync(ROUTES_OUT_DIR, { recursive: true, force: true });
  fs.mkdirSync(ROUTES_OUT_DIR, { recursive: true });

  const indexRoutes = [];
  const stopToRouteIds = new Map();

  for (const route of ntRoutes.values()) {
    // Filter out any trips with no stop_times
    const validTrips = route.trips.filter((t) => t.stops.length > 0);
    if (validTrips.length === 0) continue;

    // Sort stops within each trip
    for (const t of validTrips) {
      t.stops.sort((a, b) => a.seq - b.seq);
    }

    // Gather sample text for accurate classification
    const headsigns = [...new Set(validTrips.map((t) => t.headsign).filter(Boolean))];
    const firstLastStops = [];
    for (const t of validTrips.slice(0, 20)) {
      firstLastStops.push(stopNames.get(t.stops[0].stopId) || '');
      firstLastStops.push(stopNames.get(t.stops[t.stops.length - 1].stopId) || '');
    }
    const sampleText = [...headsigns, ...firstLastStops].join(' ');
    const meta = classifyRoute(route, sampleText);

    // Group by direction_id
    const dirMap = new Map();
    for (const t of validTrips) {
      if (!dirMap.has(t.directionId)) dirMap.set(t.directionId, []);
      dirMap.get(t.directionId).push(t);
    }

    const directions = [];
    const routeServiceIds = new Set();
    const allShortStopNames = new Set();

    for (const [dirId, dirTrips] of [...dirMap.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
      const masterStopIds = buildMasterStops(dirTrips);
      const masterStops = masterStopIds.map((id) => {
        const raw = stopNames.get(id) || id;
        const clean = shortenStopName(raw);
        allShortStopNames.add(clean);
        let rSet = stopToRouteIds.get(id);
        if (!rSet) {
          rSet = new Set();
          stopToRouteIds.set(id, rSet);
        }
        rSet.add(route.id);
        return { id, name: clean, fullName: raw };
      });

      // Find most frequent start & end stop names for clean direction label
      const startCounts = new Map();
      const endCounts = new Map();
      const headsignCounts = new Map();

      const serializedTrips = dirTrips.map((t) => {
        routeServiceIds.add(t.serviceId);
        const s0 = shortenStopName(stopNames.get(t.stops[0].stopId) || '');
        const s1 = shortenStopName(stopNames.get(t.stops[t.stops.length - 1].stopId) || '');
        startCounts.set(s0, (startCounts.get(s0) || 0) + 1);
        endCounts.set(s1, (endCounts.get(s1) || 0) + 1);
        if (t.headsign) headsignCounts.set(t.headsign, (headsignCounts.get(t.headsign) || 0) + 1);

        const times = alignTripToMaster(t.stops, masterStopIds);
        const firstMin = t.stops[0].mins;
        // Anchor sorting: estimate start-of-master time so short-turn trips sort naturally in chronological order
        const firstIdx = times.findIndex((x) => x !== null);
        return {
          s: t.serviceId,
          h: t.headsign,
          m: firstMin,
          fi: firstIdx,
          t: times,
        };
      });

      // Sort trips chronologically (by time at first common stop if possible, fallback to firstMin)
      serializedTrips.sort((a, b) => {
        // Find a shared non-null stop index
        for (let i = 0; i < masterStopIds.length; i++) {
          if (a.t[i] !== null && b.t[i] !== null) {
            const diff = timeToMinutes(a.t[i]) - timeToMinutes(b.t[i]);
            if (diff !== 0) return diff;
          }
        }
        return a.m - b.m;
      });

      const topStart = [...startCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
      const topEnd = [...endCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
      const topHeadsign = [...headsignCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || topEnd;

      const label =
        topStart && topEnd && topStart !== topEnd
          ? `${topStart} → ${topEnd}`
          : `Mod ${topHeadsign || topEnd || topStart}`;

      directions.push({
        id: dirId,
        label,
        from: topStart,
        to: topEnd || topHeadsign,
        headsign: topHeadsign,
        stops: masterStops.map((s) => s.name),
        trips: serializedTrips.map(({ s, h, m, t }) => ({ s, h, m, t })),
      });
    }

    // Build compact route-specific service calendar
    const routeServices = {};
    for (const sid of routeServiceIds) {
      const svc = services.get(sid);
      if (svc) {
        routeServices[sid] = svc;
      }
    }

    // Human-readable route summary (e.g. "Væddeløbsbanen – Hospitalsbyen")
    let summary = '';
    if (directions.length >= 2) {
      const d0 = directions[0];
      const d1 = directions[1];
      const a = d0.from || d1.to;
      const b = d0.to || d1.from;
      summary = a && b && a !== b ? `${a} – ${b}` : d0.label;
    } else if (directions.length === 1) {
      const d0 = directions[0];
      if (d0.from && d0.to && d0.from !== d0.to) {
        summary = `${d0.from} – ${d0.to}`;
      } else {
        // Loop route: show start + midpoint stop so user sees where the ring bus goes
        const midStop = d0.stops[Math.floor(d0.stops.length / 2)];
        const base = d0.from || d0.headsign || '';
        summary = midStop && midStop !== base ? `${base} via ${midStop}` : base;
      }
    }

    // Check whether this route has night departures (>= 24:00 in GTFS service time)
    const hasNightTrips = validTrips.some((t) => t.stops[0] && t.stops[0].mins >= 24 * 60);
    const categories = [meta.category];
    if (meta.category === 'xbus' && hasNightTrips) {
      categories.push('natbus');
    }

    const routeData = {
      id: route.id,
      shortName: route.shortName,
      category: meta.category,
      categories,
      hasNightTrips,
      isTele: Boolean(meta.isTele),
      area: meta.area,
      subtype: meta.subtype,
      badge: meta.badge,
      summary,
      feedStart,
      feedEnd,
      services: routeServices,
      directions,
    };

    fs.writeFileSync(
      path.join(ROUTES_OUT_DIR, `${route.id}.json`),
      JSON.stringify(routeData),
      'utf8'
    );

    // Pick key search terms (area, headsigns, distinct stop names)
    const searchStops = [...allShortStopNames].slice(0, 60).join(' | ');
    const nightKeyword = categories.includes('natbus') ? ' natbus nat' : '';
    const teleKeyword = meta.isTele ? ' telebus bestil flex' : '';

    indexRoutes.push({
      id: route.id,
      shortName: route.shortName,
      category: meta.category,
      categories,
      hasNightTrips,
      isTele: Boolean(meta.isTele),
      area: meta.area,
      subtype: meta.subtype,
      badge: meta.badge,
      summary,
      tripCount: validTrips.length,
      dirCount: directions.length,
      search: `${route.shortName} ${meta.area} ${meta.subtype}${nightKeyword}${teleKeyword} ${summary} ${headsigns.join(' ')} ${searchStops}`.toLowerCase(),
    });
  }

  // Sort indexRoutes nicely: numeric natural order, with Aalborg first among duplicate bybus numbers
  indexRoutes.sort((a, b) => {
    const cmp = a.shortName.localeCompare(b.shortName, 'da', { numeric: true });
    if (cmp !== 0) return cmp;
    if (a.area === 'Aalborg' && b.area !== 'Aalborg') return -1;
    if (b.area === 'Aalborg' && a.area !== 'Aalborg') return 1;
    return a.area.localeCompare(b.area, 'da');
  });

  const stats = {
    total: indexRoutes.length,
    bybus: indexRoutes.filter((r) => r.categories.includes('bybus')).length,
    regional: indexRoutes.filter((r) => r.categories.includes('regional')).length,
    lokal: indexRoutes.filter((r) => r.categories.includes('lokal')).length,
    xbus: indexRoutes.filter((r) => r.categories.includes('xbus')).length,
    natbus: indexRoutes.filter((r) => r.categories.includes('natbus')).length,
  };

  const indexPayload = {
    generatedAt: new Date().toISOString(),
    feedStart,
    feedEnd,
    stats,
    routes: indexRoutes,
  };

  fs.writeFileSync(path.join(OUT_DIR, 'index.json'), JSON.stringify(indexPayload), 'utf8');

  // Build compact stop coordinates index for GPS "Nær mig" lookup
  const routeIdToIdx = new Map(indexRoutes.map((r, i) => [r.id, i]));
  const geoMerged = new Map();
  for (const [stopId, routeIds] of stopToRouteIds.entries()) {
    const coords = stopCoords.get(stopId);
    if (!coords) continue;
    const cleanName = shortenStopName(stopNames.get(stopId) || stopId);
    const key = `${coords[0]},${coords[1]}|${cleanName}`;
    let entry = geoMerged.get(key);
    if (!entry) {
      entry = { lat: coords[0], lon: coords[1], name: cleanName, routeIdxs: new Set() };
      geoMerged.set(key, entry);
    }
    for (const rid of routeIds) {
      const rIdx = routeIdToIdx.get(rid);
      if (rIdx !== undefined) entry.routeIdxs.add(rIdx);
    }
  }

  const stopsGeo = [...geoMerged.values()]
    .filter((s) => s.routeIdxs.size > 0)
    .map((s) => [s.lat, s.lon, s.name, [...s.routeIdxs].sort((a, b) => a - b)]);

  const stopsGeoPayload = {
    generatedAt: indexPayload.generatedAt,
    routes: indexRoutes.map((r) => r.id),
    stops: stopsGeo,
  };
  fs.writeFileSync(path.join(OUT_DIR, 'stops-geo.json'), JSON.stringify(stopsGeoPayload), 'utf8');
  console.log(`   Skrev stops-geo.json med ${stopsGeo.length} stoppesteder.`);

  const elapsed = ((Date.now() - startMs) / 1000).toFixed(1);
  console.log(`Færdig på ${elapsed}s!`);
  console.log('Fordeling:', stats);
  console.log(`Gyldighedsperiode: ${feedStart} – ${feedEnd}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

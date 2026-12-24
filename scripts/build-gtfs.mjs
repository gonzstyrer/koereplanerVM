import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

const RAW_DIR = path.resolve('data/gtfs_raw');
const OUT_DIR = path.resolve('public/data');
const ROUTES_OUT_DIR = path.join(OUT_DIR, 'routes');

const NT_AGENCY_ID = '206';
const MIDTTRAFIK_AGENCY_ID = '281';
// De 6 Midttrafik-grænseruter som NT selv har køreplan-opslag for på ntrejse.dk (MT0040, MT0061, MT0064, MT0230, MT0235, MT0237)
const MIDTTRAFIK_BORDER_LINES = new Set(['40', '61', '64', '230', '235', '237']);

// Supplerende NT-ruter fra ntrejse.dk, der ikke indgår i Rejseplanens åbne GTFS-feed:
// - T1–T4: Bestillings-teletaxi i Aalborg
// - 470: Trekantsruten (sommersæson juni–august: bus Hobro–Handest, veterantog Handest–Mariager, Svanen Mariager–Hobro)
// - SvømV: Skolesvømmekørsel i Vesthimmerlands Kommune (ikke offentlig kørsel)
const SUPPLEMENTAL_NT_ROUTES = [
  {
    id: 'nt_T1',
    shortName: 'T1',
    category: 'lokal',
    categories: ['lokal'],
    isTele: true,
    scheduleType: 'on_demand',
    area: 'Aalborg',
    subtype: 'Teletaxi',
    badge: 'Teletaxi',
    summary: 'Diskovej – Vejgaard – Aalborg St. – Hasseris – Mølholmsvej',
    operatingDays: 'Mandag – lørdag',
    phone: '99 34 11 14',
    notice:
      'Bestillingskørsel (Teletaxi): Ring til NT på tlf. 99 34 11 14 senest 1 time før afgang. Bestillingscentralen er åben alle dage kl. 8.00–16.00.',
    pdfUrl: 'https://media.ntbus.dk/timetables/1161/Koereplan_T1.pdf',
    externalLinks: [
      { label: 'Åbn køreplan (PDF)', url: 'https://media.ntbus.dk/timetables/1161/Koereplan_T1.pdf' },
      { label: 'Om Teletaxi på ntrejse.dk', url: 'https://www.ntrejse.dk/din-rejse/telebus-og-teletaxi' },
    ],
    bidirectional: true,
    stops: [
      { lat: 57.02074, lon: 9.95164, name: 'Diskovej' },
      { lat: 57.02973, lon: 9.94436, name: 'Sohngårdsholmsvej' },
      { lat: 57.04025, lon: 9.94906, name: 'Vejgaard Bymidte' },
      { lat: 57.04170, lon: 9.93944, name: 'Sjællandsgade' },
      { lat: 57.04251, lon: 9.92596, name: 'Jyllandsgade' },
      { lat: 57.04139, lon: 9.91838, name: 'Aalborg St. (Område C)' },
      { lat: 57.04805, lon: 9.91565, name: 'Vesterbro' },
      { lat: 57.05386, lon: 9.90505, name: 'Dannebrogsgade (Aalborg Vestby)' },
      { lat: 57.05562, lon: 9.89341, name: 'Vestre Fjordvej' },
      { lat: 57.03493, lon: 9.88367, name: 'Hasseris Bymidte' },
      { lat: 57.03986, lon: 9.87977, name: 'Svalegårdsvej' },
      { lat: 57.04763, lon: 9.87031, name: 'Mølholmsvej' },
    ],
  },
  {
    id: 'nt_T2',
    shortName: 'T2',
    category: 'lokal',
    categories: ['lokal'],
    isTele: true,
    scheduleType: 'on_demand',
    area: 'Aalborg',
    subtype: 'Teletaxi',
    badge: 'Teletaxi',
    summary: 'Lindholm Søpark – Nørresundby Torv – Aalborg St. – Skalborg – City Syd',
    operatingDays: 'Mandag – lørdag',
    phone: '99 34 11 14',
    notice:
      'Bestillingskørsel (Teletaxi): Ring til NT på tlf. 99 34 11 14 senest 1 time før afgang. Bestillingscentralen er åben alle dage kl. 8.00–16.00.',
    pdfUrl: 'https://media.ntbus.dk/timetables/1161/Koereplan_T2.pdf',
    externalLinks: [
      { label: 'Åbn køreplan (PDF)', url: 'https://media.ntbus.dk/timetables/1161/Koereplan_T2.pdf' },
      { label: 'Om Teletaxi på ntrejse.dk', url: 'https://www.ntrejse.dk/din-rejse/telebus-og-teletaxi' },
    ],
    bidirectional: true,
    stops: [
      { lat: 57.06778, lon: 9.91105, name: 'Lindholm Søpark' },
      { lat: 57.05788, lon: 9.92237, name: 'Nørresundby Torv' },
      { lat: 57.04863, lon: 9.92141, name: 'Nytorv (Aalborg)' },
      { lat: 57.04139, lon: 9.91838, name: 'Aalborg St. (Område C)' },
      { lat: 57.03465, lon: 9.90494, name: 'Kornblomstvej' },
      { lat: 57.02688, lon: 9.90287, name: 'Revlingbakken' },
      { lat: 57.01424, lon: 9.88673, name: 'Skalborg Kirke' },
      { lat: 57.00935, lon: 9.87941, name: 'Digtervejen' },
      { lat: 56.99792, lon: 9.86709, name: 'City Syd' },
    ],
  },
  {
    id: 'nt_T3',
    shortName: 'T3',
    category: 'lokal',
    categories: ['lokal'],
    isTele: true,
    scheduleType: 'on_demand',
    area: 'Aalborg',
    subtype: 'Teletaxi',
    badge: 'Teletaxi',
    summary: 'Nørresundby Torv – Nr. Uttrup Torv – Lindholm St. – Lindholm Brygge',
    operatingDays: 'Mandag – lørdag',
    phone: '99 34 11 14',
    notice:
      'Bestillingskørsel (Teletaxi): Ring til NT på tlf. 99 34 11 14 senest 1 time før afgang. Bestillingscentralen er åben alle dage kl. 8.00–16.00.',
    pdfUrl: 'https://media.ntbus.dk/timetables/1161/Koereplan_T3.pdf',
    externalLinks: [
      { label: 'Åbn køreplan (PDF)', url: 'https://media.ntbus.dk/timetables/1161/Koereplan_T3.pdf' },
      { label: 'Om Teletaxi på ntrejse.dk', url: 'https://www.ntrejse.dk/din-rejse/telebus-og-teletaxi' },
    ],
    bidirectional: true,
    stops: [
      { lat: 57.05788, lon: 9.92237, name: 'Nørresundby Torv' },
      { lat: 57.05948, lon: 9.92278, name: 'Tinghusgade' },
      { lat: 57.06002, lon: 9.93205, name: 'Østergade' },
      { lat: 57.05902, lon: 9.93781, name: 'Engvej' },
      { lat: 57.06868, lon: 9.94568, name: 'Nr. Uttrup Torv' },
      { lat: 57.07059, lon: 9.92620, name: 'Forbindelsesvejen' },
      { lat: 57.07252, lon: 9.92112, name: 'Strubjerg' },
      { lat: 57.06674, lon: 9.90450, name: 'Lindholm St.' },
      { lat: 57.06644, lon: 9.90139, name: 'Lindholm Brygge' },
    ],
  },
  {
    id: 'nt_T4',
    shortName: 'T4',
    category: 'lokal',
    categories: ['lokal'],
    isTele: true,
    scheduleType: 'on_demand',
    area: 'Aalborg',
    subtype: 'Teletaxi',
    badge: 'Teletaxi',
    summary: 'Østerport – Hennedal – Øster Uttrup – Skallerupvej – Østhavnen',
    operatingDays: 'Mandag – søndag',
    phone: '99 34 11 14',
    notice:
      'Bestillingskørsel (Teletaxi): Ring til NT på tlf. 99 34 11 14 senest 1 time før afgang. Bestillingscentralen er åben alle dage kl. 8.00–16.00.',
    pdfUrl: 'https://media.ntbus.dk/timetables/1161/Teletaxi_T4.pdf',
    externalLinks: [
      { label: 'Åbn køreplan (PDF)', url: 'https://media.ntbus.dk/timetables/1161/Teletaxi_T4.pdf' },
      { label: 'Om Teletaxi på ntrejse.dk', url: 'https://www.ntrejse.dk/din-rejse/telebus-og-teletaxi' },
    ],
    bidirectional: true,
    stops: [
      { lat: 57.04528, lon: 9.94540, name: 'Østerport' },
      { lat: 57.04552, lon: 9.94632, name: 'Skibsbyggerivej' },
      { lat: 57.05360, lon: 9.96107, name: 'Rørdalsvej' },
      { lat: 57.06254, lon: 9.99023, name: 'Hennedal' },
      { lat: 57.04674, lon: 9.96734, name: 'Øster Uttrup' },
      { lat: 57.04158, lon: 10.00735, name: 'Vejrholm' },
      { lat: 57.03877, lon: 10.01384, name: 'Skallerupvej' },
      { lat: 57.04639, lon: 10.01322, name: 'Ved Dammen' },
      { lat: 57.02918, lon: 10.01165, name: 'Tranholmvej' },
      { lat: 57.04534, lon: 10.05585, name: 'Langerak' },
      { lat: 57.04595, lon: 10.05820, name: 'Østhavnen' },
    ],
  },
  {
    id: 'nt_470',
    shortName: '470',
    category: 'lokal',
    categories: ['lokal'],
    isTele: false,
    scheduleType: 'seasonal',
    area: 'Mariagerfjord',
    subtype: 'Trekantsruten (sommer)',
    badge: 'Sommer',
    summary: 'Trekantsruten (bus – tog – skib): Hobro – Handest – Mariager – Hobro',
    operatingDays: 'Sommersæson (primo juni – ultimo august)',
    notice:
      'Bemærk: Rute 470 (Trekantsruten) kører kun i sommersæsonen (primo juni – ultimo august) som rundtur med bus (Hobro–Handest), veterantog (Handest–Mariager) og skibet Svanen (Mariager–Hobro). Bestilling og køb af billet samt links til seværdigheder findes under "NT info & tekst ↗" øverst.',
    pdfUrl: null,
    externalLinks: [],
    bidirectional: true,
    stops: [
      { lat: 56.63818, lon: 9.80038, name: 'Hobro Havn (Søndre Kajgade 10)' },
      { lat: 56.56972, lon: 9.82085, name: 'Handest Station (Bus / Veterantog)' },
      { lat: 56.65330, lon: 9.97760, name: 'Mariager Havn (Ny Havnevej 6 / Svanen)' },
    ],
    seasonalTable: [
      {
        title: 'Bus: Hobro Havn → Handest Station (med uret)',
        columns: ['Strækning', 'Transport', 'Tur A', 'Tur B'],
        rows: [
          ['Hobro Havn → Handest St.', 'Bus (rute 470)', '11:15 – 11:30', '15:05 – 15:20'],
          ['Handest St. → Mariager', 'Veterantog', '12:10 – 12:55', '15:35 – 16:20'],
          ['Mariager → Hobro Havn', 'Skibet Svanen', '10:00 – 11:15', '13:45 – 15:00'],
        ],
      },
      {
        title: 'Bus: Handest Station → Hobro Havn (mod uret)',
        columns: ['Strækning', 'Transport', 'Tur A', 'Tur B', 'Tur C'],
        rows: [
          ['Mariager → Handest St.', 'Veterantog', '—', '10:50 – 11:35', '14:15 – 15:00'],
          ['Handest St. → Hobro Havn', 'Bus (rute 470)', '10:55 – 11:10', '12:00 – 12:15', '15:25 – 15:40'],
          ['Hobro Havn → Mariager', 'Skibet Svanen', '12:15 – 13:30', '12:15 / 15:45', '15:45 – 17:00'],
        ],
      },
    ],
  },
  {
    id: 'nt_SvomV',
    shortName: 'SvømV',
    category: 'lokal',
    categories: ['lokal'],
    isTele: false,
    scheduleType: 'non_public',
    area: 'Vesthimmerland',
    subtype: 'Skolekørsel (ikke offentlig)',
    badge: 'Ikke offentlig',
    summary: 'Svømmekørsel i Vesthimmerlands Kommune',
    operatingDays: 'Skoledage (lukket skolekørsel)',
    phone: '',
    notice:
      'Ikke offentlig kørsel: Denne køreplan gælder udelukkende lukket skolesvømmekørsel i Vesthimmerlands Kommune.',
    pdfUrl: 'https://media.ntbus.dk/timetables/1160/VH-Sv%C3%B8mmek%C3%B8rsel_2026-2027_red.pdf',
    externalLinks: [
      {
        label: 'Åbn Svømmeplan (PDF)',
        url: 'https://media.ntbus.dk/timetables/1160/VH-Sv%C3%B8mmek%C3%B8rsel_2026-2027_red.pdf',
      },
    ],
    bidirectional: false,
    stops: [
      { lat: 56.95670, lon: 9.24900, name: 'Løgstør — Lanternen Svømmehal' },
      { lat: 56.76971, lon: 9.33304, name: 'Farsø — Dronning Ingrid Hallerne' },
      { lat: 56.79739, lon: 9.49044, name: 'Aars — Svømmecenter Vesthimmerland' },
      { lat: 56.80179, lon: 9.52539, name: 'Aars — Aars Svømmehal' },
      { lat: 56.69190, lon: 9.48155, name: 'Aalestrup — Aalestrup Idrætscenter' },
    ],
  },
];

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

function parseYmdUtcMs(ymd) {
  return Date.UTC(Number(ymd.slice(0, 4)), Number(ymd.slice(4, 6)) - 1, Number(ymd.slice(6, 8)));
}

function buildFeedDaysList(feedStart, feedEnd) {
  const startMs = parseYmdUtcMs(feedStart);
  const endMs = parseYmdUtcMs(feedEnd);
  const days = [];
  for (let ms = startMs; ms <= endMs; ms += 86400000) {
    const d = new Date(ms);
    const ymd = `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
    const jsDay = d.getUTCDay();
    const gtfsWd = jsDay === 0 ? 6 : jsDay - 1;
    days.push({ ymd, gtfsWd });
  }
  return days;
}

function isServiceActiveOnYmd(svc, ymd, gtfsWd) {
  if (!svc) return false;
  if (svc.rem && svc.rem.includes(ymd)) return false;
  if (svc.add && svc.add.includes(ymd)) return true;
  if (ymd < svc.start || ymd > svc.end) return false;
  return svc.days[gtfsWd] === 1;
}

function encodeDayBitmaskHex(boolArray) {
  let hex = '';
  for (let i = 0; i < boolArray.length; i += 4) {
    let nibble = 0;
    for (let b = 0; b < 4 && i + b < boolArray.length; b++) {
      if (boolArray[i + b]) nibble |= 1 << b;
    }
    hex += nibble.toString(16);
  }
  return hex;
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

  // 0. Officielle Midttrafik-grænseruter som NT udgiver på ntrejse.dk (40, 61, 64, 230, 235, 237)
  if (route.agencyId === MIDTTRAFIK_AGENCY_ID) {
    if (sn === '61') {
      return {
        category: 'xbus',
        area: 'Ekspresbus',
        subtype: 'Expresbus (Midttrafik)',
        badge: 'Midttrafik',
        notice: 'Planlægges af Midttrafik i samarbejde med NT (ekspresbus i Nordjylland mellem Aalborg og Aalestrup, videre til Viborg).',
        pdfUrl: 'https://www.midttrafik.dk/koreplaner/',
      };
    }
    const mtArea = sn === '40' ? 'Morsø' : 'Mariagerfjord';
    return {
      category: 'regional',
      area: mtArea,
      subtype: 'Regionalbus (Midttrafik)',
      badge: 'Midttrafik',
      notice: 'Midttrafik varetager planlægningen af denne grænserute i samarbejde med NT.',
      pdfUrl: 'https://www.midttrafik.dk/koreplaner/',
    };
  }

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

  // 3. Bybus (1-19 inkl. Frederikshavn 11-13)
  if (num !== null && num >= 1 && num <= 29) {
    const city = detectCityForBybus(sampleText);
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
    const agencyId = row[rIdx.agency_id];
    const shortName = (row[rIdx.route_short_name] || '').trim();
    const routeType = (row[rIdx.route_type] || '').trim();
    const isNt = agencyId === NT_AGENCY_ID;
    const isBorderMt =
      agencyId === MIDTTRAFIK_AGENCY_ID &&
      routeType === '3' &&
      MIDTTRAFIK_BORDER_LINES.has(shortName);
    if (!isNt && !isBorderMt) continue;
    const id = row[rIdx.route_id];
    ntRoutes.set(id, {
      id,
      agencyId,
      shortName,
      longName: row[rIdx.route_long_name],
      routeType,
      trips: [],
    });
  }
  console.log(`   Fundet ${ntRoutes.size} NT- og grænseruter.`);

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
  const feedDays = buildFeedDaysList(feedStart, feedEnd);

  for (const route of ntRoutes.values()) {
    // Filter out any trips with no stop_times
    const validTrips = route.trips.filter((t) => t.stops.length > 0);
    if (validTrips.length === 0) continue;

    // For Midttrafik border routes, verify the route actually serves the NT region (avoids e.g. Aarhus route 40)
    if (route.agencyId === MIDTTRAFIK_AGENCY_ID) {
      const ntStopsHit = new Set();
      for (const t of validTrips) {
        for (const st of t.stops) {
          const c = stopCoords.get(st.stopId);
          if (c && c[0] >= 56.55 && c[0] <= 57.76 && c[1] >= 8.15 && c[1] <= 11.20) {
            ntStopsHit.add(st.stopId);
          }
        }
      }
      if (ntStopsHit.size < 2) continue;
    }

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
      ...(meta.notice ? { notice: meta.notice } : {}),
      ...(meta.pdfUrl ? { pdfUrl: meta.pdfUrl } : {}),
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
    const mtKeyword = meta.badge === 'Midttrafik' ? ' midttrafik' : '';

    // Compute daily operating bitmasks across the full GTFS feed window (includes school days, holidays & weekends)
    const activeServiceIdsAll = [...new Set(validTrips.map((t) => t.serviceId))];
    const activeServiceIdsNight = [...new Set(validTrips.filter((t) => t.stops[0] && t.stops[0].mins >= 24 * 60).map((t) => t.serviceId))];

    const runMask = encodeDayBitmaskHex(
      feedDays.map(({ ymd, gtfsWd }) => activeServiceIdsAll.some((sid) => isServiceActiveOnYmd(services.get(sid), ymd, gtfsWd)))
    );
    const nightRunMask =
      meta.category === 'xbus' && hasNightTrips
        ? encodeDayBitmaskHex(
            feedDays.map(({ ymd, gtfsWd }) => activeServiceIdsNight.some((sid) => isServiceActiveOnYmd(services.get(sid), ymd, gtfsWd)))
          )
        : undefined;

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
      runMask,
      ...(nightRunMask ? { nightRunMask } : {}),
      search: `${route.shortName} ${meta.area} ${meta.subtype}${nightKeyword}${teleKeyword}${mtKeyword} ${summary} ${headsigns.join(' ')} ${searchStops}`.toLowerCase(),
    });
  }

  // Tilføj de 6 supplerende NT-ruter fra ntrejse.dk (Teletaxi T1–T4, Trekantsruten 470, SvømV)
  const zeroRunMask = encodeDayBitmaskHex(feedDays.map(() => false));
  for (const sup of SUPPLEMENTAL_NT_ROUTES) {
    const fwdStops = sup.stops.map((s) => s.name);
    const revStops = [...fwdStops].reverse();
    const directions = [
      {
        id: '0',
        label: sup.bidirectional
          ? `${fwdStops[0]} → ${fwdStops[fwdStops.length - 1]}`
          : sup.summary,
        from: fwdStops[0],
        to: fwdStops[fwdStops.length - 1],
        headsign: fwdStops[fwdStops.length - 1],
        stops: fwdStops,
        trips: [],
      },
    ];
    if (sup.bidirectional) {
      directions.push({
        id: '1',
        label: `${revStops[0]} → ${revStops[revStops.length - 1]}`,
        from: revStops[0],
        to: revStops[revStops.length - 1],
        headsign: revStops[revStops.length - 1],
        stops: revStops,
        trips: [],
      });
    }

    const routeData = {
      id: sup.id,
      shortName: sup.shortName,
      category: sup.category,
      categories: sup.categories,
      hasNightTrips: false,
      isTele: Boolean(sup.isTele),
      isSupplemental: true,
      scheduleType: sup.scheduleType,
      area: sup.area,
      subtype: sup.subtype,
      badge: sup.badge,
      summary: sup.summary,
      operatingDays: sup.operatingDays,
      phone: sup.phone || '',
      notice: sup.notice,
      pdfUrl: sup.pdfUrl || null,
      externalLinks: sup.externalLinks || [],
      ...(sup.seasonalTable ? { seasonalTable: sup.seasonalTable } : {}),
      feedStart,
      feedEnd,
      services: {},
      directions,
    };

    fs.writeFileSync(
      path.join(ROUTES_OUT_DIR, `${sup.id}.json`),
      JSON.stringify(routeData),
      'utf8'
    );

    const stopSearch = fwdStops.join(' | ');
    const extraKw =
      sup.scheduleType === 'on_demand'
        ? ' teletaxi telebus bestil flex 99341114'
        : sup.scheduleType === 'seasonal'
          ? ' trekantsruten sommer svanen veterantog hobro handest mariager'
          : ' svømmekørsel skolekørsel ikke offentlig svømmehal vesthimmerland';

    indexRoutes.push({
      id: sup.id,
      shortName: sup.shortName,
      category: sup.category,
      categories: sup.categories,
      hasNightTrips: false,
      isTele: Boolean(sup.isTele),
      isSupplemental: true,
      scheduleType: sup.scheduleType,
      area: sup.area,
      subtype: sup.subtype,
      badge: sup.badge,
      summary: sup.summary,
      tripCount: 0,
      dirCount: directions.length,
      ...(sup.scheduleType === 'seasonal' || sup.scheduleType === 'closed' ? { runMask: zeroRunMask } : {}),
      search: `${sup.shortName} ${sup.area} ${sup.subtype}${extraKw} ${sup.summary} ${stopSearch}`.toLowerCase(),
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

  // Register supplemental route stop coordinates for GPS "Nær mig"
  for (const sup of SUPPLEMENTAL_NT_ROUTES) {
    const rIdx = routeIdToIdx.get(sup.id);
    if (rIdx === undefined) continue;
    for (const st of sup.stops) {
      const lat = Math.round(st.lat * 1e5) / 1e5;
      const lon = Math.round(st.lon * 1e5) / 1e5;
      const key = `${lat},${lon}|${st.name}`;
      let entry = geoMerged.get(key);
      if (!entry) {
        entry = { lat, lon, name: st.name, routeIdxs: new Set() };
        geoMerged.set(key, entry);
      }
      entry.routeIdxs.add(rIdx);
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

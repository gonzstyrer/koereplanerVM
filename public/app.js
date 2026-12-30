const CATEGORY_META = {
  bybus: {
    label: 'Bybus',
    title: 'Bybusser & Plusbus',
    pillClass: 'pill-bybus',
    showAreaChips: true,
    allAreaLabel: 'Alle byer',
  },
  regional: {
    label: 'Regional',
    title: 'Regionalbusser & Regionaltog',
    pillClass: 'pill-regional',
    showAreaChips: true,
    allAreaLabel: 'Alle områder',
  },
  lokal: {
    label: 'Lokal & Telebus',
    title: 'Lokalbusser, Skoleruter & Telebusser',
    pillClass: 'pill-lokal',
    showAreaChips: true,
    allAreaLabel: 'Alle kommuner',
  },
  xbus: {
    label: 'Xbus',
    title: 'Xbus (Ekspresbusser)',
    pillClass: 'pill-xbus',
    showAreaChips: false,
    allAreaLabel: 'Alle',
  },
  natbus: {
    label: 'Natbus',
    title: 'Natbusser (By, Regional & Xbus)',
    pillClass: 'pill-natbus',
    showAreaChips: false,
    allAreaLabel: 'Alle',
  },
};

const CATEGORY_ORDER = ['bybus', 'regional', 'lokal', 'xbus', 'natbus'];
const FAV_STORAGE_KEY = 'nt_koereplaner_favs_v1';
const MAX_SEARCH_SUGGESTIONS = 10;
const NEARBY_RADII = [500, 1000, 2000, 5000, 10000];
const MODAL_GPS_NEARBY_MAX_METERS = 2500;
const MODAL_GPS_CACHE_MS = 60_000;
const MODAL_GPS_SKIP_AUTO_KEY = 'nt_modal_gps_skip_auto_v1';

const state = {
  index: null,
  activeCategory: 'all',
  areaFilter: { bybus: 'all', regional: 'all', lokal: 'all', xbus: 'all', natbus: 'all' },
  onlyRunning: false,
  filterDate: null, // Date object (defaults to today)
  searchQuery: '',
  favorites: new Set(),
  routeCache: new Map(),

  // Search autocomplete state
  suggestionIndex: [],
  visibleSuggestions: [],
  activeSuggestionIdx: -1,
  suggestionsOpen: false,

  // GPS "Nær mig" state
  stopsGeo: null,
  stopsGeoPromise: null,
  nearbyOpen: false,
  nearbyLoading: false,
  nearbyError: '',
  userCoords: null,
  nearbyRadius: 1000,
  nearbyAutoExpandedFrom: null,

  // PWA "Føj til hjemmeskærm" state
  deferredInstallPrompt: null,

  // Modal state
  currentRoute: null,
  currentDirIdx: 0,
  dayMode: 'today', // 'today' | 'weekday' | 'saturday' | 'sunday' | 'custom'
  selectedDate: null, // Date object
  onlyUpcoming: false,
  onlyNight: false,
  stopFilter: '',
  selectedStopIdx: null,
  modalGpsLocating: false,
  modalGpsDenied: false,
  modalGpsNotice: null,
  nearestStopIdx: null,
  nearestStopDist: null,
  didAutoScrollToNearest: false,
};

// DOM references
const els = {
  feedValidity: document.getElementById('feedValidity'),
  installAppBtn: document.getElementById('installAppBtn'),
  installBackdrop: document.getElementById('installBackdrop'),
  installCloseBtn: document.getElementById('installCloseBtn'),
  installModalBody: document.getElementById('installModalBody'),
  ntInfoBackdrop: document.getElementById('ntInfoBackdrop'),
  ntInfoBadge: document.getElementById('ntInfoBadge'),
  ntInfoTitle: document.getElementById('ntInfoTitle'),
  ntInfoSubtitle: document.getElementById('ntInfoSubtitle'),
  ntInfoBody: document.getElementById('ntInfoBody'),
  ntInfoExternalLink: document.getElementById('ntInfoExternalLink'),
  ntInfoCloseBtn: document.getElementById('ntInfoCloseBtn'),
  ntInfoDoneBtn: document.getElementById('ntInfoDoneBtn'),
  searchBox: document.getElementById('searchBox'),
  searchInput: document.getElementById('searchInput'),
  clearSearchBtn: document.getElementById('clearSearchBtn'),
  searchSuggestions: document.getElementById('searchSuggestions'),
  nearMeBtn: document.getElementById('nearMeBtn'),
  nearMeBtnText: document.getElementById('nearMeBtnText'),
  nearbySection: document.getElementById('nearbySection'),
  nearbyTitle: document.getElementById('nearbyTitle'),
  nearbyMeta: document.getElementById('nearbyMeta'),
  nearbyRefreshBtn: document.getElementById('nearbyRefreshBtn'),
  nearbyCloseBtn: document.getElementById('nearbyCloseBtn'),
  nearbyRadiusChips: document.getElementById('nearbyRadiusChips'),
  nearbyStatus: document.getElementById('nearbyStatus'),
  nearbyGrid: document.getElementById('nearbyGrid'),
  catTabs: document.querySelectorAll('.cat-tab[data-category]'),
  onlyRunningBtn: document.getElementById('onlyRunningBtn'),
  onlyRunningBtnText: document.getElementById('onlyRunningBtnText'),
  runningDateWrap: document.getElementById('runningDateWrap'),
  runningDateLabel: document.getElementById('runningDateLabel'),
  runningDateInput: document.getElementById('runningDateInput'),
  runningFilterBanner: document.getElementById('runningFilterBanner'),
  favoritesSection: document.getElementById('favoritesSection'),
  favoritesGrid: document.getElementById('favoritesGrid'),
  favCount: document.getElementById('favCount'),
  sectionsContainer: document.getElementById('sectionsContainer'),
  emptySearch: document.getElementById('emptySearch'),
  resetFiltersBtn: document.getElementById('resetFiltersBtn'),

  modalBackdrop: document.getElementById('modalBackdrop'),
  timetableModal: document.getElementById('timetableModal'),
  modalRouteBadge: document.getElementById('modalRouteBadge'),
  modalRouteTitle: document.getElementById('modalRouteTitle'),
  modalSubtypeBadge: document.getElementById('modalSubtypeBadge'),
  modalRouteSubtitle: document.getElementById('modalRouteSubtitle'),
  modalGpsBtn: document.getElementById('modalGpsBtn'),
  modalFavBtn: document.getElementById('modalFavBtn'),
  modalPrintBtn: document.getElementById('modalPrintBtn'),
  modalCloseBtn: document.getElementById('modalCloseBtn'),
  directionSwitch: document.getElementById('directionSwitch'),
  controlsRow: document.querySelector('.controls-row'),
  dayPills: document.querySelectorAll('.day-pill'),
  datePickerBtn: document.getElementById('datePickerBtn'),
  datePickerLabel: document.getElementById('datePickerLabel'),
  modalDateInput: document.getElementById('modalDateInput'),
  nightToggleWrap: document.getElementById('nightToggleWrap'),
  onlyNightChk: document.getElementById('onlyNightChk'),
  upcomingToggleWrap: document.getElementById('upcomingToggleWrap'),
  onlyUpcomingChk: document.getElementById('onlyUpcomingChk'),
  stopFilterInput: document.getElementById('stopFilterInput'),
  modalOperatorBar: document.getElementById('modalOperatorBar'),
  modalNotice: document.getElementById('modalNotice'),
  gpsStatusBar: document.getElementById('gpsStatusBar'),
  selectedStopBar: document.getElementById('selectedStopBar'),
  modalTopScrollbar: document.getElementById('modalTopScrollbar'),
  modalTopScrollbarInner: document.getElementById('modalTopScrollbarInner'),
  modalBody: document.getElementById('modalBody'),
  modalDateInfo: document.getElementById('modalDateInfo'),
};

/* ---------- Date & GTFS Calendar Helpers ---------- */

function toYYYYMMDD(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

function toInputDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseYYYYMMDD(str) {
  const y = Number(str.slice(0, 4));
  const m = Number(str.slice(4, 6)) - 1;
  const d = Number(str.slice(6, 8));
  return new Date(y, m, d, 12, 0, 0);
}

function parseInputDate(str) {
  const [y, m, d] = str.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0);
}

function formatDateDa(date) {
  return date.toLocaleDateString('da-DK', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function formatShortDateDa(yyyymmdd) {
  const d = parseYYYYMMDD(yyyymmdd);
  return d.toLocaleDateString('da-DK', { day: 'numeric', month: 'short', year: 'numeric' });
}

function isSameCalendarDay(a, b) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function getTodayNoon() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0);
}

function getFeedDayOffset(date, feedStart) {
  if (!date || !feedStart) return -1;
  const startUtc = Date.UTC(
    Number(feedStart.slice(0, 4)),
    Number(feedStart.slice(4, 6)) - 1,
    Number(feedStart.slice(6, 8))
  );
  const targetUtc = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.round((targetUtc - startUtc) / 86400000);
}

function isBitSetInHexMask(hexMask, dayIdx) {
  if (!hexMask || dayIdx < 0) return true;
  const charIdx = Math.floor(dayIdx / 4);
  if (charIdx >= hexMask.length) return true;
  const nibble = parseInt(hexMask[charIdx], 16);
  if (Number.isNaN(nibble)) return true;
  return (nibble & (1 << (dayIdx % 4))) !== 0;
}

function isFilterDateInFeedWindow() {
  if (!state.index || !state.filterDate) return false;
  const ymd = toYYYYMMDD(state.filterDate);
  return ymd >= state.index.feedStart && ymd <= state.index.feedEnd;
}

function routeRunsOnFilterDate(route, cat = null) {
  if (!state.onlyRunning || !state.index || !state.filterDate) return true;
  if (!isFilterDateInFeedWindow()) return true;
  const dayIdx = getFeedDayOffset(state.filterDate, state.index.feedStart);
  if (cat === 'natbus' && route.nightRunMask) {
    return isBitSetInHexMask(route.nightRunMask, dayIdx);
  }
  return isBitSetInHexMask(route.runMask, dayIdx);
}

function syncRunningFilterUI(matchingTotal = null, allTotal = null) {
  if (!els.onlyRunningBtn) return;
  const today = getTodayNoon();
  const date = state.filterDate || today;
  const isToday = isSameCalendarDay(date, today);
  const shortDate = date.toLocaleDateString('da-DK', { weekday: 'short', day: 'numeric', month: 'short' });

  els.onlyRunningBtn.classList.toggle('active', state.onlyRunning);
  els.onlyRunningBtn.setAttribute('aria-pressed', String(state.onlyRunning));
  els.onlyRunningBtnText.textContent = !state.onlyRunning || isToday ? 'Kører i dag' : `Kører ${shortDate}`;

  if (els.runningDateWrap) {
    els.runningDateWrap.hidden = !state.onlyRunning;
    if (els.runningDateLabel) {
      els.runningDateLabel.textContent = isToday ? 'Skift dag' : shortDate;
    }
    if (els.runningDateInput) {
      els.runningDateInput.value = toInputDate(date);
    }
  }

  if (!els.runningFilterBanner) return;
  if (!state.onlyRunning || !state.index) {
    els.runningFilterBanner.hidden = true;
    return;
  }

  els.runningFilterBanner.hidden = false;
  const inWindow = isFilterDateInFeedWindow();
  els.runningFilterBanner.classList.toggle('is-warn', !inWindow);
  els.runningFilterBanner.innerHTML = '';

  const text = document.createElement('span');
  if (!inWindow) {
    text.textContent = `Datoen ${formatDateDa(date)} ligger uden for GTFS-perioden (${formatShortDateDa(
      state.index.feedStart
    )} – ${formatShortDateDa(state.index.feedEnd)}), så alle linjer vises.`;
  } else {
    const shown = matchingTotal ?? 0;
    const total = allTotal ?? state.index.routes.length;
    const hidden = Math.max(0, total - shown);
    text.textContent = `Viser kun linjer der kører ${formatDateDa(date)} (${shown} af ${total} linjer · ${hidden} kører ikke)`;
  }
  els.runningFilterBanner.appendChild(text);

  const actions = document.createElement('div');
  actions.className = 'running-banner-actions';

  if (!isToday) {
    const todayBtn = document.createElement('button');
    todayBtn.type = 'button';
    todayBtn.className = 'running-banner-btn';
    todayBtn.textContent = 'I dag';
    todayBtn.addEventListener('click', () => {
      state.filterDate = getTodayNoon();
      renderOverview();
      if (state.nearbyOpen) renderNearbySection();
    });
    actions.appendChild(todayBtn);
  }

  const showAllBtn = document.createElement('button');
  showAllBtn.type = 'button';
  showAllBtn.className = 'running-banner-btn';
  showAllBtn.textContent = 'Vis alle';
  showAllBtn.addEventListener('click', () => {
    state.onlyRunning = false;
    renderOverview();
    if (state.nearbyOpen) renderNearbySection();
  });
  actions.appendChild(showAllBtn);

  els.runningFilterBanner.appendChild(actions);
}

function getGtfsWeekdayIndex(date) {
  // JS: 0=Sun, 1=Mon..6=Sat -> GTFS: 0=Mon..5=Sat, 6=Sun
  const jsDay = date.getDay();
  return jsDay === 0 ? 6 : jsDay - 1;
}

function isServiceActiveOnDate(service, date) {
  if (!service) return false;
  const ymd = toYYYYMMDD(date);
  if (service.rem && service.rem.includes(ymd)) return false;
  if (service.add && service.add.includes(ymd)) return true;
  if (ymd < service.start || ymd > service.end) return false;
  return service.days[getGtfsWeekdayIndex(date)] === 1;
}

function countTripsOnDate(route, dirIdx, date) {
  const dir = route.directions[dirIdx];
  if (!dir) return 0;
  let count = 0;
  for (const trip of dir.trips) {
    if (isServiceActiveOnDate(route.services[trip.s], date)) count++;
  }
  return count;
}

function clampToFeedWindow(date, feedStart, feedEnd) {
  const start = parseYYYYMMDD(feedStart);
  const end = parseYYYYMMDD(feedEnd);
  if (date < start) return start;
  if (date > end) return end;
  return date;
}

/**
 * Find the best representative date for 'weekday', 'saturday', or 'sunday'
 * relative to today (preferring the next matching day inside the feed window
 * that actually has departures on the current route).
 */
function resolveDayModeDate(mode, route, dirIdx) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0);

  if (mode === 'today') {
    return today;
  }

  const base = clampToFeedWindow(today, route.feedStart, route.feedEnd);
  const targetMatches = (d) => {
    const wd = getGtfsWeekdayIndex(d);
    if (mode === 'weekday') return wd >= 0 && wd <= 4;
    if (mode === 'saturday') return wd === 5;
    if (mode === 'sunday') return wd === 6;
    return false;
  };

  // Search up to 35 days ahead for the matching day with the highest trip count (avoids holiday anomalies)
  let bestDate = null;
  let bestCount = -1;
  const endLimit = parseYYYYMMDD(route.feedEnd);

  for (let offset = 0; offset <= 35; offset++) {
    const candidate = new Date(base.getFullYear(), base.getMonth(), base.getDate() + offset, 12, 0, 0);
    if (candidate > endLimit) break;
    if (!targetMatches(candidate)) continue;
    const cnt = countTripsOnDate(route, dirIdx, candidate);
    if (cnt > bestCount) {
      bestCount = cnt;
      bestDate = candidate;
      // If we found a strong representative date within the first 7 days, keep checking one more week just in case of holiday week
      if (offset >= 14 && bestCount > 0) break;
    }
  }

  // Fallback backward if near end of feed
  if (!bestDate) {
    const startLimit = parseYYYYMMDD(route.feedStart);
    for (let offset = 1; offset <= 14; offset++) {
      const candidate = new Date(base.getFullYear(), base.getMonth(), base.getDate() - offset, 12, 0, 0);
      if (candidate < startLimit) break;
      if (targetMatches(candidate)) return candidate;
    }
  }

  return bestDate || base;
}

function displayTime(hhmm) {
  if (!hhmm) return '–';
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  if (h >= 24) {
    return `${String(h - 24).padStart(2, '0')}:${mStr}`;
  }
  return hhmm;
}

function timeToMinutes(hhmm) {
  if (!hhmm) return -1;
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

/* ---------- Favorites ---------- */

function loadFavorites() {
  try {
    const raw = localStorage.getItem(FAV_STORAGE_KEY);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) state.favorites = new Set(arr);
    }
  } catch {
    // ignore storage errors
  }
}

function saveFavorites() {
  try {
    localStorage.setItem(FAV_STORAGE_KEY, JSON.stringify([...state.favorites]));
  } catch {
    // ignore storage errors
  }
}

function toggleFavorite(routeId) {
  if (state.favorites.has(routeId)) {
    state.favorites.delete(routeId);
  } else {
    state.favorites.add(routeId);
  }
  saveFavorites();
  renderOverview();
  if (state.nearbyOpen && state.userCoords) {
    renderNearbySection();
  }
  if (state.currentRoute && state.currentRoute.id === routeId) {
    updateModalFavButton();
  }
}

/* ---------- Route Button Rendering ---------- */

function getBadgeClass(route) {
  if (route.subtype === 'Plusbus') return 'cat-plusbus';
  if (route.isTele || route.badge === 'Telebus' || route.badge === 'Teletaxi' || route.badge === 'Flex') {
    return 'cat-telebus';
  }
  return `cat-${route.category}`;
}

function getTagClass(badge) {
  if (!badge) return '';
  const b = badge.toLowerCase();
  if (b === 'plusbus') return 'tag-plusbus';
  if (b === 'tog') return 'tag-tog';
  if (b === 'færge') return 'tag-faerge';
  if (b === 'natbus') return 'tag-natbus';
  if (b === 'xbus · nat') return 'tag-xbus-nat';
  if (b === 'telebus' || b === 'teletaxi' || b === 'bestil' || b === 'flex') return 'tag-tele';
  if (b === 'sommer') return 'tag-sommer';
  if (b === 'ikke offentlig') return 'tag-private';
  if (b === 'midttrafik') return 'tag-midt';
  return '';
}

function routeMatchesCategory(route, cat) {
  if (Array.isArray(route.categories)) {
    return route.categories.includes(cat);
  }
  return route.category === cat;
}

function isNightTrip(trip) {
  return trip.m >= 24 * 60;
}

function createRouteButton(route, sectionCat = null, nearbyInfo = null) {
  const isFav = state.favorites.has(route.id);
  const inNatbusAsXbus = sectionCat === 'natbus' && route.category === 'xbus';
  const btn = document.createElement('div');
  btn.className = 'route-btn';
  btn.dataset.cat = inNatbusAsXbus ? 'natbus' : route.category;
  btn.dataset.routeId = route.id;
  btn.setAttribute('role', 'button');
  btn.setAttribute('tabindex', '0');
  btn.setAttribute('aria-label', `Linje ${route.shortName}, ${route.area}, ${route.summary}`);

  const top = document.createElement('div');
  top.className = 'route-btn-top';

  const numGroup = document.createElement('div');
  numGroup.className = 'route-num-group';

  const numEl = document.createElement('span');
  numEl.className = `route-num ${getBadgeClass(route)}`;
  numEl.textContent = route.shortName;
  numGroup.appendChild(numEl);

  const displayBadge = inNatbusAsXbus ? 'Xbus · Nat' : route.badge;
  if (displayBadge) {
    const tagEl = document.createElement('span');
    tagEl.className = `route-tag ${getTagClass(displayBadge)}`;
    tagEl.textContent = displayBadge;
    numGroup.appendChild(tagEl);
  } else if (route.category === 'bybus' && route.area) {
    const cityTag = document.createElement('span');
    cityTag.className = 'route-tag';
    cityTag.textContent = route.area;
    numGroup.appendChild(cityTag);
  }

  const favBtn = document.createElement('button');
  favBtn.type = 'button';
  favBtn.className = `fav-toggle ${isFav ? 'is-fav' : ''}`;
  favBtn.textContent = isFav ? '★' : '☆';
  favBtn.title = isFav ? 'Fjern fra favoritter' : 'Gem som favorit';
  favBtn.setAttribute('aria-label', favBtn.title);
  favBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleFavorite(route.id);
  });

  top.appendChild(numGroup);
  top.appendChild(favBtn);

  const summary = document.createElement('div');
  summary.className = 'route-summary';
  summary.textContent = route.summary || route.area;

  btn.appendChild(top);
  btn.appendChild(summary);

  if (nearbyInfo) {
    const distLine = document.createElement('div');
    distLine.className = 'route-distance-line';
    distLine.title = `Nærmeste stoppested: ${nearbyInfo.stopName} (${formatDistanceDa(nearbyInfo.distance)})`;
    distLine.innerHTML = `<span class="route-distance-stop">📍 ${escapeHtml(nearbyInfo.stopName)}</span><span class="route-distance-badge">${escapeHtml(formatDistanceDa(nearbyInfo.distance))}</span>`;
    btn.appendChild(distLine);
  } else if (route.category === 'lokal' || route.category === 'regional' || route.category === 'natbus' || inNatbusAsXbus) {
    const areaLine = document.createElement('div');
    areaLine.className = 'route-area-line';
    areaLine.textContent = inNatbusAsXbus ? 'Natkørsel (fre/lør nat)' : route.area;
    btn.appendChild(areaLine);
  }

  const open = () =>
    openRouteModal(route.id, true, {
      onlyNight: inNatbusAsXbus,
      nearestStopName: nearbyInfo ? nearbyInfo.stopName : null,
    });
  btn.addEventListener('click', open);
  btn.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      open();
    }
  });

  return btn;
}

function matchesSearch(route, query) {
  if (!query) return true;
  const tokens = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return tokens.every((tok) => route.search.includes(tok));
}

/* ---------- Search Suggestions (Autocomplete) ---------- */

const DANISH_LOWER_WORDS = new Set(['i', 'og', 'ved', 'på', 'fra', 'til', 'af', 'for', 'via', 'over', 'under', 'mod']);
const UPPER_ACRONYMS = new Set(['aau', 'euc', 'heg', 'fgu', 'nt', 'ikea', 'techcollege', 'ucn', 'sfo', 'vuc']);

function formatDanishLabel(str) {
  if (!str) return '';
  return str
    .split(/(\s+|-|\/)/)
    .map((part, idx) => {
      if (!part || /^[\s/-]+$/.test(part)) return part;
      const lower = part.toLowerCase();
      if (UPPER_ACRONYMS.has(lower)) return lower.toUpperCase();
      if (idx > 0 && DANISH_LOWER_WORDS.has(lower)) return lower;
      // Handle dotted abbreviations like "h.c.", "gl.", "nr.", "st.", "l.p."
      if (lower.includes('.')) {
        return lower
          .split('.')
          .map((seg) => (seg ? seg[0].toUpperCase() + seg.slice(1) : ''))
          .join('.');
      }
      return lower[0].toUpperCase() + lower.slice(1);
    })
    .join('');
}

function buildSearchSuggestionIndex(routes) {
  const canonicalLabels = new Map();
  const placeMap = new Map();
  const operatorMap = new Map();
  const stopMap = new Map();

  // Preserve proper casing from areas, operators, and route summaries
  for (const r of routes) {
    if (r.area) canonicalLabels.set(r.area.toLowerCase(), r.area);
    if (Array.isArray(r.operators)) {
      for (const op of r.operators) {
        if (op) canonicalLabels.set(op.toLowerCase(), op);
      }
    }
    if (r.summary) {
      for (const seg of r.summary.split(/\s+[–-]\s+|\s+via\s+/i)) {
        const clean = seg.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
        if (clean.length >= 3) {
          canonicalLabels.set(clean.toLowerCase(), clean);
        }
        const m = seg.match(/\(([^)]+)\)/);
        if (m && m[1].includes('/')) {
          const town = m[1].split('/').pop().trim();
          if (town.length >= 3) canonicalLabels.set(town.toLowerCase(), town);
        }
      }
    }
  }

  const getPrettyLabel = (key) => canonicalLabels.get(key) || formatDanishLabel(key);

  const registerItem = (map, rawKey, routeId) => {
    const key = rawKey.trim().toLowerCase();
    if (key.length < 3) return;
    let entry = map.get(key);
    if (!entry) {
      entry = { key, routeIds: new Set() };
      map.set(key, entry);
    }
    entry.routeIds.add(routeId);
  };

  const skipAreaAsPlace = new Set(['ekspresbus', 'nordjyske jernbaner', 'nordjylland']);
  const badTownPattern = /^\d|område|komm|bus|vejarbejd|nordjylland|barfr|fr\.havn|aalbog|huttel|sørens|vej$|gade$|allé$|alle$|plads$|st\.?$|skole$|kirke$|torv$/;

  for (const r of routes) {
    // Official route areas
    if (r.area && !skipAreaAsPlace.has(r.area.toLowerCase())) {
      registerItem(placeMap, r.area, r.id);
    }

    // Operators
    if (Array.isArray(r.operators)) {
      for (const op of r.operators) {
        if (op) registerItem(operatorMap, op, r.id);
      }
    }

    // Summary endpoints as stops
    if (r.summary) {
      for (const seg of r.summary.split(/\s+[–-]\s+|\s+via\s+/i)) {
        const clean = seg.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
        if (clean.length >= 3) {
          registerItem(stopMap, clean, r.id);
        }
      }
    }

    // Inner pipe-delimited stops + town names from "(Street / Town)"
    const parts = r.search.split(' | ');
    for (let i = 1; i < parts.length - 1; i++) {
      const part = parts[i].trim();
      const parenMatch = part.match(/\(([^)]+)\)/);
      if (parenMatch && parenMatch[1].includes('/')) {
        const town = parenMatch[1].split('/').pop().trim();
        if (town.length >= 3 && !badTownPattern.test(town)) {
          registerItem(placeMap, town, r.id);
        }
      }
      const cleanStop = part.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
      if (cleanStop.length >= 3 && !/^\d+$/.test(cleanStop)) {
        registerItem(stopMap, cleanStop, r.id);
      }
    }
  }

  const items = [];
  const usedKeys = new Set();

  // 1. Places (cities / areas / municipalities)
  for (const [key, entry] of placeMap.entries()) {
    const label = getPrettyLabel(key);
    const matchCount = routes.filter((r) => matchesSearch(r, key)).length;
    if (matchCount === 0) continue;
    // Keep official areas even with 1 route, and extracted towns with >= 2 routes or >= 2 stop mentions
    if (entry.routeIds.size >= 1) {
      usedKeys.add(key);
      items.push({
        type: 'place',
        typeLabel: 'By / Område',
        key,
        label,
        words: key.split(/[\s/-]+/).filter(Boolean),
        count: matchCount,
      });
    }
  }

  // 2. Operators
  for (const [key, entry] of operatorMap.entries()) {
    if (usedKeys.has(key)) continue;
    const label = getPrettyLabel(key);
    const matchCount = routes.filter((r) => matchesSearch(r, key)).length || entry.routeIds.size;
    usedKeys.add(key);
    items.push({
      type: 'operator',
      typeLabel: 'Vognmand',
      key,
      label,
      words: key.split(/[\s/-]+/).filter(Boolean),
      count: matchCount,
    });
  }

  // 3. Stops
  for (const [key, entry] of stopMap.entries()) {
    if (usedKeys.has(key)) continue;
    const label = getPrettyLabel(key);
    usedKeys.add(key);
    items.push({
      type: 'stop',
      typeLabel: 'Stoppested',
      key,
      label,
      words: key.split(/[\s/-]+/).filter(Boolean),
      count: entry.routeIds.size,
    });
  }

  state.suggestionIndex = items;
}

function scoreTextSuggestion(item, q, tokens) {
  const key = item.key;
  let score = 0;

  if (tokens.length === 1) {
    const tok = tokens[0];
    if (key === tok) {
      score = 1000;
    } else if (key.startsWith(tok)) {
      score = 720;
    } else if (item.words.some((w) => w.startsWith(tok))) {
      score = 520;
    } else if (key.includes(tok)) {
      score = 260;
    } else {
      return 0;
    }
  } else {
    if (!tokens.every((tok) => key.includes(tok))) return 0;
    score = key.startsWith(tokens[0]) ? 760 : 540;
  }

  if (item.type === 'place') score += 130;
  else if (item.type === 'operator') score += 120;
  else score += 35;

  // Popular hubs/cities rank higher
  score += Math.min(85, Math.log2(item.count + 1) * 19);
  return score;
}

function scoreRouteSuggestion(route, q, tokens) {
  const sn = route.shortName.toLowerCase();
  const area = (route.area || '').toLowerCase();
  const summary = (route.summary || '').toLowerCase();
  const subtype = (route.subtype || '').toLowerCase();

  if (tokens.length === 1) {
    const tok = tokens[0];
    if (sn === tok) return 1100 + (area === 'aalborg' ? 20 : 0) + (state.favorites.has(route.id) ? 30 : 0);
    if (sn.startsWith(tok)) return 860 - Math.min(40, sn.length * 4) + (area === 'aalborg' ? 15 : 0);
    if (sn.includes(tok)) return 520;
    if (subtype.startsWith(tok)) return 460;
    if (summary.includes(tok)) return 360 + (summary.startsWith(tok) ? 80 : 0);
    if (area.startsWith(tok)) return 300;
    return 0;
  }

  if (!matchesSearch(route, q)) return 0;
  let score = 500;
  if (sn === tokens[0]) score += 450;
  else if (sn.startsWith(tokens[0])) score += 280;
  if (tokens.some((t) => area.startsWith(t))) score += 140;
  if (tokens.some((t) => summary.includes(t))) score += 100;
  if (state.favorites.has(route.id)) score += 30;
  return score;
}

function getSearchSuggestions(rawQuery) {
  if (!state.index) return [];
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];

  const tokens = q.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];

  const isRouteCodeQuery = tokens.length === 1 && /^\d/.test(tokens[0]);

  // Score routes
  const scoredRoutes = [];
  for (const route of state.index.routes) {
    if (!routeRunsOnFilterDate(route)) continue;
    const s = scoreRouteSuggestion(route, q, tokens);
    if (s > 0) {
      scoredRoutes.push({
        type: 'route',
        score: s,
        route,
        label: route.summary || route.area || `Linje ${route.shortName}`,
      });
    }
  }
  scoredRoutes.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const cmp = a.route.shortName.localeCompare(b.route.shortName, 'da', { numeric: true });
    if (cmp !== 0) return cmp;
    if (a.route.area === 'Aalborg' && b.route.area !== 'Aalborg') return -1;
    if (b.route.area === 'Aalborg' && a.route.area !== 'Aalborg') return 1;
    return a.route.area.localeCompare(b.route.area, 'da');
  });

  if (isRouteCodeQuery) {
    return scoredRoutes.slice(0, MAX_SEARCH_SUGGESTIONS);
  }

  // Score text entities (places, operators, stops)
  const scoredText = [];
  for (const item of state.suggestionIndex) {
    const s = scoreTextSuggestion(item, q, tokens);
    if (s > 0) {
      scoredText.push({ ...item, score: s });
    }
  }
  scoredText.sort((a, b) => b.score - a.score || b.count - a.count || a.label.localeCompare(b.label, 'da'));

  // Multi-token queries (e.g. "2 aal", "aalborg hobro"): show matching text + direct matching routes
  if (tokens.length > 1) {
    const textCap = Math.min(4, scoredText.length);
    const topText = scoredText.slice(0, textCap);
    const topRoutes = scoredRoutes.slice(0, MAX_SEARCH_SUGGESTIONS - topText.length);
    return [...topText, ...topRoutes].slice(0, MAX_SEARCH_SUGGESTIONS);
  }

  // Single text token: prioritize places/operators/stops, plus up to 3 strongly matching direct routes
  const strongRoutes = scoredRoutes.filter((r) => r.score >= 360);
  const routeTarget = Math.min(3, strongRoutes.length);
  const textTarget = Math.min(MAX_SEARCH_SUGGESTIONS - routeTarget, scoredText.length);
  const pickedText = scoredText.slice(0, textTarget);
  const remaining = MAX_SEARCH_SUGGESTIONS - pickedText.length;
  const pickedRoutes = strongRoutes.slice(0, remaining);

  const combined = [...pickedText, ...pickedRoutes];
  if (combined.length < MAX_SEARCH_SUGGESTIONS) {
    const extraText = scoredText.slice(textTarget, textTarget + (MAX_SEARCH_SUGGESTIONS - combined.length));
    combined.push(...extraText);
  }
  return combined.slice(0, MAX_SEARCH_SUGGESTIONS);
}

function highlightMatch(text, query) {
  const safe = String(text || '');
  const tokens = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length > 0)
    .sort((a, b) => b.length - a.length);

  if (tokens.length === 0) return escapeHtml(safe);

  const escapedRegex = tokens
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|');
  const re = new RegExp(`(${escapedRegex})`, 'gi');

  let result = '';
  let lastIdx = 0;
  let match;
  while ((match = re.exec(safe)) !== null) {
    if (match.index > lastIdx) {
      result += escapeHtml(safe.slice(lastIdx, match.index));
    }
    result += `<mark>${escapeHtml(match[0])}</mark>`;
    lastIdx = match.index + match[0].length;
    if (match[0].length === 0) break;
  }
  if (lastIdx < safe.length) {
    result += escapeHtml(safe.slice(lastIdx));
  }
  return result;
}

function closeSearchSuggestions() {
  state.suggestionsOpen = false;
  state.activeSuggestionIdx = -1;
  state.visibleSuggestions = [];
  els.searchSuggestions.hidden = true;
  els.searchSuggestions.innerHTML = '';
  els.searchInput.setAttribute('aria-expanded', 'false');
  els.searchInput.removeAttribute('aria-activedescendant');
}

function updateActiveSuggestionHighlight() {
  const items = els.searchSuggestions.querySelectorAll('.suggestion-item');
  items.forEach((el, idx) => {
    const isActive = idx === state.activeSuggestionIdx;
    el.classList.toggle('is-active', isActive);
    el.setAttribute('aria-selected', String(isActive));
    if (isActive) {
      els.searchInput.setAttribute('aria-activedescendant', el.id);
      el.scrollIntoView({ block: 'nearest' });
    }
  });
  if (state.activeSuggestionIdx < 0) {
    els.searchInput.removeAttribute('aria-activedescendant');
  }
}

function selectSearchSuggestion(item) {
  if (!item) return;
  closeSearchSuggestions();

  if (item.type === 'route') {
    openRouteModal(item.route.id, true);
    return;
  }

  state.searchQuery = item.label;
  els.searchInput.value = item.label;
  els.clearSearchBtn.hidden = false;

  // Ensure the selected suggestion actually shows results even if a narrow category tab was active
  if (state.activeCategory !== 'all' && state.index) {
    const hasMatchInActiveCat = state.index.routes.some(
      (r) => routeMatchesCategory(r, state.activeCategory) && matchesSearch(r, state.searchQuery)
    );
    if (!hasMatchInActiveCat) {
      state.activeCategory = 'all';
      els.catTabs.forEach((t) => t.classList.toggle('active', t.dataset.category === 'all'));
    }
  }

  renderOverview();
}

function renderSearchSuggestions() {
  const q = state.searchQuery.trim();
  if (!q) {
    closeSearchSuggestions();
    return;
  }

  const list = getSearchSuggestions(q);
  if (list.length === 0) {
    closeSearchSuggestions();
    return;
  }

  state.visibleSuggestions = list;
  state.activeSuggestionIdx = -1;
  state.suggestionsOpen = true;
  els.searchSuggestions.innerHTML = '';

  list.forEach((item, idx) => {
    const li = document.createElement('li');
    li.id = `search-suggestion-${idx}`;
    li.className = `suggestion-item suggestion-type-${item.type}`;
    li.setAttribute('role', 'option');
    li.setAttribute('aria-selected', 'false');

    if (item.type === 'route') {
      const r = item.route;
      const catLabel = CATEGORY_META[r.category]?.label || r.category;
      const subMeta = r.area && r.area !== 'Ekspresbus' ? `${r.area} · ${r.subtype || catLabel}` : (r.subtype || catLabel);

      li.innerHTML = `
        <span class="suggestion-route-badge ${getBadgeClass(r)}">${highlightMatch(r.shortName, q)}</span>
        <span class="suggestion-main">
          <span class="suggestion-label">${highlightMatch(r.summary || `Linje ${r.shortName}`, q)}</span>
          <span class="suggestion-sub">${escapeHtml(subMeta)}</span>
        </span>
        <span class="suggestion-action" aria-hidden="true">Åbn →</span>
      `;
    } else {
      const iconMap = {
        place: '📍',
        operator: '🚌',
        stop: '🚏',
      };
      const countText = `${item.count} ${item.count === 1 ? 'linje' : 'linjer'}`;
      li.innerHTML = `
        <span class="suggestion-icon" aria-hidden="true">${iconMap[item.type] || '🔎'}</span>
        <span class="suggestion-main">
          <span class="suggestion-label">${highlightMatch(item.label, q)}</span>
          <span class="suggestion-sub">${escapeHtml(item.typeLabel)}</span>
        </span>
        <span class="suggestion-count">${escapeHtml(countText)}</span>
      `;
    }

    li.addEventListener('mouseenter', () => {
      state.activeSuggestionIdx = idx;
      updateActiveSuggestionHighlight();
    });

    // Prevent blur before click on desktop while allowing touch scroll on mobile
    li.addEventListener('mousedown', (e) => {
      e.preventDefault();
    });

    li.addEventListener('click', () => {
      selectSearchSuggestion(item);
    });

    els.searchSuggestions.appendChild(li);
  });

  els.searchSuggestions.hidden = false;
  els.searchInput.setAttribute('aria-expanded', 'true');
}

function renderOverview() {
  if (!state.index) return;
  const routes = state.index.routes;
  const q = state.searchQuery.trim();

  // Filter by search first, then by "Kører i dag" operating calendar if active
  const searchMatched = routes.filter((r) => matchesSearch(r, q));
  const runningMatched = searchMatched.filter((r) => routeRunsOnFilterDate(r));

  syncRunningFilterUI(runningMatched.length, searchMatched.length);

  document.getElementById('count-all').textContent = runningMatched.length;
  for (const cat of CATEGORY_ORDER) {
    document.getElementById(`count-${cat}`).textContent = searchMatched.filter(
      (r) => routeMatchesCategory(r, cat) && routeRunsOnFilterDate(r, cat)
    ).length;
  }

  // Favorites section (shown when there are favorites matching search + active day filter)
  const favRoutes = runningMatched.filter((r) => state.favorites.has(r.id));
  if (favRoutes.length > 0 && state.activeCategory === 'all') {
    els.favoritesSection.hidden = false;
    els.favCount.textContent = `${favRoutes.length} ${favRoutes.length === 1 ? 'linje' : 'linjer'}`;
    els.favoritesGrid.innerHTML = '';
    for (const r of favRoutes) {
      els.favoritesGrid.appendChild(createRouteButton(r));
    }
  } else {
    els.favoritesSection.hidden = true;
  }

  // Category sections
  els.sectionsContainer.innerHTML = '';
  const visibleCategories = state.activeCategory === 'all' ? CATEGORY_ORDER : [state.activeCategory];
  let totalRendered = 0;

  for (const cat of visibleCategories) {
    const catRoutesAll = searchMatched.filter((r) => routeMatchesCategory(r, cat) && routeRunsOnFilterDate(r, cat));
    if (catRoutesAll.length === 0) continue;

    const meta = CATEGORY_META[cat];
    const section = document.createElement('section');
    section.className = 'route-section';
    section.id = `section-${cat}`;

    // Header
    const header = document.createElement('div');
    header.className = 'section-header';

    const titleGroup = document.createElement('div');
    titleGroup.className = 'section-title-group';

    const pill = document.createElement('span');
    pill.className = `section-pill ${meta.pillClass}`;
    pill.textContent = meta.label;

    const h2 = document.createElement('h2');
    h2.textContent = meta.title;

    titleGroup.appendChild(pill);
    titleGroup.appendChild(h2);

    // Optional area sub-filter chips
    const areas = [...new Set(catRoutesAll.map((r) => r.area).filter(Boolean))].sort((a, b) => {
      if (a === 'Aalborg') return -1;
      if (b === 'Aalborg') return 1;
      return a.localeCompare(b, 'da');
    });

    let selectedArea = state.areaFilter[cat] || 'all';
    if (selectedArea !== 'all' && !areas.includes(selectedArea)) {
      selectedArea = 'all';
    }

    const filteredCatRoutes =
      selectedArea === 'all' ? catRoutesAll : catRoutesAll.filter((r) => r.area === selectedArea);

    const metaCount = document.createElement('span');
    metaCount.className = 'section-meta';
    metaCount.textContent = `${filteredCatRoutes.length} ${filteredCatRoutes.length === 1 ? 'linje' : 'linjer'}`;

    header.appendChild(titleGroup);
    header.appendChild(metaCount);
    section.appendChild(header);

    if (meta.showAreaChips && areas.length > 1) {
      const chipRow = document.createElement('div');
      chipRow.className = 'area-chips';

      const makeChip = (label, value) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = `area-chip ${selectedArea === value ? 'active' : ''}`;
        chip.textContent = label;
        chip.addEventListener('click', () => {
          state.areaFilter[cat] = value;
          renderOverview();
        });
        return chip;
      };

      chipRow.appendChild(makeChip(`${meta.allAreaLabel} (${catRoutesAll.length})`, 'all'));
      for (const area of areas) {
        const cnt = catRoutesAll.filter((r) => r.area === area).length;
        chipRow.appendChild(makeChip(`${area} (${cnt})`, area));
      }
      section.appendChild(chipRow);
    }

    const grid = document.createElement('div');
    grid.className = 'route-grid';
    for (const r of filteredCatRoutes) {
      grid.appendChild(createRouteButton(r, cat));
    }

    section.appendChild(grid);
    els.sectionsContainer.appendChild(section);
    totalRendered += filteredCatRoutes.length;
  }

  els.emptySearch.hidden = totalRendered > 0;
}

/* ---------- GPS "Nær mig" ---------- */

function distanceMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatDistanceDa(meters) {
  if (meters < 1000) {
    const rounded = Math.max(10, Math.round(meters / 10) * 10);
    return `${rounded} m`;
  }
  if (meters < 10000) {
    return `${(meters / 1000).toFixed(1).replace('.', ',')} km`;
  }
  return `${Math.round(meters / 1000)} km`;
}

function formatRadiusLabel(meters) {
  return meters < 1000 ? `${meters} m` : `${meters / 1000} km`;
}

async function loadStopsGeo() {
  if (state.stopsGeo) return state.stopsGeo;
  if (!state.stopsGeoPromise) {
    const ver = state.index?.generatedAt ? `?v=${encodeURIComponent(state.index.generatedAt)}` : '';
    state.stopsGeoPromise = fetch(`data/stops-geo.json${ver}`, { cache: 'no-cache' })
      .then((res) => {
        if (!res.ok) throw new Error(`Kunne ikke hente stoppesteds-koordinater (HTTP ${res.status})`);
        return res.json();
      })
      .then((data) => {
        state.stopsGeo = data;
        return data;
      })
      .catch((err) => {
        state.stopsGeoPromise = null;
        throw err;
      });
  }
  return state.stopsGeoPromise;
}

function computeNearbyRoutes(lat, lon, radiusMeters) {
  if (!state.stopsGeo || !state.index) {
    return { items: [], closestStopOverall: null };
  }

  const routeById = new Map(state.index.routes.map((r) => [r.id, r]));
  const geoRoutes = state.stopsGeo.routes;
  const bestPerRoute = new Map();
  let closestStopOverall = null;

  // Quick bounding-box pre-filter before trig (1 deg lat ~ 111.3 km; at 57°N 1 deg lon ~ 60.6 km)
  const latPad = radiusMeters / 110000 + 0.005;
  const lonPad = radiusMeters / 55000 + 0.01;

  for (const stop of state.stopsGeo.stops) {
    const [sLat, sLon, sName, rIdxs] = stop;
    const dLatAbs = Math.abs(sLat - lat);
    const dLonAbs = Math.abs(sLon - lon);

    const dist = distanceMeters(lat, lon, sLat, sLon);
    if (!closestStopOverall || dist < closestStopOverall.distance) {
      closestStopOverall = { name: sName, distance: dist };
    }

    if (dLatAbs > latPad || dLonAbs > lonPad) continue;
    if (dist > radiusMeters) continue;

    for (const rIdx of rIdxs) {
      const rid = geoRoutes[rIdx];
      const route = routeById.get(rid);
      if (!route || !routeRunsOnFilterDate(route)) continue;
      const prev = bestPerRoute.get(rid);
      if (!prev || dist < prev.distance) {
        bestPerRoute.set(rid, { route, stopName: sName, distance: dist });
      }
    }
  }

  const items = [...bestPerRoute.values()].sort((a, b) => {
    const da = a.distance < 1000 ? Math.round(a.distance / 10) * 10 : Math.round(a.distance / 100) * 100;
    const db = b.distance < 1000 ? Math.round(b.distance / 10) * 10 : Math.round(b.distance / 100) * 100;
    if (da !== db) return da - db;
    return a.route.shortName.localeCompare(b.route.shortName, 'da', { numeric: true });
  });

  return { items, closestStopOverall };
}

function syncNearMeButton() {
  els.nearMeBtn.classList.toggle('active', state.nearbyOpen);
  els.nearMeBtn.classList.toggle('is-loading', state.nearbyLoading);
  els.nearMeBtn.setAttribute('aria-pressed', String(state.nearbyOpen));
  els.nearMeBtn.disabled = state.nearbyLoading;
  els.nearMeBtnText.textContent = state.nearbyLoading ? 'Finder…' : 'Nær mig';
}

function closeNearbySection() {
  state.nearbyOpen = false;
  state.nearbyLoading = false;
  state.nearbyError = '';
  state.nearbyAutoExpandedFrom = null;
  els.nearbySection.hidden = true;
  syncNearMeButton();
}

function renderNearbySection() {
  if (!state.nearbyOpen) {
    els.nearbySection.hidden = true;
    syncNearMeButton();
    return;
  }

  els.nearbySection.hidden = false;
  syncNearMeButton();

  // Render radius selector chips
  els.nearbyRadiusChips.innerHTML = '';
  if (state.userCoords && !state.nearbyLoading && !state.nearbyError) {
    els.nearbyRadiusChips.hidden = false;
    for (const rMeters of NEARBY_RADII) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `area-chip ${state.nearbyRadius === rMeters ? 'active' : ''}`;
      chip.textContent = formatRadiusLabel(rMeters);
      chip.addEventListener('click', () => {
        state.nearbyRadius = rMeters;
        state.nearbyAutoExpandedFrom = null;
        renderNearbySection();
      });
      els.nearbyRadiusChips.appendChild(chip);
    }
  } else {
    els.nearbyRadiusChips.hidden = true;
  }

  els.nearbyGrid.innerHTML = '';

  if (state.nearbyLoading) {
    els.nearbyMeta.textContent = 'Søger…';
    els.nearbyStatus.className = 'nearby-status';
    els.nearbyStatus.textContent = 'Finder din GPS-position og nærmeste stoppesteder…';
    els.nearbyStatus.hidden = false;
    return;
  }

  if (state.nearbyError) {
    els.nearbyMeta.textContent = '';
    els.nearbyStatus.className = 'nearby-status is-error';
    els.nearbyStatus.textContent = state.nearbyError;
    els.nearbyStatus.hidden = false;
    return;
  }

  if (!state.userCoords || !state.stopsGeo) return;

  const { items, closestStopOverall } = computeNearbyRoutes(
    state.userCoords.lat,
    state.userCoords.lon,
    state.nearbyRadius
  );

  els.nearbyMeta.textContent = `${items.length} ${items.length === 1 ? 'linje' : 'linjer'} · inden for ${formatRadiusLabel(
    state.nearbyRadius
  )}`;

  if (items.length === 0) {
    els.nearbyStatus.className = 'nearby-status';
    const closestText = closestStopOverall
      ? ` Nærmeste NT-stoppested er ${closestStopOverall.name} (${formatDistanceDa(closestStopOverall.distance)} væk).`
      : '';
    els.nearbyStatus.textContent = `Ingen NT-linjer fundet inden for ${formatRadiusLabel(state.nearbyRadius)}.${closestText}`;
    els.nearbyStatus.hidden = false;
    return;
  }

  if (state.nearbyAutoExpandedFrom) {
    els.nearbyStatus.className = 'nearby-status is-info';
    els.nearbyStatus.textContent = `Ingen stop inden for ${formatRadiusLabel(
      state.nearbyAutoExpandedFrom
    )} – udvidet automatisk til ${formatRadiusLabel(state.nearbyRadius)}.`;
    els.nearbyStatus.hidden = false;
  } else if (closestStopOverall) {
    els.nearbyStatus.className = 'nearby-status is-info';
    els.nearbyStatus.textContent = `Nærmeste stoppested: ${closestStopOverall.name} (${formatDistanceDa(
      closestStopOverall.distance
    )}). Klik på en linje for at se næste afgang derfra.`;
    els.nearbyStatus.hidden = false;
  } else {
    els.nearbyStatus.hidden = true;
  }

  for (const item of items) {
    els.nearbyGrid.appendChild(
      createRouteButton(item.route, null, {
        stopName: item.stopName,
        distance: item.distance,
      })
    );
  }
}

async function requestUserLocation() {
  state.nearbyOpen = true;
  state.nearbyError = '';
  state.nearbyAutoExpandedFrom = null;

  if (!('geolocation' in navigator)) {
    state.nearbyLoading = false;
    state.nearbyError = 'Din browser understøtter desværre ikke GPS / placering.';
    renderNearbySection();
    return;
  }

  state.nearbyLoading = true;
  renderNearbySection();

  const geoPromise = new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 12000,
      maximumAge: 60000,
    });
  });

  try {
    const [pos] = await Promise.all([geoPromise, loadStopsGeo()]);
    state.userCoords = {
      lat: pos.coords.latitude,
      lon: pos.coords.longitude,
      accuracy: pos.coords.accuracy,
      ts: Date.now(),
    };
    state.nearbyLoading = false;

    // If current radius yields 0 stops, automatically expand to the smallest radius with stops
    const initialRadius = state.nearbyRadius;
    let { items } = computeNearbyRoutes(state.userCoords.lat, state.userCoords.lon, state.nearbyRadius);
    if (items.length === 0) {
      for (const candidate of NEARBY_RADII) {
        if (candidate <= initialRadius) continue;
        const next = computeNearbyRoutes(state.userCoords.lat, state.userCoords.lon, candidate);
        if (next.items.length > 0) {
          state.nearbyAutoExpandedFrom = initialRadius;
          state.nearbyRadius = candidate;
          break;
        }
      }
    }

    renderNearbySection();
  } catch (err) {
    state.nearbyLoading = false;
    if (err && typeof err.code === 'number') {
      if (err.code === 1) {
        state.nearbyError =
          'Adgang til GPS blev afvist. Tillad placering i din browser eller på telefonen og tryk "Opdater".';
      } else if (err.code === 2) {
        state.nearbyError = 'Kunne ikke bestemme din placering lige nu. Tjek at GPS er slået til og prøv igen.';
      } else if (err.code === 3) {
        state.nearbyError = 'GPS-forespørgslen fik timeout. Prøv igen om et øjeblik.';
      } else {
        state.nearbyError = 'Ukendt fejl ved hentning af GPS-position.';
      }
    } else {
      state.nearbyError = err?.message || 'Kunne ikke indlæse stoppesteder i nærheden.';
    }
    renderNearbySection();
  }
}

/* ---------- Modal GPS Nearest-Stop Highlight ---------- */

function parseUrlSimulatedGps() {
  const params = new URLSearchParams(location.search);
  const raw = params.get('gps');
  if (!raw) return null;
  const parts = raw.split(',').map(Number);
  if (parts.length === 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
    return { lat: parts[0], lon: parts[1], ts: Date.now(), simulated: true };
  }
  return null;
}

function getActiveTrips(route, dir, date) {
  let trips = dir.trips.filter((tr) => isServiceActiveOnDate(route.services[tr.s], date));
  if (state.onlyNight) {
    trips = trips.filter(isNightTrip);
  }
  return trips;
}

function findNearestStopOnRouteDir(route, dir, pos, activeTrips) {
  if (!route || !dir || !pos || !state.stopsGeo) return null;

  const routeIdx = state.stopsGeo.routes.indexOf(route.id);
  if (routeIdx === -1) return null;

  // Map served stop names (lowercased) -> row index in dir.stops
  const servedNameToIdx = new Map();
  for (let i = 0; i < dir.stops.length; i++) {
    if (activeTrips && activeTrips.length > 0 && !activeTrips.some((tr) => tr.t[i] !== null)) continue;
    const key = dir.stops[i].toLowerCase();
    if (!servedNameToIdx.has(key)) servedNameToIdx.set(key, i);
  }

  // Fallback to all stops in dir if no activeTrips on selected day
  if (servedNameToIdx.size === 0) {
    for (let i = 0; i < dir.stops.length; i++) {
      const key = dir.stops[i].toLowerCase();
      if (!servedNameToIdx.has(key)) servedNameToIdx.set(key, i);
    }
  }

  let bestIdx = null;
  let bestDist = Infinity;

  for (const stop of state.stopsGeo.stops) {
    const [sLat, sLon, sName, rIdxs] = stop;
    if (!rIdxs.includes(routeIdx)) continue;
    const sIdx = servedNameToIdx.get(sName.toLowerCase());
    if (sIdx === undefined) continue;
    const dist = distanceMeters(pos.lat, pos.lon, sLat, sLon);
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = sIdx;
    }
  }

  return bestIdx !== null ? { idx: bestIdx, dist: bestDist } : null;
}

function updateModalGpsButtonUI() {
  if (!els.modalGpsBtn) return;
  const isNear = state.nearestStopIdx !== null && state.nearestStopDist <= MODAL_GPS_NEARBY_MAX_METERS;
  els.modalGpsBtn.classList.toggle('is-locating', state.modalGpsLocating);
  els.modalGpsBtn.classList.toggle('is-located', !state.modalGpsLocating && isNear);

  if (state.modalGpsLocating) {
    els.modalGpsBtn.title = 'Finder din GPS-position…';
  } else if (isNear && state.currentRoute) {
    const stopName = state.currentRoute.directions[state.currentDirIdx]?.stops[state.nearestStopIdx] || '';
    els.modalGpsBtn.title = `Nærmeste: ${stopName} (${formatDistanceDa(state.nearestStopDist)}) – klik for at opdatere`;
  } else if (state.modalGpsDenied) {
    els.modalGpsBtn.title = 'GPS-tilladelse afvist – klik for at prøve igen';
  } else {
    els.modalGpsBtn.title = 'Find nærmeste stoppested (GPS)';
  }
}

function renderGpsStatusBar(dir) {
  if (!els.gpsStatusBar) return;
  if (!state.modalGpsNotice) {
    els.gpsStatusBar.hidden = true;
    return;
  }
  els.gpsStatusBar.hidden = false;
  els.gpsStatusBar.className = `gps-status-bar ${state.modalGpsNotice.muted ? 'is-muted' : ''}`;
  els.gpsStatusBar.innerHTML = '';

  const text = document.createElement('span');
  text.textContent = state.modalGpsNotice.text;
  els.gpsStatusBar.appendChild(text);

  if (state.modalGpsNotice.stopIdx !== undefined && dir && dir.stops[state.modalGpsNotice.stopIdx]) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'gps-jump-btn';
    btn.textContent = 'Vis stop';
    btn.addEventListener('click', () => {
      const targetIdx = state.modalGpsNotice.stopIdx;
      state.selectedStopIdx = targetIdx;
      state.modalGpsNotice = null;
      renderTimetable();
      scrollToStopRow(targetIdx);
    });
    els.gpsStatusBar.appendChild(btn);
  }
}

function scrollToStopRow(stopIdx) {
  requestAnimationFrame(() => {
    const row = els.modalBody.querySelector(`tr[data-stop-idx="${stopIdx}"]`);
    if (!row) return;
    const modalRect = els.timetableModal.getBoundingClientRect();
    const rowRect = row.getBoundingClientRect();
    if (rowRect.top < modalRect.top + 80 || rowRect.bottom > modalRect.bottom - 40) {
      const targetTop = els.timetableModal.scrollTop + (rowRect.top - modalRect.top) - 180;
      els.timetableModal.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
    }
  });
}

function applyModalGpsToCurrentRoute(manualTrigger = false) {
  const route = state.currentRoute;
  if (!route || !state.userCoords || !state.stopsGeo) {
    state.nearestStopIdx = null;
    state.nearestStopDist = null;
    updateModalGpsButtonUI();
    return;
  }

  const dir = route.directions[state.currentDirIdx];
  const activeTrips = getActiveTrips(route, dir, state.selectedDate);
  const res = findNearestStopOnRouteDir(route, dir, state.userCoords, activeTrips);

  if (!res) {
    state.nearestStopIdx = null;
    state.nearestStopDist = null;
    updateModalGpsButtonUI();
    return;
  }

  state.nearestStopIdx = res.idx;
  state.nearestStopDist = res.dist;

  if (res.dist <= MODAL_GPS_NEARBY_MAX_METERS) {
    state.modalGpsNotice = null;
    updateModalGpsButtonUI();
    renderTimetable();
    if (!state.didAutoScrollToNearest || manualTrigger) {
      state.didAutoScrollToNearest = true;
      scrollToStopRow(res.idx);
    }
  } else {
    if (manualTrigger) {
      state.modalGpsNotice = {
        muted: true,
        text: `Nærmeste stoppested på ruten er ${dir.stops[res.idx]} (${formatDistanceDa(res.dist)} væk)`,
        stopIdx: res.idx,
      };
    } else {
      state.modalGpsNotice = null;
    }
    updateModalGpsButtonUI();
    renderTimetable();
  }
}

function isMobileTouchDevice() {
  return (
    window.matchMedia('(pointer: coarse)').matches ||
    /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent || '')
  );
}

async function getGeoPermissionState() {
  if (!navigator.permissions || typeof navigator.permissions.query !== 'function') {
    return 'unknown';
  }
  try {
    const res = await navigator.permissions.query({ name: 'geolocation' });
    return res.state; // 'granted' | 'prompt' | 'denied'
  } catch {
    return 'unknown';
  }
}

async function requestModalGps({ manual = false } = {}) {
  const sim = parseUrlSimulatedGps();
  if (sim) {
    state.userCoords = sim;
    state.modalGpsLocating = false;
    try {
      await loadStopsGeo();
      if (state.currentRoute) applyModalGpsToCurrentRoute(manual);
    } catch {
      // ignore
    }
    return;
  }

  if (!('geolocation' in navigator)) {
    if (manual) {
      state.modalGpsNotice = { muted: true, text: 'GPS er ikke tilgængelig i denne browser.' };
      if (state.currentRoute) renderTimetable();
    }
    return;
  }

  const hasFreshCoords =
    state.userCoords && (!state.userCoords.ts || Date.now() - state.userCoords.ts < MODAL_GPS_CACHE_MS);

  if (!manual && hasFreshCoords) {
    try {
      await loadStopsGeo();
      if (state.currentRoute) applyModalGpsToCurrentRoute(false);
    } catch {
      // ignore
    }
    return;
  }

  if (!manual) {
    if (state.modalGpsDenied) {
      updateModalGpsButtonUI();
      return;
    }
    const perm = await getGeoPermissionState();
    if (perm === 'denied') {
      state.modalGpsDenied = true;
      updateModalGpsButtonUI();
      return;
    }
    // Never auto-prompt on desktop unless geolocation permission is already granted
    if (!isMobileTouchDevice() && perm !== 'granted') {
      updateModalGpsButtonUI();
      return;
    }
    // On mobile, if user previously dismissed/denied in this session, don't keep nagging
    if (perm !== 'granted') {
      try {
        if (sessionStorage.getItem(MODAL_GPS_SKIP_AUTO_KEY) === '1') {
          updateModalGpsButtonUI();
          return;
        }
      } catch {
        // ignore storage errors
      }
    }
  } else {
    try {
      sessionStorage.removeItem(MODAL_GPS_SKIP_AUTO_KEY);
    } catch {
      // ignore
    }
  }

  state.modalGpsLocating = true;
  if (manual) state.modalGpsNotice = null;
  updateModalGpsButtonUI();

  const geoPromise = new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: manual ? 12000 : 8000,
      maximumAge: manual ? 0 : 30000,
    });
  });

  try {
    const [pos] = await Promise.all([geoPromise, loadStopsGeo()]);
    state.modalGpsLocating = false;
    state.modalGpsDenied = false;
    state.userCoords = {
      lat: pos.coords.latitude,
      lon: pos.coords.longitude,
      accuracy: pos.coords.accuracy,
      ts: Date.now(),
    };
    if (state.currentRoute) {
      applyModalGpsToCurrentRoute(manual);
    } else {
      updateModalGpsButtonUI();
    }
  } catch (err) {
    state.modalGpsLocating = false;
    if (err && err.code === 1) {
      state.modalGpsDenied = true;
    }
    if (!manual) {
      try {
        sessionStorage.setItem(MODAL_GPS_SKIP_AUTO_KEY, '1');
      } catch {
        // ignore
      }
    }
    if (manual) {
      state.modalGpsNotice = {
        muted: true,
        text:
          err && err.code === 1
            ? 'Giv browseren tilladelse til placering/GPS for at fremhæve nærmeste stoppested.'
            : 'Kunne ikke finde din GPS-position lige nu.',
      };
      if (state.currentRoute) renderTimetable();
    }
    updateModalGpsButtonUI();
  }
}

/* ---------- Modal & Timetable Rendering ---------- */

async function loadRouteData(routeId) {
  if (state.routeCache.has(routeId)) {
    return state.routeCache.get(routeId);
  }
  const ver = state.index?.generatedAt ? `?v=${encodeURIComponent(state.index.generatedAt)}` : '';
  const res = await fetch(`data/routes/${encodeURIComponent(routeId)}.json${ver}`);
  if (!res.ok) throw new Error(`Kunne ikke hente køreplan (${res.status})`);
  const data = await res.json();
  state.routeCache.set(routeId, data);
  return data;
}

function updateModalFavButton() {
  if (!state.currentRoute) return;
  const isFav = state.favorites.has(state.currentRoute.id);
  els.modalFavBtn.textContent = isFav ? '★' : '☆';
  els.modalFavBtn.classList.toggle('is-fav', isFav);
  els.modalFavBtn.title = isFav ? 'Fjern fra favoritter' : 'Gem som favorit';
}

async function openRouteModal(routeId, updateHash = true, options = {}) {
  els.modalBackdrop.hidden = false;
  document.body.classList.add('modal-open');
  els.timetableModal.scrollTop = 0;
  els.modalBody.innerHTML = '<div class="loading-state">Henter køreplan…</div>';
  els.selectedStopBar.hidden = true;
  if (els.gpsStatusBar) els.gpsStatusBar.hidden = true;
  els.modalOperatorBar.hidden = true;
  els.modalOperatorBar.innerHTML = '';
  els.modalNotice.hidden = true;
  els.directionSwitch.innerHTML = '';

  state.currentDirIdx = 0;
  state.dayMode = 'today';
  state.onlyUpcoming = false;
  state.onlyNight = Boolean(options.onlyNight);
  state.stopFilter = '';
  state.selectedStopIdx = null;
  state.modalGpsNotice = null;
  state.nearestStopIdx = null;
  state.nearestStopDist = null;
  state.didAutoScrollToNearest = false;
  els.onlyUpcomingChk.checked = false;
  els.onlyNightChk.checked = state.onlyNight;
  els.stopFilterInput.value = '';

  if (updateHash) {
    history.pushState({ modalRoute: routeId }, '', `#route=${encodeURIComponent(routeId)}`);
  }

  try {
    const route = await loadRouteData(routeId);
    state.currentRoute = route;
    if (state.onlyRunning && state.filterDate && !isSameCalendarDay(state.filterDate, getTodayNoon())) {
      state.dayMode = 'custom';
      state.selectedDate = new Date(
        state.filterDate.getFullYear(),
        state.filterDate.getMonth(),
        state.filterDate.getDate(),
        12,
        0,
        0
      );
    } else {
      state.selectedDate = resolveDayModeDate('today', route, 0);
    }

    // Show "Kun natafgange" toggle on Xbus routes that also run at night
    const showNightToggle = route.category === 'xbus' && Boolean(route.hasNightTrips);
    els.nightToggleWrap.hidden = !showNightToggle;
    if (!showNightToggle) {
      state.onlyNight = false;
      els.onlyNightChk.checked = false;
    }

    // If opened in night-only mode and today has no night departures, jump straight to Lørdag (fre/lør nat)
    if (state.onlyNight) {
      const dir0 = route.directions[0];
      const todayNightCount = dir0
        ? dir0.trips.filter((tr) => isNightTrip(tr) && isServiceActiveOnDate(route.services[tr.s], state.selectedDate)).length
        : 0;
      if (todayNightCount === 0) {
        state.dayMode = 'saturday';
        state.selectedDate = resolveDayModeDate('saturday', route, 0);
      }
    }

    // Header
    els.modalRouteBadge.textContent = route.shortName;
    els.modalRouteBadge.className = `modal-route-badge ${getBadgeClass(route)}${route.mapUrl ? ' has-map-link' : ''}`;
    if (route.mapUrl) {
      els.modalRouteBadge.href = route.mapUrl;
      els.modalRouteBadge.title = 'Klik for at åbne rutekort solo i ny fane';
      els.modalRouteBadge.setAttribute('aria-label', `Linje ${route.shortName} – åbn rutekort`);
    } else {
      els.modalRouteBadge.removeAttribute('href');
      els.modalRouteBadge.removeAttribute('title');
      els.modalRouteBadge.removeAttribute('aria-label');
    }
    els.modalRouteTitle.textContent = route.summary || `Linje ${route.shortName}`;

    const hasPrintablePdf = Boolean(route.pdfUrl && /\.pdf(\?|$)/i.test(route.pdfUrl));
    els.modalPrintBtn.title = hasPrintablePdf
      ? 'Åbn officiel NT PDF-køreplan til udskrift'
      : 'Udskriv køreplan';
    els.modalPrintBtn.setAttribute('aria-label', els.modalPrintBtn.title);

    if (route.badge) {
      els.modalSubtypeBadge.textContent = route.badge;
      els.modalSubtypeBadge.className = `sub-badge ${getTagClass(route.badge)}`;
      els.modalSubtypeBadge.hidden = false;
    } else {
      els.modalSubtypeBadge.hidden = true;
    }

    const catLabel = CATEGORY_META[route.category]?.label || route.category;
    els.modalRouteSubtitle.textContent = `${catLabel} · ${route.area}${route.subtype ? ` (${route.subtype})` : ''}`;
    updateModalFavButton();

    // Notice for supplemental routes, Midttrafik border routes, or Telebus / Bestil
    if (route.notice) {
      els.modalNotice.textContent = route.notice;
      els.modalNotice.hidden = false;
    } else if (route.ntInfo) {
      // Specific telebus phone + "NT info & tekst ↗" bar is rendered in #modalOperatorBar
      els.modalNotice.hidden = true;
    } else if (route.isTele || route.badge === 'Telebus' || route.badge === 'Bestil' || route.badge === 'Flex') {
      els.modalNotice.textContent =
        'Bemærk: Dette er en telebus / bestillingsrute. Turen kører kun ved forudgående bestilling hos NT.';
      els.modalNotice.hidden = false;
    } else {
      els.modalNotice.hidden = true;
    }

    if (els.controlsRow) {
      els.controlsRow.hidden = Boolean(route.isSupplemental);
    }

    // Pre-pick direction containing nearest stop when opened from "Nær mig" (highlighted in-table via GPS)
    if (options.nearestStopName && Array.isArray(route.directions)) {
      const targetStop = options.nearestStopName.toLowerCase();
      for (let dIdx = 0; dIdx < route.directions.length; dIdx++) {
        const sIdx = route.directions[dIdx].stops.findIndex((s) => s.toLowerCase() === targetStop);
        if (sIdx !== -1) {
          state.currentDirIdx = dIdx;
          break;
        }
      }
    }

    // Configure date input bounds
    els.modalDateInput.min = toInputDate(parseYYYYMMDD(route.feedStart));
    els.modalDateInput.max = toInputDate(parseYYYYMMDD(route.feedEnd));

    renderDirectionButtons();
    syncDayControls();
    renderTimetable();
    updateModalGpsButtonUI();
    requestModalGps({ manual: false });
  } catch (err) {
    els.modalBody.innerHTML = `<div class="no-trips-box"><h3>Kunne ikke indlæse køreplanen</h3><p>${err.message}</p></div>`;
  }
}

function closeRouteModal(fromPopState = false) {
  els.modalBackdrop.hidden = true;
  document.body.classList.remove('modal-open');
  state.currentRoute = null;
  if (!fromPopState && location.hash.startsWith('#route=')) {
    if (history.state && history.state.modalRoute) {
      history.back();
    } else {
      history.replaceState(null, '', location.pathname + location.search);
    }
  }
}

function renderDirectionButtons() {
  const route = state.currentRoute;
  if (!route) return;
  els.directionSwitch.innerHTML = '';

  route.directions.forEach((dir, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `dir-btn ${idx === state.currentDirIdx ? 'active' : ''}`;
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', String(idx === state.currentDirIdx));
    btn.innerHTML = `<span aria-hidden="true">${idx === 0 ? '→' : '←'}</span><span class="dir-label">${escapeHtml(dir.label)}</span>`;
    btn.addEventListener('click', () => {
      state.currentDirIdx = idx;
      state.selectedStopIdx = null;
      state.didAutoScrollToNearest = false;
      renderDirectionButtons();
      if (state.userCoords && state.stopsGeo) {
        applyModalGpsToCurrentRoute(false);
      } else {
        renderTimetable();
      }
    });
    els.directionSwitch.appendChild(btn);
  });

  // Compact mobile flip button (only shown on narrow screens when route has 2+ directions)
  if (route.directions.length > 1) {
    const flipBtn = document.createElement('button');
    flipBtn.type = 'button';
    flipBtn.className = 'dir-flip-btn';
    flipBtn.setAttribute('aria-label', 'Skift retning');
    flipBtn.innerHTML = '<span aria-hidden="true">⇄</span><span>Skift</span>';
    flipBtn.addEventListener('click', () => {
      state.currentDirIdx = (state.currentDirIdx + 1) % route.directions.length;
      state.selectedStopIdx = null;
      state.didAutoScrollToNearest = false;
      renderDirectionButtons();
      if (state.userCoords && state.stopsGeo) {
        applyModalGpsToCurrentRoute(false);
      } else {
        renderTimetable();
      }
    });
    els.directionSwitch.appendChild(flipBtn);
  }
}

function syncDayControls() {
  els.dayPills.forEach((pill) => {
    pill.classList.toggle('active', pill.dataset.day === state.dayMode);
  });
  if (state.selectedDate) {
    els.modalDateInput.value = toInputDate(state.selectedDate);
    const shortLbl = state.selectedDate.toLocaleDateString('da-DK', { day: 'numeric', month: 'short' });
    els.datePickerLabel.textContent = state.dayMode === 'custom' ? shortLbl : shortLbl;
  }
  els.datePickerBtn.classList.toggle('active', state.dayMode === 'custom');
  const now = new Date();
  const isToday = state.selectedDate && isSameCalendarDay(state.selectedDate, now);
  els.upcomingToggleWrap.style.display = isToday ? 'inline-flex' : 'none';
  if (!isToday) {
    state.onlyUpcoming = false;
    els.onlyUpcomingChk.checked = false;
  }
}

function getOperatorIndexMap(route) {
  const map = new Map();
  if (!route || !Array.isArray(route.operators)) return map;
  route.operators.forEach((op, idx) => {
    map.set(op.code, { code: op.code, name: op.name, colorIdx: idx % 4 });
  });
  return map;
}

function openNtInfoModal(route) {
  if (!route || !route.ntInfo || !els.ntInfoBackdrop) return;
  const info = route.ntInfo;

  els.ntInfoBadge.textContent = route.shortName;
  els.ntInfoBadge.className = `modal-route-badge ${getBadgeClass(route)}`;
  els.ntInfoTitle.textContent = info.title || `Linje ${route.shortName} – Telebus-info`;
  els.ntInfoSubtitle.textContent = `${route.area || 'NT'} · Officiel information fra ntrejse.dk${info.sid ? ` (${info.sid})` : ''}`;
  els.ntInfoExternalLink.href = info.ntUrl || 'https://www.ntrejse.dk/din-rejse/find-din-koereplan';

  els.ntInfoBody.innerHTML = '';

  if (info.topText || info.phone || (info.outboundLinks && info.outboundLinks.length > 0)) {
    const box = document.createElement('div');
    box.className = 'nt-info-highlight';
    if (info.topText) {
      const p = document.createElement('p');
      p.textContent = info.topText;
      box.appendChild(p);
    }

    if (info.phone || (info.outboundLinks && info.outboundLinks.length > 0)) {
      const actions = document.createElement('div');
      actions.className = 'nt-info-actions';
      if (info.phone) {
        const tel = document.createElement('a');
        tel.className = 'nt-info-call-btn';
        tel.href = `tel:${info.phone.replace(/\s+/g, '')}`;
        tel.textContent = `📞 Bestil på tlf. ${info.phone}`;
        actions.appendChild(tel);
      }
      for (const lnk of info.outboundLinks || []) {
        const a = document.createElement('a');
        a.className = 'nt-info-ext-btn';
        a.href = lnk.url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = `${lnk.label} ↗`;
        actions.appendChild(a);
      }
      box.appendChild(actions);
    }
    els.ntInfoBody.appendChild(box);
  }

  const bodyText = info.bottomText || info.description || '';
  if (bodyText) {
    const textWrap = document.createElement('div');
    textWrap.className = 'nt-info-text';
    const blocks = bodyText.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
    for (const block of blocks) {
      const p = document.createElement('p');
      p.textContent = block;
      textWrap.appendChild(p);
    }
    els.ntInfoBody.appendChild(textWrap);
  }

  els.ntInfoBackdrop.hidden = false;
  els.ntInfoBackdrop.scrollTop = 0;
}

function closeNtInfoModal() {
  if (els.ntInfoBackdrop) {
    els.ntInfoBackdrop.hidden = true;
  }
}

function renderOperatorBar(route, activeTrips = []) {
  const ops = route && Array.isArray(route.operators) ? route.operators : [];
  const hasNtInfo = Boolean(route && route.ntInfo);
  const hasNtUrl = Boolean(route && route.ntUrl && route.badge !== 'Midttrafik');
  if (ops.length === 0 && route?.badge !== 'Midttrafik' && !hasNtInfo && !hasNtUrl) {
    els.modalOperatorBar.hidden = true;
    els.modalOperatorBar.innerHTML = '';
    return;
  }

  const opMap = getOperatorIndexMap(route);
  els.modalOperatorBar.hidden = false;
  els.modalOperatorBar.innerHTML = '';

  const content = document.createElement('div');
  content.className = 'operator-bar-items';

  const label = document.createElement('span');
  label.className = 'operator-bar-label';

  if (ops.length === 0 && route?.badge === 'Midttrafik') {
    label.textContent = 'Trafikselskab:';
    content.appendChild(label);
    const nameEl = document.createElement('span');
    nameEl.className = 'operator-single-name';
    nameEl.textContent = 'Midttrafik (samarbejde med NT)';
    content.appendChild(nameEl);
  } else if (ops.length === 0 && hasNtInfo) {
    label.textContent = 'Telebus (bestil):';
    content.appendChild(label);
    if (route.ntInfo.phone) {
      const phoneLink = document.createElement('a');
      phoneLink.className = 'operator-phone-link';
      phoneLink.href = `tel:${route.ntInfo.phone.replace(/\s+/g, '')}`;
      phoneLink.textContent = `📞 ${route.ntInfo.phone}`;
      phoneLink.title = 'Ring og bestil telebussen';
      content.appendChild(phoneLink);
    }
  } else if (ops.length === 1) {
    label.textContent = 'Vognmand:';
    content.appendChild(label);

    const nameEl = document.createElement('span');
    nameEl.className = 'operator-single-name';
    nameEl.textContent = ops[0].name;
    content.appendChild(nameEl);
  } else {
    const activeCodes = new Set(activeTrips.map((tr) => tr.o).filter(Boolean));
    const hasUnassignedActive = activeTrips.some((tr) => !tr.o);
    const opsToShow =
      activeCodes.size > 0 && !hasUnassignedActive
        ? ops.filter((op) => activeCodes.has(op.code))
        : ops;

    label.textContent = opsToShow.length > 1 ? 'Busselskaber:' : 'Busselskab:';
    content.appendChild(label);

    for (const op of opsToShow) {
      const info = opMap.get(op.code);
      const chip = document.createElement('span');
      chip.className = `operator-legend-chip op-c${info ? info.colorIdx : 0}`;
      chip.innerHTML = `<strong>${escapeHtml(op.code)}</strong><span>: ${escapeHtml(op.name)}</span>`;
      content.appendChild(chip);
    }
  }

  if (ops.length > 0 && hasNtInfo && route.ntInfo.phone) {
    const bookingGroup = document.createElement('span');
    bookingGroup.className = 'operator-booking-group';

    const bookingLabel = document.createElement('span');
    bookingLabel.className = 'operator-bar-label';
    bookingLabel.textContent = 'Bestil kørsel:';
    bookingGroup.appendChild(bookingLabel);

    const phoneLink = document.createElement('a');
    phoneLink.className = 'operator-phone-link';
    phoneLink.href = `tel:${route.ntInfo.phone.replace(/\s+/g, '')}`;
    phoneLink.textContent = `📞 ${route.ntInfo.phone}`;
    phoneLink.title = 'Ring og bestil kørsel med telebussen';
    bookingGroup.appendChild(phoneLink);

    content.appendChild(bookingGroup);
  }

  els.modalOperatorBar.appendChild(content);

  if (route.pdfUrl || hasNtInfo || hasNtUrl) {
    const linksWrap = document.createElement('div');
    linksWrap.className = 'operator-bar-links';

    if (hasNtUrl && !hasNtInfo) {
      const ntLink = document.createElement('a');
      ntLink.className = 'operator-pdf-link';
      ntLink.href = route.ntUrl;
      ntLink.target = '_blank';
      ntLink.rel = 'noopener noreferrer';
      ntLink.textContent = 'ntrejse.dk ↗';
      ntLink.title = 'Åbn denne rute direkte på ntrejse.dk';
      linksWrap.appendChild(ntLink);
    }

    if (route.pdfUrl) {
      const pdfLink = document.createElement('a');
      pdfLink.className = 'operator-pdf-link';
      pdfLink.href = route.pdfUrl;
      pdfLink.target = '_blank';
      pdfLink.rel = 'noopener noreferrer';
      pdfLink.textContent = route.badge === 'Midttrafik' ? 'Midttrafik ↗' : 'NT PDF ↗';
      pdfLink.title =
        route.badge === 'Midttrafik' ? 'Åbn køreplaner hos Midttrafik' : 'Åbn officiel PDF-køreplan hos NT';
      linksWrap.appendChild(pdfLink);
    } else if (hasNtInfo) {
      const infoBtn = document.createElement('button');
      infoBtn.type = 'button';
      infoBtn.className = 'operator-pdf-link';
      infoBtn.textContent = 'NT info & tekst ↗';
      infoBtn.title = 'Læs fuld telebus-tekst, veje, bestillingstider og ferieplan fra NT';
      infoBtn.addEventListener('click', () => openNtInfoModal(route));
      linksWrap.appendChild(infoBtn);
    }

    els.modalOperatorBar.appendChild(linksWrap);
  }
}

function renderSelectedStopSummary(dir, activeTrips, isToday, nowMins) {
  if (state.selectedStopIdx === null || !dir.stops[state.selectedStopIdx]) {
    els.selectedStopBar.hidden = true;
    return;
  }

  const route = state.currentRoute;
  const opMap = getOperatorIndexMap(route);
  const showOpCode = opMap.size > 1 && activeTrips.some((tr) => tr.o);

  const stopIdx = state.selectedStopIdx;
  const stopName = dir.stops[stopIdx];
  const departures = activeTrips
    .map((tr) => ({ time: tr.t[stopIdx], op: tr.o || null }))
    .filter((d) => Boolean(d.time));

  els.selectedStopBar.hidden = false;
  els.selectedStopBar.innerHTML = '';

  const header = document.createElement('div');
  header.className = 'selected-stop-header';
  header.innerHTML = `<span>Afgange fra ${escapeHtml(stopName)} (${departures.length})</span>`;

  const clearBtn = document.createElement('button');
  clearBtn.type = 'button';
  clearBtn.className = 'selected-stop-clear';
  clearBtn.textContent = 'Fjern markering';
  clearBtn.addEventListener('click', () => {
    state.selectedStopIdx = null;
    renderTimetable();
  });
  header.appendChild(clearBtn);

  const timesWrap = document.createElement('div');
  timesWrap.className = 'selected-stop-times';

  if (departures.length === 0) {
    const empty = document.createElement('span');
    empty.style.fontSize = '0.84rem';
    empty.style.color = '#475569';
    empty.textContent = 'Ingen afgange betjener dette stoppested på den valgte dag.';
    timesWrap.appendChild(empty);
  } else {
    let foundNext = false;
    for (const dep of departures) {
      const mins = timeToMinutes(dep.time);
      const chip = document.createElement('span');
      chip.className = 'time-chip';
      if (isToday) {
        if (mins < nowMins) {
          chip.classList.add('is-past');
        } else if (!foundNext) {
          chip.classList.add('is-next');
          foundNext = true;
        }
      }
      chip.textContent = displayTime(dep.time);
      if (showOpCode && dep.op) {
        const info = opMap.get(dep.op);
        const opTag = document.createElement('span');
        opTag.className = `chip-op-code op-c${info ? info.colorIdx : 0}`;
        opTag.textContent = dep.op;
        if (info) chip.title = `${info.code} : ${info.name}`;
        chip.appendChild(opTag);
      }
      timesWrap.appendChild(chip);
    }
  }

  els.selectedStopBar.appendChild(header);
  els.selectedStopBar.appendChild(timesWrap);
}

function renderSupplementalTimetable(route, dir) {
  renderOperatorBar(route, []);
  els.selectedStopBar.hidden = true;
  renderGpsStatusBar(dir);
  els.modalDateInfo.textContent = `${route.operatingDays || route.subtype || ''} · Kilde: ntrejse.dk`;

  const panel = document.createElement('div');
  panel.className = 'supplemental-panel';

  const summaryBox = document.createElement('div');
  summaryBox.className = 'supplemental-summary-box';

  if (route.operatingDays) {
    const daysEl = document.createElement('div');
    daysEl.className = 'supplemental-days';
    daysEl.textContent = `Kørselsperiode: ${route.operatingDays}`;
    summaryBox.appendChild(daysEl);
  }

  const descEl = document.createElement('p');
  descEl.className = 'supplemental-desc';
  if (route.scheduleType === 'on_demand') {
    descEl.textContent =
      'Teletaxi kører efter bestilling i det angivne område uden fast minuttabel i GTFS. Ved bestilling tilstræber NT afhentning tættest muligt på dit ønskede tidspunkt (op til 15 min før eller 45 min efter).';
  } else if (route.scheduleType === 'seasonal') {
    descEl.textContent =
      'Trekantsruten (rute 470) er en sommerrute fra primo juni til ultimo august, der forbinder Hobro, Handest og Mariager med bus, veterantog og skibet Svanen.';
  } else {
    descEl.textContent =
      'Denne køreplan omfatter lukket skolesvømmekørsel i Vesthimmerlands Kommune og er ikke offentlig rutekørsel. Se den officielle PDF for skolernes konkrete afgangstider.';
  }
  summaryBox.appendChild(descEl);

  const actions = document.createElement('div');
  actions.className = 'supplemental-actions';

  const links = Array.isArray(route.externalLinks) ? route.externalLinks : [];
  links.forEach((lnk, idx) => {
    const a = document.createElement('a');
    a.className = `supplemental-btn${idx === 0 ? ' is-primary' : ''}`;
    a.href = lnk.url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = `${lnk.label} ↗`;
    actions.appendChild(a);
  });

  if (route.phone) {
    const tel = document.createElement('a');
    tel.className = 'supplemental-btn is-phone';
    tel.href = `tel:${route.phone.replace(/\s+/g, '')}`;
    tel.textContent = `📞 Bestil: ${route.phone}`;
    actions.appendChild(tel);
  }

  summaryBox.appendChild(actions);
  panel.appendChild(summaryBox);

  // Seasonal timetable tables (e.g. Rute 470 Trekantsruten)
  if (Array.isArray(route.seasonalTable) && route.seasonalTable.length > 0) {
    const activeTable = route.seasonalTable[state.currentDirIdx] || route.seasonalTable[0];
    if (activeTable) {
      const sec = document.createElement('div');
      const h3 = document.createElement('h3');
      h3.className = 'supplemental-section-title';
      h3.textContent = activeTable.title;
      sec.appendChild(h3);

      const wrap = document.createElement('div');
      wrap.className = 'supplemental-table-wrap';
      const tbl = document.createElement('table');
      tbl.className = 'supplemental-table';

      const thead = document.createElement('thead');
      const hr = document.createElement('tr');
      for (const col of activeTable.columns) {
        const th = document.createElement('th');
        th.textContent = col;
        hr.appendChild(th);
      }
      thead.appendChild(hr);
      tbl.appendChild(thead);

      const tbody = document.createElement('tbody');
      for (const row of activeTable.rows) {
        const tr = document.createElement('tr');
        if (String(row[1] || '').toLowerCase().includes('bus')) {
          tr.className = 'is-bus-leg';
        }
        for (const cell of row) {
          const td = document.createElement('td');
          td.textContent = cell;
          tr.appendChild(td);
        }
        tbody.appendChild(tr);
      }
      tbl.appendChild(tbody);
      wrap.appendChild(tbl);
      sec.appendChild(wrap);
      panel.appendChild(sec);
    }
  }

  // Stop list for active direction
  if (dir && Array.isArray(dir.stops) && dir.stops.length > 0) {
    const sec = document.createElement('div');
    const h3 = document.createElement('h3');
    h3.className = 'supplemental-section-title';
    h3.textContent =
      route.scheduleType === 'non_public'
        ? `Svømmehaller i Vesthimmerland (${dir.stops.length})`
        : `Betjente stoppesteder / strækning (${dir.stops.length})`;
    sec.appendChild(h3);

    const ol = document.createElement('ol');
    ol.className = 'supplemental-stops';
    dir.stops.forEach((stopName, sIdx) => {
      const li = document.createElement('li');
      const isNearest = sIdx === state.nearestStopIdx && state.nearestStopDist <= MODAL_GPS_NEARBY_MAX_METERS;
      li.className = `supplemental-stop-item${isNearest ? ' is-nearest-stop' : ''}`;

      const left = document.createElement('span');
      left.className = 'supplemental-stop-left';
      left.innerHTML = `<span class="supplemental-stop-num">${sIdx + 1}</span><span>${escapeHtml(stopName)}</span>`;
      li.appendChild(left);

      if (isNearest) {
        const distBadge = document.createElement('span');
        distBadge.className = 'gps-dist-badge';
        distBadge.textContent = `📍 ${formatDistanceDa(state.nearestStopDist)}`;
        li.appendChild(distBadge);
      }
      ol.appendChild(li);
    });
    sec.appendChild(ol);
    panel.appendChild(sec);
  }

  els.modalBody.innerHTML = '';
  els.modalBody.appendChild(panel);
}

function syncTopScrollbar() {
  if (!els.modalTopScrollbar || !els.modalTopScrollbarInner || !els.modalBody) return;
  const scrollW = els.modalBody.scrollWidth;
  const clientW = els.modalBody.clientWidth;
  const needsScroll = scrollW > clientW + 1;
  els.modalTopScrollbar.hidden = !needsScroll;
  if (needsScroll) {
    els.modalTopScrollbarInner.style.width = `${scrollW}px`;
    if (els.modalTopScrollbar.scrollLeft !== els.modalBody.scrollLeft) {
      els.modalTopScrollbar.scrollLeft = els.modalBody.scrollLeft;
    }
  }
}

function renderTimetable() {
  const route = state.currentRoute;
  if (!route) return;

  const dir = route.directions[state.currentDirIdx];
  if (route.isSupplemental) {
    renderSupplementalTimetable(route, dir);
    syncTopScrollbar();
    return;
  }
  const date = state.selectedDate;
  const now = new Date();
  const isToday = isSameCalendarDay(date, now);
  const nowMins = now.getHours() * 60 + now.getMinutes();

  // Filter trips active on selected date
  let activeTrips = getActiveTrips(route, dir, date);

  // Footer info
  const dateLabel = formatDateDa(date);
  els.modalDateInfo.textContent = `Viser ${dateLabel}${state.onlyNight ? ' (kun natafgange)' : ''} · ${activeTrips.length} ${
    activeTrips.length === 1 ? 'afgang' : 'afgange'
  }`;

  if (isToday && state.onlyUpcoming) {
    activeTrips = activeTrips.filter((tr) => {
      // Keep trip if its last non-null stop time is >= nowMins
      for (let i = tr.t.length - 1; i >= 0; i--) {
        if (tr.t[i]) return timeToMinutes(tr.t[i]) >= nowMins;
      }
      return false;
    });
  }

  renderOperatorBar(route, activeTrips);
  renderGpsStatusBar(dir);
  renderSelectedStopSummary(dir, activeTrips, isToday, nowMins);

  if (activeTrips.length === 0) {
    if (els.modalTopScrollbar) els.modalTopScrollbar.hidden = true;
    const preferSaturday = state.onlyNight || route.category === 'natbus';
    const jumpTarget = preferSaturday ? 'saturday' : 'weekday';
    const jumpLabel = preferSaturday ? 'Vis fre/lør nat (lørdag)' : 'Vis køreplan for hverdag';
    const showJumpBtn = state.dayMode !== jumpTarget;
    els.modalBody.innerHTML = `
      <div class="no-trips-box">
        <h3>Ingen ${state.onlyNight ? 'natafgange' : 'afgange'} på denne dag</h3>
        <p>${
          state.onlyUpcoming
            ? 'Der er ikke flere afgange i dag. Fjern fluebenet "Kun kommende" eller vælg en anden dag.'
            : `Linje ${escapeHtml(route.shortName)} har ingen planlagte ${
                state.onlyNight ? 'natafgange' : 'afgange'
              } i denne retning den ${escapeHtml(dateLabel)}.`
        }</p>
        ${
          showJumpBtn
            ? `<button id="jumpAltDayBtn" class="btn-secondary" type="button">${jumpLabel}</button>`
            : ''
        }
      </div>
    `;
    const jumpBtn = document.getElementById('jumpAltDayBtn');
    if (jumpBtn) {
      jumpBtn.addEventListener('click', () => {
        state.dayMode = jumpTarget;
        state.selectedDate = resolveDayModeDate(jumpTarget, route, state.currentDirIdx);
        syncDayControls();
        renderTimetable();
      });
    }
    return;
  }

  // Determine which stop rows are actually served by at least one active trip
  const filterText = state.stopFilter.trim().toLowerCase();
  const visibleStopIndices = [];
  for (let sIdx = 0; sIdx < dir.stops.length; sIdx++) {
    const hasAnyTime = activeTrips.some((tr) => tr.t[sIdx] !== null);
    if (!hasAnyTime) continue;
    if (filterText && !dir.stops[sIdx].toLowerCase().includes(filterText)) continue;
    visibleStopIndices.push(sIdx);
  }

  if (visibleStopIndices.length === 0) {
    if (els.modalTopScrollbar) els.modalTopScrollbar.hidden = true;
    els.modalBody.innerHTML = `
      <div class="no-trips-box">
        <h3>Ingen stoppesteder matchede "${escapeHtml(state.stopFilter)}"</h3>
        <p>Prøv et andet søgeord i stoppestedsfeltet.</p>
      </div>
    `;
    return;
  }

  // Determine next upcoming trip index (when viewing Today)
  // Prefer manually selected stop, otherwise nearby GPS stop, otherwise first stop of trip
  let nextTripIdx = -1;
  if (isToday) {
    const gpsNearbyIdx =
      state.nearestStopIdx !== null && state.nearestStopDist <= MODAL_GPS_NEARBY_MAX_METERS
        ? state.nearestStopIdx
        : null;
    const refStopIdx = state.selectedStopIdx !== null ? state.selectedStopIdx : gpsNearbyIdx;
    for (let i = 0; i < activeTrips.length; i++) {
      const tr = activeTrips[i];
      const checkTime = refStopIdx !== null ? tr.t[refStopIdx] : tr.t.find(Boolean);
      if (checkTime && timeToMinutes(checkTime) >= nowMins) {
        nextTripIdx = i;
        break;
      }
    }
  }

  // Build HTML table cleanly
  const table = document.createElement('table');
  table.className = 'timetable-table';

  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');

  const stopHead = document.createElement('th');
  stopHead.className = 'stop-col-head';
  stopHead.textContent = `Stoppested (${visibleStopIndices.length})`;
  headRow.appendChild(stopHead);

  activeTrips.forEach((tr, tIdx) => {
    const th = document.createElement('th');
    th.title = tr.h ? `Destination: ${tr.h}` : '';
    if (tIdx === nextTripIdx) {
      th.className = 'col-next';
      th.textContent = 'Næste';
      th.dataset.nextCol = 'true';
    } else {
      const firstT = tr.t.find(Boolean);
      th.textContent = firstT ? displayTime(firstT) : `#${tIdx + 1}`;
    }
    headRow.appendChild(th);
  });

  thead.appendChild(headRow);

  // Show "Busselskab" row per trip whenever route has multiple operators and per-trip codes are available
  const opMap = getOperatorIndexMap(route);
  const showPerTripOpRow = opMap.size > 1 && activeTrips.some((tr) => tr.o);
  if (showPerTripOpRow) {
    const opRow = document.createElement('tr');
    opRow.className = 'operator-row';

    const opHead = document.createElement('th');
    opHead.className = 'stop-col-head operator-row-head';
    opHead.textContent = 'Busselskab';
    opRow.appendChild(opHead);

    activeTrips.forEach((tr, tIdx) => {
      const th = document.createElement('th');
      th.className = 'operator-cell';
      if (tIdx === nextTripIdx) th.classList.add('col-next-op');
      if (tr.o) {
        const info = opMap.get(tr.o);
        const badge = document.createElement('span');
        badge.className = `op-code op-c${info ? info.colorIdx : 0}`;
        badge.textContent = tr.o;
        th.title = info ? `${info.code} : ${info.name}` : tr.o;
        th.appendChild(badge);
      } else {
        const dash = document.createElement('span');
        dash.className = 'op-code op-unknown';
        dash.textContent = '–';
        th.title = 'Flere vognmænd på denne periode';
        th.appendChild(dash);
      }
      opRow.appendChild(th);
    });

    thead.appendChild(opRow);
  }

  table.appendChild(thead);

  const tbody = document.createElement('tbody');
  const firstVisible = visibleStopIndices[0];
  const lastVisible = visibleStopIndices[visibleStopIndices.length - 1];

  for (const sIdx of visibleStopIndices) {
    const trEl = document.createElement('tr');
    trEl.dataset.stopIdx = String(sIdx);
    const isNearestRow = sIdx === state.nearestStopIdx && state.nearestStopDist <= MODAL_GPS_NEARBY_MAX_METERS;
    if (isNearestRow) trEl.classList.add('is-nearest-stop');
    if (sIdx === state.selectedStopIdx) trEl.classList.add('is-selected-stop');
    if (sIdx === firstVisible || sIdx === lastVisible) trEl.classList.add('is-endpoint');

    const stopTd = document.createElement('td');
    stopTd.className = 'stop-cell';
    stopTd.title = `${dir.stops[sIdx]}${isNearestRow ? ` (${formatDistanceDa(state.nearestStopDist)} væk)` : ''} – klik for at fremhæve`;

    const inner = document.createElement('div');
    inner.className = 'stop-cell-inner';

    const nameSpan = document.createElement('span');
    nameSpan.className = 'stop-name-text';
    nameSpan.textContent = dir.stops[sIdx];
    inner.appendChild(nameSpan);

    if (isNearestRow) {
      const distBadge = document.createElement('span');
      distBadge.className = 'gps-dist-badge';
      distBadge.textContent = `📍 ${formatDistanceDa(state.nearestStopDist)}`;
      inner.appendChild(distBadge);
    }

    stopTd.appendChild(inner);
    stopTd.addEventListener('click', () => {
      state.selectedStopIdx = state.selectedStopIdx === sIdx ? null : sIdx;
      renderTimetable();
    });
    trEl.appendChild(stopTd);

    activeTrips.forEach((trip, tIdx) => {
      const td = document.createElement('td');
      const rawTime = trip.t[sIdx];
      if (!rawTime) {
        td.className = 'time-empty';
        td.textContent = '·';
      } else {
        td.textContent = displayTime(rawTime);
        if (tIdx === nextTripIdx) {
          td.className = 'col-next';
        } else if (isToday && timeToMinutes(rawTime) < nowMins) {
          td.className = 'col-past';
        }
      }
      trEl.appendChild(td);
    });

    tbody.appendChild(trEl);
  }

  table.appendChild(tbody);
  els.modalBody.innerHTML = '';
  els.modalBody.appendChild(table);

  // Smoothly align the trip immediately before "Næste" flush right next to sticky Stoppested column,
  // so both the previous trip and "Næste" are cleanly visible without clipping
  if (nextTripIdx > 0) {
    const scrollToNext = () => {
      const nextTh = table.querySelector('th[data-next-col="true"]');
      const anchorTh =
        nextTh && nextTh.previousElementSibling && nextTh.previousElementSibling !== stopHead
          ? nextTh.previousElementSibling
          : nextTh;
      if (anchorTh) {
        const stopColWidth = stopHead.offsetWidth || stopHead.getBoundingClientRect().width;
        const targetScroll = Math.max(0, anchorTh.offsetLeft - stopColWidth);
        els.modalBody.scrollLeft = targetScroll;
      }
      syncTopScrollbar();
    };
    requestAnimationFrame(() => {
      scrollToNext();
      requestAnimationFrame(scrollToNext);
    });
  } else {
    els.modalBody.scrollLeft = 0;
    requestAnimationFrame(syncTopScrollbar);
  }
}

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

/* ---------- PWA "Føj til hjemmeskærm" ---------- */

function isAppStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    window.navigator.standalone === true
  );
}

function detectInstallPlatform() {
  const ua = navigator.userAgent || '';
  const isIOS =
    /iphone|ipad|ipod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (isIOS) return 'ios';
  if (/android/i.test(ua)) return 'android';
  return 'desktop';
}

function syncInstallButton() {
  if (!els.installAppBtn) return;
  els.installAppBtn.hidden = isAppStandalone();
}

function closeInstallModal() {
  if (!els.installBackdrop) return;
  els.installBackdrop.hidden = true;
  if (els.modalBackdrop.hidden) {
    document.body.classList.remove('modal-open');
  }
}

function openInstallModal() {
  const platform = detectInstallPlatform();

  let introHtml = '';
  let stepsHtml = '';

  if (platform === 'ios') {
    introHtml = '<p class="install-intro">Sådan tilføjer du <strong>NT Køreplaner</strong> til hjemmeskærmen på iPhone eller iPad (i Safari):</p>';
    stepsHtml = `
      <ol class="install-steps">
        <li><span class="step-num">1</span><span>Tryk på <strong>Del</strong>-knappen <span class="install-key">⎙</span> nederst på skærmen i Safari.</span></li>
        <li><span class="step-num">2</span><span>Rul ned i menuen og vælg <strong>Føj til hjemmeskærm</strong>.</span></li>
        <li><span class="step-num">3</span><span>Tryk på <strong>Tilføj</strong> øverst til højre.</span></li>
      </ol>
    `;
  } else if (platform === 'android') {
    introHtml = '<p class="install-intro">Sådan tilføjer du <strong>NT Køreplaner</strong> til startskærmen på Android:</p>';
    stepsHtml = `
      <ol class="install-steps">
        <li><span class="step-num">1</span><span>Tryk på browserens menu-knap <span class="install-key">⋮</span> øverst til højre.</span></li>
        <li><span class="step-num">2</span><span>Vælg <strong>Føj til startskærm</strong> eller <strong>Installer app</strong>.</span></li>
        <li><span class="step-num">3</span><span>Bekræft med <strong>Tilføj</strong> / <strong>Installer</strong>.</span></li>
      </ol>
    `;
  } else {
    introHtml = '<p class="install-intro">Sådan installerer du <strong>NT Køreplaner</strong> som app:</p>';
    stepsHtml = `
      <ol class="install-steps">
        <li><span class="step-num">1</span><span><strong>Chrome / Edge:</strong> Klik på installations-ikonet i adresselinjen eller åbn menuen <span class="install-key">⋮</span> → <strong>Installer NT Køreplaner</strong>.</span></li>
        <li><span class="step-num">2</span><span><strong>På mobil (Android):</strong> Tryk på <span class="install-key">⋮</span> → <strong>Føj til startskærm</strong>.</span></li>
        <li><span class="step-num">3</span><span><strong>På iPhone / iPad (Safari):</strong> Tryk på <strong>Del</strong> → <strong>Føj til hjemmeskærm</strong>.</span></li>
      </ol>
    `;
  }

  els.installModalBody.innerHTML = `
    ${introHtml}
    ${stepsHtml}
    <div class="install-benefits">
      <span>✓ Åbner i fuld skærm uden adresselinje</span>
      <span>✓ Hurtig adgang direkte fra hjemmeskærmen</span>
      <span>✓ Virker også offline med gemte køreplaner</span>
    </div>
    <div class="install-modal-actions">
      <button id="installModalOkBtn" class="btn-primary" type="button">Forstået</button>
    </div>
  `;

  const okBtn = document.getElementById('installModalOkBtn');
  if (okBtn) okBtn.addEventListener('click', closeInstallModal);

  els.installBackdrop.hidden = false;
  document.body.classList.add('modal-open');
}

async function handleInstallClick() {
  if (state.deferredInstallPrompt) {
    const promptEvent = state.deferredInstallPrompt;
    state.deferredInstallPrompt = null;
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice && choice.outcome === 'accepted') {
        syncInstallButton();
      }
    } catch {
      openInstallModal();
    }
    return;
  }
  openInstallModal();
}

/* ---------- Event Listeners & Init ---------- */

function bindEvents() {
  // Search
  els.searchInput.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    els.clearSearchBtn.hidden = !state.searchQuery;
    renderOverview();
    renderSearchSuggestions();
  });

  els.searchInput.addEventListener('focus', () => {
    if (state.searchQuery.trim()) {
      renderSearchSuggestions();
    }
  });

  els.searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      if (!state.suggestionsOpen && state.searchQuery.trim()) {
        renderSearchSuggestions();
      }
      if (state.suggestionsOpen && state.visibleSuggestions.length > 0) {
        e.preventDefault();
        state.activeSuggestionIdx = (state.activeSuggestionIdx + 1) % state.visibleSuggestions.length;
        updateActiveSuggestionHighlight();
      }
    } else if (e.key === 'ArrowUp') {
      if (state.suggestionsOpen && state.visibleSuggestions.length > 0) {
        e.preventDefault();
        state.activeSuggestionIdx =
          state.activeSuggestionIdx <= 0
            ? state.visibleSuggestions.length - 1
            : state.activeSuggestionIdx - 1;
        updateActiveSuggestionHighlight();
      }
    } else if (e.key === 'Enter') {
      if (state.suggestionsOpen && state.activeSuggestionIdx >= 0) {
        e.preventDefault();
        selectSearchSuggestion(state.visibleSuggestions[state.activeSuggestionIdx]);
      } else if (state.suggestionsOpen) {
        closeSearchSuggestions();
      }
    } else if (e.key === 'Escape' && state.suggestionsOpen) {
      e.preventDefault();
      e.stopPropagation();
      closeSearchSuggestions();
    }
  });

  document.addEventListener('click', (e) => {
    if (
      state.suggestionsOpen &&
      !els.searchBox.contains(e.target) &&
      !els.searchSuggestions.contains(e.target)
    ) {
      closeSearchSuggestions();
    }
  });

  els.clearSearchBtn.addEventListener('click', () => {
    state.searchQuery = '';
    els.searchInput.value = '';
    els.clearSearchBtn.hidden = true;
    closeSearchSuggestions();
    els.searchInput.focus();
    renderOverview();
  });

  els.resetFiltersBtn.addEventListener('click', () => {
    state.searchQuery = '';
    state.activeCategory = 'all';
    state.onlyRunning = false;
    state.filterDate = getTodayNoon();
    state.areaFilter = { bybus: 'all', regional: 'all', lokal: 'all', xbus: 'all', natbus: 'all' };
    els.searchInput.value = '';
    els.clearSearchBtn.hidden = true;
    closeSearchSuggestions();
    els.catTabs.forEach((t) => t.classList.toggle('active', t.dataset.category === 'all'));
    renderOverview();
    if (state.nearbyOpen) renderNearbySection();
  });

  // "Kører i dag" operating-day filter button + date picker
  if (els.onlyRunningBtn) {
    els.onlyRunningBtn.addEventListener('click', () => {
      state.onlyRunning = !state.onlyRunning;
      if (!state.filterDate) state.filterDate = getTodayNoon();
      renderOverview();
      if (state.nearbyOpen) renderNearbySection();
    });
  }

  if (els.runningDateInput) {
    els.runningDateInput.addEventListener('click', () => {
      if (typeof els.runningDateInput.showPicker === 'function') {
        try {
          els.runningDateInput.showPicker();
        } catch {
          // ignore if browser already opened native picker
        }
      }
    });
    els.runningDateInput.addEventListener('change', (e) => {
      if (!e.target.value) return;
      state.filterDate = parseInputDate(e.target.value);
      state.onlyRunning = true;
      renderOverview();
      if (state.nearbyOpen) renderNearbySection();
    });
  }

  // GPS "Nær mig"
  els.nearMeBtn.addEventListener('click', () => {
    if (state.nearbyOpen && !state.nearbyError) {
      closeNearbySection();
    } else {
      requestUserLocation();
    }
  });

  els.nearbyRefreshBtn.addEventListener('click', () => {
    requestUserLocation();
  });

  els.nearbyCloseBtn.addEventListener('click', () => {
    closeNearbySection();
  });

  // Category tabs
  els.catTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      state.activeCategory = tab.dataset.category;
      els.catTabs.forEach((t) => t.classList.toggle('active', t === tab));
      renderOverview();
    });
  });

  // Modal controls
  els.modalCloseBtn.addEventListener('click', () => closeRouteModal());
  els.modalBackdrop.addEventListener('click', (e) => {
    if (e.target === els.modalBackdrop) closeRouteModal();
  });

  window.addEventListener('popstate', () => {
    if (!els.modalBackdrop.hidden && !location.hash.startsWith('#route=')) {
      closeRouteModal(true);
    }
  });

  if (els.modalGpsBtn) {
    els.modalGpsBtn.addEventListener('click', () => {
      if (state.currentRoute) {
        state.modalGpsDenied = false;
        requestModalGps({ manual: true });
      }
    });
  }

  els.modalFavBtn.addEventListener('click', () => {
    if (state.currentRoute) toggleFavorite(state.currentRoute.id);
  });

  els.modalPrintBtn.addEventListener('click', () => {
    const pdfUrl = state.currentRoute?.pdfUrl;
    if (pdfUrl && /\.pdf(\?|$)/i.test(pdfUrl)) {
      window.open(pdfUrl, '_blank', 'noopener,noreferrer');
    } else {
      window.print();
    }
  });

  els.dayPills.forEach((pill) => {
    pill.addEventListener('click', () => {
      if (!state.currentRoute) return;
      state.dayMode = pill.dataset.day;
      state.selectedDate = resolveDayModeDate(state.dayMode, state.currentRoute, state.currentDirIdx);
      syncDayControls();
      renderTimetable();
    });
  });

  els.modalDateInput.addEventListener('click', () => {
    if (typeof els.modalDateInput.showPicker === 'function') {
      try {
        els.modalDateInput.showPicker();
      } catch {
        // ignore if browser already opened native picker
      }
    }
  });

  els.modalDateInput.addEventListener('change', (e) => {
    if (!e.target.value || !state.currentRoute) return;
    state.dayMode = 'custom';
    state.selectedDate = parseInputDate(e.target.value);
    syncDayControls();
    renderTimetable();
  });

  els.onlyNightChk.addEventListener('change', (e) => {
    state.onlyNight = e.target.checked;
    renderTimetable();
  });

  els.onlyUpcomingChk.addEventListener('change', (e) => {
    state.onlyUpcoming = e.target.checked;
    renderTimetable();
  });

  els.stopFilterInput.addEventListener('input', (e) => {
    state.stopFilter = e.target.value;
    renderTimetable();
  });

  // Two-way sync between top horizontal scrollbar and timetable body
  if (els.modalTopScrollbar && els.modalBody) {
    els.modalTopScrollbar.addEventListener('scroll', () => {
      if (els.modalBody.scrollLeft !== els.modalTopScrollbar.scrollLeft) {
        els.modalBody.scrollLeft = els.modalTopScrollbar.scrollLeft;
      }
    }, { passive: true });
    els.modalBody.addEventListener('scroll', () => {
      if (!els.modalTopScrollbar.hidden && els.modalTopScrollbar.scrollLeft !== els.modalBody.scrollLeft) {
        els.modalTopScrollbar.scrollLeft = els.modalBody.scrollLeft;
      }
    }, { passive: true });
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(() => syncTopScrollbar()).observe(els.modalBody);
    } else {
      window.addEventListener('resize', syncTopScrollbar);
    }
  }

  // PWA "Føj til hjemmeskærm"
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.deferredInstallPrompt = e;
    syncInstallButton();
  });

  window.addEventListener('appinstalled', () => {
    state.deferredInstallPrompt = null;
    closeInstallModal();
    if (els.installAppBtn) els.installAppBtn.hidden = true;
  });

  if (els.installAppBtn) {
    els.installAppBtn.addEventListener('click', handleInstallClick);
  }
  if (els.installCloseBtn) {
    els.installCloseBtn.addEventListener('click', closeInstallModal);
  }
  if (els.installBackdrop) {
    els.installBackdrop.addEventListener('click', (e) => {
      if (e.target === els.installBackdrop) closeInstallModal();
    });
  }

  if (els.ntInfoCloseBtn) {
    els.ntInfoCloseBtn.addEventListener('click', closeNtInfoModal);
  }
  if (els.ntInfoDoneBtn) {
    els.ntInfoDoneBtn.addEventListener('click', closeNtInfoModal);
  }
  if (els.ntInfoBackdrop) {
    els.ntInfoBackdrop.addEventListener('click', (e) => {
      if (e.target === els.ntInfoBackdrop) closeNtInfoModal();
    });
  }

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && els.ntInfoBackdrop && !els.ntInfoBackdrop.hidden) {
      closeNtInfoModal();
    } else if (e.key === 'Escape' && els.installBackdrop && !els.installBackdrop.hidden) {
      closeInstallModal();
    } else if (e.key === 'Escape' && !els.modalBackdrop.hidden) {
      closeRouteModal();
    } else if (
      e.key === '/' &&
      els.modalBackdrop.hidden &&
      (!els.installBackdrop || els.installBackdrop.hidden) &&
      document.activeElement !== els.searchInput
    ) {
      e.preventDefault();
      els.searchInput.focus();
    }
  });
}

async function init() {
  loadFavorites();
  syncInstallButton();
  bindEvents();

  try {
    const res = await fetch('data/index.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    state.index = await res.json();
    state.filterDate = getTodayNoon();
    if (els.runningDateInput) {
      els.runningDateInput.min = toInputDate(parseYYYYMMDD(state.index.feedStart));
      els.runningDateInput.max = toInputDate(parseYYYYMMDD(state.index.feedEnd));
      els.runningDateInput.value = toInputDate(state.filterDate);
    }
    buildSearchSuggestionIndex(state.index.routes);

    els.feedValidity.textContent = `GTFS gyldig ${formatShortDateDa(state.index.feedStart)} – ${formatShortDateDa(
      state.index.feedEnd
    )}`;

    renderOverview();

    // Open route from URL hash if present
    const hashMatch = location.hash.match(/^#route=(.+)$/);
    if (hashMatch) {
      const routeId = decodeURIComponent(hashMatch[1]);
      if (state.index.routes.some((r) => r.id === routeId)) {
        openRouteModal(routeId, false);
      }
    }
  } catch (err) {
    els.sectionsContainer.innerHTML = `
      <div class="empty-state">
        <p class="empty-title">Kunne ikke hente køreplan-data</p>
        <p class="empty-sub">Kør <code>npm run build:data</code> og åbn siden via <code>npm run serve</code>.</p>
      </div>
    `;
    els.feedValidity.textContent = 'Ingen data indlæst';
  }
}

init();

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

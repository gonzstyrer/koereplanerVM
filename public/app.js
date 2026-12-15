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

const state = {
  index: null,
  activeCategory: 'all',
  areaFilter: { bybus: 'all', regional: 'all', lokal: 'all', xbus: 'all', natbus: 'all' },
  searchQuery: '',
  favorites: new Set(),
  routeCache: new Map(),

  // Modal state
  currentRoute: null,
  currentDirIdx: 0,
  dayMode: 'today', // 'today' | 'weekday' | 'saturday' | 'sunday' | 'custom'
  selectedDate: null, // Date object
  onlyUpcoming: false,
  onlyNight: false,
  stopFilter: '',
  selectedStopIdx: null,
};

// DOM references
const els = {
  feedValidity: document.getElementById('feedValidity'),
  searchInput: document.getElementById('searchInput'),
  clearSearchBtn: document.getElementById('clearSearchBtn'),
  catTabs: document.querySelectorAll('.cat-tab'),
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
  modalFavBtn: document.getElementById('modalFavBtn'),
  modalPrintBtn: document.getElementById('modalPrintBtn'),
  modalCloseBtn: document.getElementById('modalCloseBtn'),
  directionSwitch: document.getElementById('directionSwitch'),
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
  selectedStopBar: document.getElementById('selectedStopBar'),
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
  if (state.currentRoute && state.currentRoute.id === routeId) {
    updateModalFavButton();
  }
}

/* ---------- Route Button Rendering ---------- */

function getBadgeClass(route) {
  if (route.subtype === 'Plusbus') return 'cat-plusbus';
  if (route.isTele || route.badge === 'Telebus' || route.badge === 'Flex') return 'cat-telebus';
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
  if (b === 'telebus' || b === 'bestil' || b === 'flex') return 'tag-tele';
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

function createRouteButton(route, sectionCat = null) {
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

  if (route.category === 'lokal' || route.category === 'regional' || route.category === 'natbus' || inNatbusAsXbus) {
    const areaLine = document.createElement('div');
    areaLine.className = 'route-area-line';
    areaLine.textContent = inNatbusAsXbus ? 'Natkørsel (fre/lør nat)' : route.area;
    btn.appendChild(areaLine);
  }

  const open = () => openRouteModal(route.id, true, { onlyNight: inNatbusAsXbus });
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

function renderOverview() {
  if (!state.index) return;
  const routes = state.index.routes;
  const q = state.searchQuery.trim();

  // Filter by search first so counts reflect active search
  const searchMatched = routes.filter((r) => matchesSearch(r, q));

  document.getElementById('count-all').textContent = searchMatched.length;
  for (const cat of CATEGORY_ORDER) {
    document.getElementById(`count-${cat}`).textContent = searchMatched.filter((r) => routeMatchesCategory(r, cat)).length;
  }

  // Favorites section (shown when there are favorites matching search)
  const favRoutes = searchMatched.filter((r) => state.favorites.has(r.id));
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
    const catRoutesAll = searchMatched.filter((r) => routeMatchesCategory(r, cat));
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
  els.onlyUpcomingChk.checked = false;
  els.onlyNightChk.checked = state.onlyNight;
  els.stopFilterInput.value = '';

  if (updateHash) {
    history.pushState({ modalRoute: routeId }, '', `#route=${encodeURIComponent(routeId)}`);
  }

  try {
    const route = await loadRouteData(routeId);
    state.currentRoute = route;
    state.selectedDate = resolveDayModeDate('today', route, 0);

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
    els.modalRouteBadge.className = `modal-route-badge ${getBadgeClass(route)}`;
    els.modalRouteTitle.textContent = route.summary || `Linje ${route.shortName}`;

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

    // Notice for Telebus / Bestil
    if (route.isTele || route.badge === 'Telebus' || route.badge === 'Bestil' || route.badge === 'Flex') {
      els.modalNotice.textContent =
        'Bemærk: Dette er en telebus / bestillingsrute. Turen kører kun ved forudgående bestilling hos NT.';
      els.modalNotice.hidden = false;
    } else {
      els.modalNotice.hidden = true;
    }

    // Configure date input bounds
    els.modalDateInput.min = toInputDate(parseYYYYMMDD(route.feedStart));
    els.modalDateInput.max = toInputDate(parseYYYYMMDD(route.feedEnd));

    renderDirectionButtons();
    syncDayControls();
    renderTimetable();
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
      renderDirectionButtons();
      renderTimetable();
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
      renderDirectionButtons();
      renderTimetable();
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

function renderOperatorBar(route, activeTrips = []) {
  const ops = route && Array.isArray(route.operators) ? route.operators : [];
  if (ops.length === 0) {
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

  if (ops.length === 1) {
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

  els.modalOperatorBar.appendChild(content);

  if (route.pdfUrl) {
    const pdfLink = document.createElement('a');
    pdfLink.className = 'operator-pdf-link';
    pdfLink.href = route.pdfUrl;
    pdfLink.target = '_blank';
    pdfLink.rel = 'noopener noreferrer';
    pdfLink.textContent = 'NT PDF ↗';
    pdfLink.title = 'Åbn officiel PDF-køreplan hos NT';
    els.modalOperatorBar.appendChild(pdfLink);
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

function renderTimetable() {
  const route = state.currentRoute;
  if (!route) return;

  const dir = route.directions[state.currentDirIdx];
  const date = state.selectedDate;
  const now = new Date();
  const isToday = isSameCalendarDay(date, now);
  const nowMins = now.getHours() * 60 + now.getMinutes();

  // Filter trips active on selected date
  let activeTrips = dir.trips.filter((tr) => isServiceActiveOnDate(route.services[tr.s], date));

  if (state.onlyNight) {
    activeTrips = activeTrips.filter(isNightTrip);
  }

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
  renderSelectedStopSummary(dir, activeTrips, isToday, nowMins);

  if (activeTrips.length === 0) {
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
    els.modalBody.innerHTML = `
      <div class="no-trips-box">
        <h3>Ingen stoppesteder matchede "${escapeHtml(state.stopFilter)}"</h3>
        <p>Prøv et andet søgeord i stoppestedsfeltet.</p>
      </div>
    `;
    return;
  }

  // Determine next upcoming trip index (when viewing Today)
  let nextTripIdx = -1;
  if (isToday) {
    const refStopIdx = state.selectedStopIdx !== null ? state.selectedStopIdx : null;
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
    if (sIdx === state.selectedStopIdx) trEl.classList.add('is-selected-stop');
    if (sIdx === firstVisible || sIdx === lastVisible) trEl.classList.add('is-endpoint');

    const stopTd = document.createElement('td');
    stopTd.className = 'stop-cell';
    stopTd.textContent = dir.stops[sIdx];
    stopTd.title = `${dir.stops[sIdx]} – klik for at fremhæve`;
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

  // Smoothly align "Næste" column flush right next to sticky Stoppested column (no half-clipped column!)
  if (nextTripIdx > 0) {
    const scrollToNext = () => {
      const nextTh = table.querySelector('th[data-next-col="true"]');
      if (nextTh) {
        const stopColWidth = stopHead.offsetWidth || stopHead.getBoundingClientRect().width;
        const targetScroll = Math.max(0, nextTh.offsetLeft - stopColWidth);
        els.modalBody.scrollLeft = targetScroll;
      }
    };
    requestAnimationFrame(() => {
      scrollToNext();
      requestAnimationFrame(scrollToNext);
    });
  }
}

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

/* ---------- Event Listeners & Init ---------- */

function bindEvents() {
  // Search
  els.searchInput.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    els.clearSearchBtn.hidden = !state.searchQuery;
    renderOverview();
  });

  els.clearSearchBtn.addEventListener('click', () => {
    state.searchQuery = '';
    els.searchInput.value = '';
    els.clearSearchBtn.hidden = true;
    els.searchInput.focus();
    renderOverview();
  });

  els.resetFiltersBtn.addEventListener('click', () => {
    state.searchQuery = '';
    state.activeCategory = 'all';
    state.areaFilter = { bybus: 'all', regional: 'all', lokal: 'all', xbus: 'all', natbus: 'all' };
    els.searchInput.value = '';
    els.clearSearchBtn.hidden = true;
    els.catTabs.forEach((t) => t.classList.toggle('active', t.dataset.category === 'all'));
    renderOverview();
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

  els.modalFavBtn.addEventListener('click', () => {
    if (state.currentRoute) toggleFavorite(state.currentRoute.id);
  });

  els.modalPrintBtn.addEventListener('click', () => window.print());

  els.dayPills.forEach((pill) => {
    pill.addEventListener('click', () => {
      if (!state.currentRoute) return;
      state.dayMode = pill.dataset.day;
      state.selectedDate = resolveDayModeDate(state.dayMode, state.currentRoute, state.currentDirIdx);
      syncDayControls();
      renderTimetable();
    });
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

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !els.modalBackdrop.hidden) {
      closeRouteModal();
    } else if (e.key === '/' && els.modalBackdrop.hidden && document.activeElement !== els.searchInput) {
      e.preventDefault();
      els.searchInput.focus();
    }
  });
}

async function init() {
  loadFavorites();
  bindEvents();

  try {
    const res = await fetch('data/index.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    state.index = await res.json();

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

import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { createServer } from 'vite';
import vue from '@vitejs/plugin-vue';
import { createPinia, setActivePinia } from 'pinia';
import { createSSRApp } from 'vue';
import { createRouter, createMemoryHistory } from 'vue-router';
import { renderToString } from 'vue/server-renderer';

let server;
let useEventsStore;
let useSavedEventsStore;
let HomeView;
let EventCard;
let SaveButton;
let pinia;
let storage;

before(async () => {
  globalThis.window = { addEventListener() {}, removeEventListener() {}, localStorage: { getItem: () => null, setItem() {} } };
  server = await createServer({
    configFile: false,
    plugins: [vue()],
    resolve: { alias: { '@': new URL('../src', import.meta.url).pathname } },
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true },
  });
  ({ useEventsStore } = await server.ssrLoadModule('/src/stores/events.js'));
  ({ useSavedEventsStore } = await server.ssrLoadModule('/src/stores/savedEvents.js'));
  ({ default: HomeView } = await server.ssrLoadModule('/src/views/HomeView.vue'));
  ({ default: EventCard } = await server.ssrLoadModule('/src/components/EventCard.vue'));
  ({ default: SaveButton } = await server.ssrLoadModule('/src/components/SaveButton.vue'));
});
after(async () => { await server?.close(); delete globalThis.window; });
beforeEach(() => {
  storage = new Map();
  window.localStorage = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
  };
  pinia = createPinia();
  setActivePinia(pinia);
});

const fixture = (id = 'e_a', title = 'Event') => ({ id, title, description: 'Details', datetime: '14–15 Nov 2026', opening_hours: '10am–6pm', category: [], daterange: ['01 Jan 2000', '31 Dec 2099'], source: [], locations: [{ venue_id: 'old', name: 'Gallery' }] });
const response = (data) => ({ ok: true, json: async () => data });
function mockFeed(t, venueFetch) {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.includes('venues.json')) return venueFetch(options);
    if (url.includes('events.json')) return response([fixture()]);
    return response([]);
  });
  t.mock.method(console, 'warn', () => {});
}

function trackBackground(t, events) {
  const original = events.fetchVenues.bind(events);
  let pending;
  t.mock.method(events, 'fetchVenues', (...args) => {
    pending = original(...args);
    return pending;
  });
  return () => pending;
}

for (const stage of ['request', 'body']) {
  test(`the feed completes before a stalled venue ${stage} reaches its 15s deadline`, async (t) => {
    let expire;
    let signal;
    let finishLate;
    let timerCleared = false;
    t.mock.method(globalThis, 'setTimeout', (callback, delay) => {
      assert.equal(delay, 15000);
      expire = callback;
      return 123;
    });
    t.mock.method(globalThis, 'clearTimeout', (timer) => {
      assert.equal(timer, 123);
      timerCleared = true;
    });
    const pending = new Promise((resolve) => { finishLate = resolve; });
    mockFeed(t, (options) => {
      signal = options.signal;
      return stage === 'request' ? pending : { ok: true, json: () => pending };
    });
    const events = useEventsStore();
    const background = trackBackground(t, events);
    events.venueRedirects = { old: 'current' };
    events.venues = [{ id: 'current', name: 'Current Venue' }];
    await events.fetchEvents();
    assert.equal(signal.aborted, false);
    assert.equal(timerCleared, false);
    assert.equal(events.fetchEventsStatus, 'success');
    assert.equal(events.items[0].locations[0].venue_id, 'current');
    expire();
    await background();
    assert.equal(signal.aborted, true);
    assert.equal(timerCleared, true);
    assert.equal(events.fetchEventsStatus, 'success');
    assert.equal(events.venues[0].name, 'Current Venue');
    // An endpoint ignoring abort must not overwrite the fallback after timeout.
    const lateData = { venues: [{ id: 'late', name: 'Late' }], redirects: {} };
    finishLate(stage === 'request' ? response(lateData) : lateData);
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(events.venues[0].id, 'current');
  });
}

for (const order of ['before', 'after']) {
  test(`venue metadata arriving ${order} events normalizes venue IDs without changing saved event identities`, async (t) => {
    let releaseVenues;
    let releaseEvents;
    const venueResult = new Promise((resolve) => { releaseVenues = resolve; });
    const eventResult = new Promise((resolve) => { releaseEvents = resolve; });
    t.mock.method(globalThis, 'fetch', async (url) => {
      if (url.includes('venues.json')) return venueResult;
      if (url.includes('events.json')) return eventResult;
      return response([]);
    });
    const saved = useSavedEventsStore();
    saved.save(fixture());
    const events = useEventsStore();
    const background = trackBackground(t, events);
    const loading = events.fetchEvents();
    const metadata = response({ venues: [{ id: 'current', name: 'Current' }], redirects: { old: 'current' } });
    if (order === 'before') {
      releaseVenues(metadata);
      await background();
      releaseEvents(response([fixture()]));
      await loading;
    } else {
      releaseEvents(response([fixture()]));
      await loading;
      assert.equal(events.fetchEventsStatus, 'success');
      assert.equal(events.items[0].locations[0].venue_id, 'old');
      releaseVenues(metadata);
      await background();
    }
    assert.equal(events.items[0].locations[0].venue_id, 'current');
    assert.equal(events.eventCountsByVenueId.get('current'), 1);
    assert.equal(saved.items[0].id, 'e_a');
    assert.equal(saved.items[0].event.title, 'Event');
  });
}

test('an older optional refresh cannot overwrite a newer registry', async (t) => {
  let releaseOld;
  let oldSignal;
  const oldResult = new Promise((resolve) => { releaseOld = resolve; });
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    if (++calls === 1) {
      oldSignal = options.signal;
      return oldResult;
    }
    return response({ venues: [{ id: 'current', name: 'Current' }], redirects: { old: 'current' } });
  });
  const events = useEventsStore();
  const older = events.fetchVenues('fixture', 1);
  await events.fetchVenues('fixture', 2);
  assert.equal(oldSignal.aborted, true);
  releaseOld(response({ venues: [{ id: 'stale', name: 'Stale' }], redirects: {} }));
  await older;
  assert.equal(events.venues[0].id, 'current');
  assert.equal(events.venueRedirects.old, 'current');
});

async function renderDetail(event) {
  const app = createSSRApp(EventCard, { event });
  app.use(pinia);
  return renderToString(app);
}

async function renderSaved() {
  return renderHome('anywhere', '/saved', 'anyTime');
}

test('saved copies remain readable during errors and after leaving the feed', async () => {
  useSavedEventsStore().save(fixture());
  const events = useEventsStore();
  events.fetchEventsStatus = 'error';
  let html = await renderSaved();
  const detail = await renderDetail(useSavedEventsStore().list[0].event);
  assert.match(detail, /Details/);
  assert.match(detail, /14–15 Nov 2026/);
  assert.match(detail, /10am–6pm/);
  assert.match(detail, /Gallery/);
  assert.match(html, /Retry/);
  assert.match(html, /role="alert"/);
  assert.doesNotMatch(html, /Not in the current listings/);
  events.fetchEventsStatus = 'fetching';
  assert.match(await renderSaved(), /Checking for updates/);
  events.fetchEventsStatus = 'success';
  html = await renderSaved();
  assert.match(html, /Not in the current listings/);
  assert.match(html, /Event/);
  assert.doesNotMatch(html, /Retry/);
});

test('retry handles failure and updates saved copies on recovery', async (t) => {
  const saved = useSavedEventsStore();
  saved.save(fixture());
  const events = useEventsStore();
  let setup;
  const capture = createSSRApp({
    setup() {
      setup = HomeView.setup({}, { expose() {} });
      return () => null;
    },
  });
  capture.use(pinia);
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: {} }] });
  capture.use(router);
  await router.push('/');
  await router.isReady();
  await renderToString(capture);
  t.mock.method(console, 'error', () => {});
  t.mock.method(console, 'warn', () => {});
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => { throw new Error('offline'); });
  await setup.retryFetchEvents();
  assert.equal(events.fetchEventsStatus, 'error');
  fetchMock.mock.mockImplementation(async (url) => {
    if (url.includes('venues.json')) return response({ venues: [], redirects: {} });
    return response(url.includes('events.json') ? [fixture('e_a', 'Updated Event')] : []);
  });
  await setup.retryFetchEvents();
  assert.equal(events.fetchEventsStatus, 'success');
  assert.equal(saved.items[0].event.title, 'Updated Event');
  assert.match(await renderSaved(), /Updated Event/);
  assert.doesNotMatch(await renderSaved(), /Not in the current listings/);
});

const savedKey = 'nowinsg:savedEvents:v1';
const savedIds = () => JSON.parse(storage.get(savedKey) || '[]').map(({ id }) => id).sort();
const storageEvent = (store, key = savedKey) => store.handleStorageChange({ key, storageArea: window.localStorage });

test('filter animations preserve errors and pending network requests', async (t) => {
  useSavedEventsStore().save(fixture());
  const events = useEventsStore();
  let finishAnimation;
  t.mock.method(globalThis, 'setTimeout', (callback) => { finishAnimation = callback; return 1; });
  t.mock.method(globalThis, 'clearTimeout', () => {});
  events.fetchEventsStatus = 'error';
  events.triggerFakeLoading();
  assert.equal(finishAnimation, undefined);
  assert.equal(events.displayEventsStatus, 'error');
  assert.match(await renderSaved(), /Retry/);
  assert.doesNotMatch(await renderSaved(), /No events listed right now/);
  events.fetchEventsStatus = 'success';
  events.triggerFakeLoading();
  assert.equal(events.fetchEventsStatus, 'success');
  assert.equal(events.displayEventsStatus, 'fetching');
  events.fetchEventsStatus = 'fetching';
  finishAnimation();
  assert.equal(events.fetchEventsStatus, 'fetching');
  assert.equal(events.displayEventsStatus, 'fetching');
  events.fetchEventsStatus = 'success';
  events.triggerFakeLoading();
  events.fetchEventsStatus = 'error';
  finishAnimation();
  assert.equal(events.displayEventsStatus, 'error');
  assert.match(await renderSaved(), /Retry/);
});

test('two tabs retain independent saves and removals before storage events arrive', () => {
  const a = useSavedEventsStore(createPinia());
  const b = useSavedEventsStore(createPinia());
  a.save(fixture('a', 'A'));
  b.save(fixture('b', 'B'));
  assert.deepEqual(savedIds(), ['a', 'b']);
  a.remove('a');
  b.save(fixture('c', 'C'));
  assert.deepEqual(savedIds(), ['b', 'c']);
  storageEvent(a);
  assert.deepEqual([...a.savedIds].sort(), ['b', 'c']);
  b.remove('c');
  storageEvent(a);
  assert.deepEqual([...a.savedIds], ['b']);
});

test('storage notifications use the latest snapshot, honor clear, and ignore other keys', () => {
  const a = useSavedEventsStore();
  a.save(fixture('a', 'A'));
  const b = useSavedEventsStore(createPinia());
  b.remove('a');
  a.handleStorageChange({ key: savedKey, newValue: JSON.stringify([{ id: 'a' }]) });
  assert.equal(a.count, 0);
  a.save(fixture('b', 'B'));
  storage.delete(savedKey);
  storageEvent(a, 'unrelated');
  assert.equal(a.count, 1);
  storageEvent(a, null);
  assert.equal(a.count, 0);
});

test('events at the same venue are saved independently and legacy venue saves are ignored', () => {
  storage.set('nowinsg:starredVenues:v1', JSON.stringify([{ id: 'old', name: 'Gallery' }]));
  const saved = useSavedEventsStore();
  assert.equal(saved.count, 0);
  saved.save(fixture('e_a', 'Exhibition A'));
  assert.equal(saved.isSaved('e_b'), false);
  saved.save(fixture('e_b', 'Exhibition B'));
  assert.equal(saved.count, 2);
  saved.toggle(fixture('e_a'));
  assert.deepEqual(savedIds(), ['e_b']);
  assert.ok(storage.has('nowinsg:starredVenues:v1'));
});

test('snapshots persist across reloads, refresh by event ID, and retain the original save time', () => {
  const saved = useSavedEventsStore();
  const event = fixture();
  saved.save(event);
  const savedAt = saved.items[0].savedAt;
  event.locations[0].name = 'Mutated';
  assert.equal(saved.items[0].event.locations[0].name, 'Gallery');
  saved.refreshSnapshots([fixture('e_a', 'Updated'), fixture('e_b', 'Other')]);
  saved.refreshSnapshots([]);
  const reloaded = useSavedEventsStore(createPinia());
  assert.equal(reloaded.count, 1);
  assert.equal(reloaded.items[0].event.title, 'Updated');
  assert.equal(reloaded.items[0].savedAt, savedAt);
  assert.equal('source' in reloaded.items[0].event, false);
  assert.equal('thumbnail' in reloaded.items[0].event, false);
});

test('background snapshot refresh cannot resurrect a removal from another tab', () => {
  const a = useSavedEventsStore();
  a.save(fixture());
  const b = useSavedEventsStore(createPinia());
  b.remove('e_a');
  a.refreshSnapshots([fixture('e_a', 'Updated')]);
  assert.equal(a.count, 0);
  assert.deepEqual(savedIds(), []);
});

test('missing IDs cannot be saved and invalid stored entries are discarded', () => {
  storage.set(savedKey, JSON.stringify([null, {}, { id: 'broken' }, { id: 'e_a', event: fixture() }, { id: 'e_a', event: fixture() }]));
  const saved = useSavedEventsStore();
  assert.equal(saved.count, 1);
  saved.save({ ...fixture(), id: null });
  saved.save({ ...fixture(), id: '  ' });
  assert.equal(saved.count, 1);
});

test('failed writes remain local and replay over other tabs without resurrecting removals', (t) => {
  const a = useSavedEventsStore();
  a.save(fixture('a', 'A'));
  const b = useSavedEventsStore(createPinia());
  t.mock.method(console, 'warn', () => {});
  const writer = t.mock.method(window.localStorage, 'setItem', () => { throw new Error('quota'); });
  a.remove('a');
  a.save(fixture('b', 'B'));
  assert.deepEqual([...a.savedIds], ['b']);
  writer.mock.restore();
  b.save(fixture('c', 'C'));
  storageEvent(a);
  assert.deepEqual([...a.savedIds].sort(), ['b', 'c']);
  a.save(fixture('d', 'D'));
  assert.deepEqual(savedIds(), ['b', 'c', 'd']);
});

test('malformed or unreadable storage keeps local saves usable', (t) => {
  const a = useSavedEventsStore();
  a.save(fixture('a', 'A'));
  t.mock.method(console, 'warn', () => {});
  storage.set(savedKey, '{');
  storageEvent(a);
  assert.equal(a.isSaved('a'), true);
  t.mock.method(window.localStorage, 'getItem', () => { throw new Error('denied'); });
  a.save(fixture('b', 'B'));
  assert.deepEqual([...a.savedIds].sort(), ['a', 'b']);
});

async function renderHome(
  activeLocation,
  path = '/',
  activeTimeRange = 'thisWeekend',
  activeCategories = [],
  extra = {}
) {
  const app = createSSRApp(HomeView, { activeTimeRange, activeCategories, activeLocation, ...extra });
  app.use(pinia);
  app.component('VMenu', { template: '<div><slot /><slot name="popper" /></div>' });
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: {} }, { path: '/saved', component: {} }] });
  app.use(router);
  await router.push(path);
  await router.isReady();
  return renderToString(app);
}

test('each listing opens the shared dialog and keeps long details out of the feed', async () => {
  const events = useEventsStore();
  events.items = [
    { ...fixture('a', 'First show'), description: 'First description' },
    { ...fixture('b', 'Second show'), description: 'Second description' },
  ];
  events.fetchEventsStatus = 'success';
  const html = await renderHome('anywhere', '/', 'anyTime');
  assert.equal((html.match(/data-event-card/g) || []).length, 2);
  assert.equal((html.match(/aria-haspopup="dialog"/g) || []).length, 2);
  assert.equal((html.match(/<dialog/g) || []).length, 1);
  assert.match(html, /<h2[^>]*tabindex="-1"[^>]*autofocus[^>]*>Event details<\/h2>/);
  assert.doesNotMatch(html, /<button[^>]*autofocus/);
  assert.match(html, /First show/);
  assert.match(html, /Second show/);
  assert.doesNotMatch(html, /First description|Second description|10am–6pm/);
  const detail = await renderDetail(events.items[1]);
  assert.match(detail, /Second description/);
  assert.match(detail, /10am–6pm/);
  assert.doesNotMatch(detail, /First description/);
});

test('saved feed filters by event identity, not shared venue, and cards have one save control', async () => {
  const events = useEventsStore();
  events.items = [fixture('e_a', 'Exhibition A'), fixture('e_b', 'Exhibition B')];
  events.fetchEventsStatus = 'success';
  useSavedEventsStore().save(events.items[0]);
  const html = await renderHome('anywhere', '/saved');
  assert.match(html, /Exhibition A/);
  assert.doesNotMatch(html, /Exhibition B/);
  assert.equal((html.match(/aria-label="Saved"/g) || []).length, 1);
  assert.doesNotMatch(html, /Star Gallery|saved venues|arrow-up-right|Open event in a new tab/i);
  const all = await renderHome('anywhere');
  assert.equal((all.match(/aria-label="Save"/g) || []).length, 1);
});

test('save button exposes short labels and disables saving without an event ID', async () => {
  const renderButton = async (event) => {
    const app = createSSRApp(SaveButton, { event });
    app.use(pinia);
    return renderToString(app);
  };
  assert.match(await renderButton(fixture()), /aria-label="Save"/);
  useSavedEventsStore().save(fixture());
  const html = await renderButton(fixture());
  assert.match(html, /aria-label="Saved"/);
  assert.match(html, /aria-pressed="true"/);
  const missing = await renderButton({ ...fixture(), id: null });
  assert.match(missing, /disabled/);
  assert.match(missing, /Save unavailable/);
});

test('saved events expire at Singapore midnight after applying feed updates', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-13T15:59:59Z') });
  const saved = useSavedEventsStore();
  saved.save({ ...fixture('single'), daterange: ['2026-12-13', '2026-12-13'] });
  saved.save({ ...fixture('multi'), daterange: ['01 Dec 2026', '13 Dec 2026'] });
  saved.save({ ...fixture('extended'), daterange: ['01 Dec 2026', '13 Dec 2026'] });
  saved.save({ ...fixture('unknown'), daterange: null });
  saved.save(fixture('missing'));
  assert.equal(saved.count, 5);
  t.mock.timers.tick(1000);
  saved.refreshSnapshots([fixture('extended')]);
  assert.equal(saved.count, 3);
  assert.deepEqual(savedIds(), ['extended', 'missing', 'unknown']);
});

test('saved list is independent of Explore filters and excludes past events', async () => {
  const events = useEventsStore();
  const saved = useSavedEventsStore();
  const past = { ...fixture('e_past', 'Past exhibition'), category: ['Arts'], daterange: ['01 Jan 2001', '02 Jan 2001'] };
  const current = { ...fixture('e_now', 'Current exhibition'), category: ['Music'] };
  saved.save(past);
  saved.save(current);
  events.items = [current];
  events.fetchEventsStatus = 'success';
  const anyTime = await renderHome('anywhere', '/saved', 'anyTime');
  assert.match(anyTime, /data-event-card/);
  assert.doesNotMatch(anyTime, /Past exhibition|Past events/);
  assert.match(anyTime, /Current exhibition/);

  assert.doesNotMatch(anyTime, /Your list/);
  const narrowed = await renderHome('East', '/saved', 'today', ['Music'], { search: 'no matches' });
  assert.doesNotMatch(narrowed, /Past exhibition/);
  assert.match(narrowed, /Current exhibition/);
});

test('Explore combines search, a custom date, OR categories, and radius', async () => {
  const events = useEventsStore();
  const restricted = { name: 'Bugis Junction', approximate_gps: { lat: 1.299, lng: 103.856 } };
  events.items = [
    { ...fixture('e_match', 'Market workshop'), category: ['Markets'], locations: [restricted], daterange: ['2026-12-04', '2026-12-07'] },
    { ...fixture('e_date', 'Outside date'), category: ['Music'], locations: [restricted], daterange: ['2026-12-03', '2026-12-03'] },
    { ...fixture('e_search', 'Unrelated'), category: ['Music'], locations: [{ name: 'Other', approximate_gps: restricted.approximate_gps }], daterange: ['2026-12-05', '2026-12-05'] },
    { ...fixture('e_area', 'Outside map radius'), category: ['Music'], locations: [{ ...restricted, approximate_gps: { lat: 1.44, lng: 103.8 } }], daterange: ['2026-12-05', '2026-12-05'] },
  ];
  events.fetchEventsStatus = 'success';
  const html = await renderHome('map', '/', 'custom', ['Music', 'Markets'], {
    search: 'bugis',
    startDate: '2026-12-05',
    areaSelection: { point: restricted.approximate_gps, radius: 1 },
  });
  assert.match(html, /Market workshop/);
  assert.doesNotMatch(html, /Outside date|Outside map radius|Unrelated/);
});

test('error state renders unscaled with role="alert" and Try again retry button', async () => {
  const events = useEventsStore();
  events.fetchEventsStatus = 'error';
  const html = await renderHome('anywhere', '/');
  assert.match(html, /role="alert"/);
  assert.match(html, /There was an error loading this page\./);
  assert.match(html, /Try again/);
  assert.doesNotMatch(html, /scale-125[^"]*There was an error loading this page/);
});

test('event card displays explicit datetime (not 1970), venue name, and source titles', async () => {
  const events = useEventsStore();
  events.sources = [{ title: 'Visit Singapore', url: 'https://www.visitsingapore.com' }];
  events.items = [
    {
      id: 'e_sentinel',
      title: 'Snowfall Show',
      description: 'Festive lights and snow.',
      datetime: 'Until 03 Jan 2027',
      daterange: ['01 Jan 1970', '03 Jan 2027'],
      category: ['Festive'],
      source: [0],
      locations: [{ name: 'Changi Airport T3', approximate_region: 'East', approximate_nearest_mrt: 'Changi Airport (CG2)' }],
    },
  ];
  events.fetchEventsStatus = 'success';
  const html = await renderDetail(events.items[0]);
  assert.match(html, /Until 03 Jan 2027/);
  assert.doesNotMatch(html, /1 Jan 1970/);
  assert.match(html, /Changi Airport T3/);
  assert.match(html, /Visit Singapore/);
});

test('Google Maps precedes the website action when a venue link is available', async () => {
  const event = { ...fixture(), link: 'https://example.com/show' };
  assert.doesNotMatch(await renderDetail(event), /Open in Google Maps/);
  event.locations[0].google_maps_url = 'https://maps.google.com/?q=Gallery';
  const html = await renderDetail(event);
  assert.match(html, /href="https:\/\/maps.google.com\/\?q=Gallery"[^>]*aria-label="Navigate to Gallery in Google Maps".*Visit event website/s);
  const mapsOnly = await renderDetail({ ...event, link: null });
  assert.match(mapsOnly, />Open in Google Maps<\/span>/);
  assert.doesNotMatch(mapsOnly, /Visit event website/);
});

test('separate location rows retain their addresses and MRT without bullet indentation', async () => {
  const event = fixture();
  event.locations = [{ name: 'Gallery 1, Gallery 2, 1 St Andrew’s Road', google_maps_url: 'https://maps.google.com/?q=Gallery' }];
  const single = await renderDetail(event);
  assert.match(single, /Gallery 1, Gallery 2, 1 St Andrew’s Road/);
  assert.doesNotMatch(single, /list-disc/);
  event.locations.push(null, {
    name: 'Shaw Centre, Level 2',
    approximate_nearest_mrt: 'Orchard (NS22)',
    google_maps_url: 'https://maps.google.com/?q=Shaw',
  });
  const html = await renderDetail(event);
  const list = html.match(/<ul[^>]*aria-label="Event locations".*?<\/ul>/s)[0];
  assert.match(html, /2 locations/);
  assert.doesNotMatch(list, /list-disc|pl-4/);
  assert.equal((list.match(/<a href=/g) || []).length, 2);
  assert.doesNotMatch(html, /aria-label="Navigate to Gallery 1 in Google Maps"/);
  assert.equal((list.match(/<li\b/g) || []).length, 2);
  assert.match(list, /Gallery 1, Gallery 2, 1 St Andrew’s Road/);
  assert.match(list, /href="https:\/\/maps.google.com\/\?q=Shaw".*Shaw Centre, Level 2.*NS22.*Orchard/s);
});

test('event details show every opening time without expanding a control', async () => {
  const html = await renderDetail({
    ...fixture(),
    opening_hours: 'Mon–Thu 10am–6pm\nFri–Sat 10am–9pm\n\nSun 11am–5pm',
  });
  assert.match(html, /Mon–Thu 10am–6pm.*Fri–Sat 10am–9pm.*Sun 11am–5pm/s);
  assert.doesNotMatch(html, /more opening times/);
});

test('event gallery loads only the responsive cover and shows organiser, tickets and article without a venue homepage', async () => {
  const { normalizeMedia } = await import('../src/utils/eventMedia.js');
  const event = {
    ...fixture(), link: 'https://editor.example/show', thumbnail: 'cover.webp',
    links: { kind: 'editorial', tickets: 'https://tickets.example/show', venue: 'https://gallery.example/' },
    socials: [{platform:'Instagram',entity:'organiser',type:'profile',url:'https://instagram.com/gallery/'}],
    images: [
      {cover:'cover.webp',small:'small.webp',large:'full.webp',alt:'Lanterns by the river'},
      {large:'second.webp',alt:'Fireworks'},
    ],
  };
  const html = await renderDetail({...event,...normalizeMedia(event, 'https://data.example/latest')});
  assert.match(html, /small.webp 480w, https:\/\/data.example\/latest\/cover.webp 960w/);
  assert.match(html, /Lanterns by the river/);
  assert.match(html, /Photo 1 of 2/);
  assert.doesNotMatch(html, /aria-label="Previous photo"/);
  assert.match(html, /aria-label="Next photo"/);
  const single = await renderDetail({...event, images: event.images.slice(0, 1)});
  assert.doesNotMatch(single, /Previous photo|Next photo/);
  assert.doesNotMatch(html, /full.webp|second.webp/);
  assert.match(html, /Organiser’s Instagram/);
  assert.match(html, /Get tickets/);
  assert.doesNotMatch(html, /Venue ↗|gallery\.example/);
  assert.match(html, /Read article/);
});

test('unsafe links and paths are discarded and legacy thumbnails still work', async () => {
  const { normalizeMedia } = await import('../src/utils/eventMedia.js');
  const media = normalizeMedia({
    link:'javascript:alert(0)', links:{tickets:'data:text/html,x'}, thumbnail:'a_B-12.jpg',
    images:[null,{large:'../private.jpg'}], socials:[{platform:'X',url:'javascript:void(0)'}],
  }, 'https://data.example/latest');
  assert.equal(media.thumbnail, 'https://data.example/latest/a_B-12.jpg');
  assert.equal(media.link, null);
  assert.equal(media.links.tickets, null);
  assert.deepEqual(media.images, []);
  assert.deepEqual(media.socials, []);
  const html = await renderDetail({...fixture(),...media});
  assert.match(html,/a_B-12.jpg/);
  assert.doesNotMatch(html,/Photo 1 of|Next photo/);
});

test('tickets remain secondary even when selected as the only destination', async () => {
  const { normalizeMedia } = await import('../src/utils/eventMedia.js');
  const ticket = 'https://tickets.example/show';
  for (const links of [{kind:'tickets'}, {kind:'official', tickets:ticket}, {kind:'tickets', official:ticket}]) {
    const media = normalizeMedia({link:ticket, links}, 'https://data.example');
    assert.equal(media.link, null);
    const html = await renderDetail({...fixture(), ...media});
    assert.equal(html.split(ticket).length, 2);
    assert.match(html, /Get tickets/);
    assert.doesNotMatch(html, /Visit event website|ticket-stub/);
  }
  const media = normalizeMedia({link:ticket, links:{kind:'tickets', official:'https://show.example/'}}, 'https://data.example');
  const html = await renderDetail({...fixture(), ...media});
  assert.match(html, /Visit event website.*Get tickets/s);
});

test('the listing and details use the same countdown badge after the date', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-12T04:00:00Z') });
  const { default: EventFeed } = await server.ssrLoadModule('/src/components/EventFeed.vue');
  const event = { ...fixture(), datetime: '28 Nov – 13 Dec 2026', daterange: ['28 Nov 2026', '13 Dec 2026'] };
  const listing = await renderToString(createSSRApp(EventFeed, { groups: [{ items: [event] }] }).use(pinia));
  const detail = await renderDetail(event);
  const badge = html => html.match(/<span class="([^"]*bg-accent-soft[^"]*)"[^>]*><i [^>]*data-name="clock".*?Ends tomorrow\s*<\/span>/s)?.[1];
  assert.ok(badge(listing));
  assert.equal(badge(detail), badge(listing));
  for (const html of [listing, detail]) assert.match(html, /13 Dec.*Ends tomorrow/s);
});

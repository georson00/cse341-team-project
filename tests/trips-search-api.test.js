// W06 Trips API – Task 3: pagination, filter and keyword search tests for GET /api/trips.
// tests/setup.js resets the temporary database and restores the 6 seeded trips
// before every test. Tests that need more than one full page insert extra
// trips themselves, so no test depends on data created by another test.
import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { getDb } from '../src/db/connect.js';

const MAX_PER_PAGE = 10; // default limit for GET /api/trips

const ids = (response) => response.body.trips.map((trip) => trip.id);

// Checks the pagination metadata the same way for every request.
const expectPagination = (response, { page, limit = MAX_PER_PAGE, totalItems }) => {
  const totalPages = Math.ceil(totalItems / limit);

  expect(response.body.pagination).toEqual({
    page,
    limit,
    totalItems,
    totalPages,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1
  });
};

// Inserts `count` extra trips into the temporary database for this test only.
// Names are zero-padded ("Extra Trip 01") so they sort in a predictable order.
const addExtraTrips = async (count, { region = 'central', bestSeason = 'summer' } = {}) => {
  const extraTrips = Array.from({ length: count }, (_, index) => {
    const number = String(index + 1).padStart(2, '0');
    return {
      id: `extra-trip-${number}`,
      name: `Extra Trip ${number}`,
      description: 'Extra trip inserted by the pagination tests.',
      region,
      bestSeason
    };
  });
  await getDb().collection('trips').insertMany(extraTrips);
};

describe('GET /api/trips pagination', () => {
  test('returns a full first page and a last page with fewer than the maximum', async () => {
    await addExtraTrips(12); // 6 seeded + 12 = 18 trips -> 10 + 8

    const page1 = await request(app).get('/api/trips?page=1');
    const page2 = await request(app).get('/api/trips?page=2');

    expect(page1.status).toBe(200);
    expect(page1.body.trips).toHaveLength(MAX_PER_PAGE);
    expectPagination(page1, { page: 1, totalItems: 18 });

    expect(page2.status).toBe(200);
    expect(page2.body.trips).toHaveLength(8);
    expectPagination(page2, { page: 2, totalItems: 18 });
  });

  test('keeps name order across pages without repeating a trip', async () => {
    await addExtraTrips(12);

    const page1 = await request(app).get('/api/trips?page=1');
    const page2 = await request(app).get('/api/trips?page=2');
    const names = [...page1.body.trips, ...page2.body.trips].map((trip) => trip.name);

    expect(new Set(names).size).toBe(18);
    expect(names).toEqual([...names].sort());
  });

  test('returns every seeded trip on one page when there are fewer than 10', async () => {
    const response = await request(app).get('/api/trips');

    expect(response.body.trips).toHaveLength(6);
    expectPagination(response, { page: 1, totalItems: 6 });
  });

  test('uses a custom limit for the page size', async () => {
    const response = await request(app).get('/api/trips?limit=4&page=2');

    expect(ids(response)).toEqual(['sakura-valley', 'winter-wetlands']);
    expectPagination(response, { page: 2, limit: 4, totalItems: 6 });
  });

  test('returns an empty page with real metadata when the page is past the end', async () => {
    const response = await request(app).get('/api/trips?page=3');

    expect(response.status).toBe(200);
    expect(response.body.trips).toEqual([]);
    expectPagination(response, { page: 3, totalItems: 6 });
  });
});

describe('GET /api/trips filters', () => {
  test('region returns only trips in that region and counts only those', async () => {
    const response = await request(app).get('/api/trips?region=central');

    expect(ids(response)).toEqual(['alpine-panorama', 'gorge-explorer']);
    expect(response.body.filters).toEqual({ region: 'central', season: null, q: null });
    expectPagination(response, { page: 1, totalItems: 2 });
  });

  test('season returns only trips whose best season matches', async () => {
    const response = await request(app).get('/api/trips?season=autumn');

    expect(ids(response)).toEqual(['alpine-panorama', 'gorge-explorer', 'romantic-gorge']);
    expect(response.body.trips.every((trip) => trip.bestSeason === 'autumn')).toBe(true);
    expectPagination(response, { page: 1, totalItems: 3 });
  });

  test('pages through filtered results, with a last page smaller than the maximum', async () => {
    await addExtraTrips(12, { region: 'kansai' }); // 2 seeded + 12 = 14 kansai trips

    const page1 = await request(app).get('/api/trips?region=kansai&page=1');
    const page2 = await request(app).get('/api/trips?region=kansai&page=2');

    expect(page1.body.trips).toHaveLength(MAX_PER_PAGE);
    expect(page2.body.trips).toHaveLength(4);
    expectPagination(page2, { page: 2, totalItems: 14 });
    for (const trip of [...page1.body.trips, ...page2.body.trips]) {
      expect(trip.region).toBe('kansai');
    }
  });

  test('filter options still list every region when a filter is applied', async () => {
    const response = await request(app).get('/api/trips?region=hokkaido');

    expect(response.body.filterOptions.regions).toEqual(['central', 'hokkaido', 'kansai', 'northern']);
  });
});

describe('GET /api/trips keyword search', () => {
  test('matches a keyword in the trip name, ignoring case', async () => {
    const response = await request(app).get('/api/trips?q=SAKURA');

    expect(ids(response)).toEqual(['sakura-valley']);
    expect(response.body.filters.q).toBe('SAKURA');
  });

  test('matches a keyword that only appears in the description', async () => {
    // "cranes" is only in the Winter Wetlands description, not in any name.
    const response = await request(app).get('/api/trips?q=cranes');

    expect(ids(response)).toEqual(['winter-wetlands']);
  });

  test('finds trips that match in either the name or the description', async () => {
    // "Kurobe Gorge Explorer" (name) and "...historic Kyoto gorges." (description).
    const response = await request(app).get('/api/trips?q=gorge');

    expect(ids(response)).toEqual(['gorge-explorer', 'romantic-gorge']);
    expectPagination(response, { page: 1, totalItems: 2 });
  });

  test('combines region, season and keyword', async () => {
    const response = await request(app).get('/api/trips?region=central&season=autumn&q=gorge');

    expect(ids(response)).toEqual(['gorge-explorer']);
    expect(response.body.filters).toEqual({ region: 'central', season: 'autumn', q: 'gorge' });
  });
});

describe('GET /api/trips with no matches', () => {
  test('returns an empty list and zero totals for a keyword that matches nothing', async () => {
    const response = await request(app).get('/api/trips?q=zzzz');

    expect(response.status).toBe(200);
    expect(response.body.trips).toEqual([]);
    expectPagination(response, { page: 1, totalItems: 0 });
  });

  test('returns an empty list when the region and season never appear together', async () => {
    const response = await request(app).get('/api/trips?region=hokkaido&season=summer');

    expect(response.status).toBe(200);
    expect(response.body.trips).toEqual([]);
    expect(response.body.filters).toEqual({ region: 'hokkaido', season: 'summer', q: null });
    expectPagination(response, { page: 1, totalItems: 0 });
  });
});

describe('GET /api/trips query validation', () => {
  test.each([
    ['page=0', 'page must be an integer of at least 1'],
    ['limit=51', 'limit must be an integer between 1 and 50'],
    ['season=monsoon', 'season must be one of: spring, summer, autumn, winter'],
    ['region=kansai!', 'region may only contain letters, numbers and dashes (max 40 characters)'],
    [`q=${'a'.repeat(101)}`, 'q must be 100 characters or fewer']
  ])('returns 400 with details for ?%s', async (query, message) => {
    const response = await request(app).get(`/api/trips?${query}`);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: 'Invalid query parameters', details: [message] });
  });
});

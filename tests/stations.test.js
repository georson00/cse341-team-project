
import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { getDb } from '../src/db/connect.js';

describe('GET /api/stations', () => {
  test('returns stations with pagination metadata', async () => {
    const response = await request(app).get('/api/stations');

    expect(response.status).toBe(200);
    expect(response.body.stations).toHaveLength(10);

    expect(response.body.pagination).toEqual({
      page: 1,
      limit: 10,
      totalItems: 12,
      totalPages: 2,
      hasNextPage: true,
      hasPrevPage: false,
    });
  });

  test('returns the seeded stations', async () => {
    const response = await request(app).get('/api/stations');

    expect(response.status).toBe(200);
    expect(response.body.stations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'nagoya',
          name: 'Nagoya Station',
        }),
      ])
    );
  });

  test('supports pagination', async () => {
    const page1 = await request(app).get('/api/stations?page=1&limit=6');
    const page2 = await request(app).get('/api/stations?page=2&limit=6');

    expect(page1.status).toBe(200);
    expect(page2.status).toBe(200);
    expect(page1.body.stations).toHaveLength(6);
    expect(page2.body.stations).toHaveLength(6);

    const page1Ids = page1.body.stations.map(station => station.id);
    const page2Ids = page2.body.stations.map(station => station.id);

    expect(new Set([...page1Ids, ...page2Ids]).size).toBe(12);

    expect(page1.body.pagination.hasNextPage).toBe(true);
    expect(page1.body.pagination.hasPrevPage).toBe(false);

    expect(page2.body.pagination.hasNextPage).toBe(false);
    expect(page2.body.pagination.hasPrevPage).toBe(true);
  });

  test('returns 400 for invalid pagination', async () => {
    const response = await request(app).get('/api/stations?page=0');

    expect(response.status).toBe(400);
  });

  test('returns a station added to the test database', async () => {
    await getDb().collection('stations').insertOne({
      id: 'test-station',
      name: 'Test Station',
      prefecture: 'Test Prefecture',
      region: 'test',
      facilities: [],
      description: 'A test station',
    });

    const response = await request(app).get('/api/stations?limit=50');

    expect(response.status).toBe(200);
    expect(response.body.stations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'test-station',
          name: 'Test Station',
        }),
      ])
    );
  });

  test('returns an empty array when the page exceeds the last page', async () => {
    const response = await request(app).get('/api/stations?page=3&limit=6');

    expect(response.status).toBe(200);
    expect(response.body.stations).toEqual([]);
    expect(response.body.pagination).toEqual({
      page: 3,
      limit: 6,
      totalItems: 12,
      totalPages: 2,
      hasNextPage: false,
      hasPrevPage: true,
    });
  });

  test.each([
    'page=-1',
    'page=1.5',
    'page=abc',
    'page=',
    'page=1&page=2',
    'limit=0',
    'limit=-1',
    'limit=1.5',
    'limit=abc',
    'limit=51',
  ])('rejects invalid pagination parameter: %s', async query => {
    const response = await request(app).get(`/api/stations?${query}`);

    expect(response.status).toBe(400);
    expect(response.body.error).toBe('Invalid pagination parameter');
  });

  test('returns correct pagination metadata when no stations exist', async () => {
    await getDb().collection('stations').deleteMany({});

    const response = await request(app).get('/api/stations');

    expect(response.status).toBe(200);
    expect(response.body.stations).toEqual([]);
    expect(response.body.pagination).toEqual({
      page: 1,
      limit: 10,
      totalItems: 0,
      totalPages: 0,
      hasNextPage: false,
      hasPrevPage: false,
    });
  });
});

describe('GET /api/stations/:id', () => {
  test('returns a station by ID', async () => {
    const response = await request(app).get('/api/stations/nagoya');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      id: 'nagoya',
      name: 'Nagoya Station',
    });
  });

  test('returns 404 for a missing station', async () => {
    const response = await request(app).get('/api/stations/not-a-station');

    expect(response.status).toBe(404);
    expect(response.body).toHaveProperty('error');
  });
});

describe('GET /api/stations/:id/trips', () => {
  test('returns trips arriving at the specified station', async () => {
    const response = await request(app).get('/api/stations/toyama/trips');

    expect(response.status).toBe(200);
    expect(response.body.station.id).toBe('toyama');

    expect(response.body.trips).toEqual([
      expect.objectContaining({
        id: 'alpine-panorama',
        endStation: 'toyama',
      }),
    ]);
  });

  test('returns an empty trips array for a station without associated trips', async () => {
    await getDb().collection('stations').insertOne({
      id: 'isolated-station',
      name: 'Isolated Station',
      prefecture: 'Test Prefecture',
      region: 'test',
      facilities: [],
      description: 'Station without associated trips',
    });

    const response = await request(app).get(
      '/api/stations/isolated-station/trips'
    );

    expect(response.status).toBe(200);
    expect(response.body.station.id).toBe('isolated-station');
    expect(response.body.trips).toEqual([]);
  });
});

describe('GET /api/trips/:id/stations', () => {
  test('returns a trip with its origin and destination stations', async () => {
    const response = await request(app).get(
      '/api/trips/alpine-panorama/stations'
    );

    expect(response.status).toBe(200);
    expect(response.body.trip.id).toBe('alpine-panorama');
    expect(response.body.startStation.id).toBe('nagoya');
    expect(response.body.endStation.id).toBe('toyama');
  });

  test('returns 404 for a missing trip', async () => {
    const response = await request(app).get(
      '/api/trips/not-a-trip/stations'
    );

    expect(response.status).toBe(404);
  });
});

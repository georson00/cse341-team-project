// W06 Trips API – Task 1: read tests for GET /api/trips and GET /api/trips/:id.
// tests/setup.js resets the temporary database and restores the seeded trips
// before every test, so each test starts from the same known data.
import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';

// Fields every trip in the API response should include.
const TRIP_FIELDS = [
  'id',
  'name',
  'description',
  'region',
  'startStation',
  'endStation',
  'duration',
  'distance',
  'highlights',
  'bestSeason'
];

// Seeded trip slugs (stable values from src/db/seeds/trips.json), in name order.
const SEEDED_TRIP_IDS_BY_NAME = [
  'alpine-panorama', // Alpine Panorama Express
  'coastal-breeze', // Coastal Breeze Line
  'gorge-explorer', // Kurobe Gorge Explorer
  'romantic-gorge', // Sagano Romantic Train
  'sakura-valley', // Sakura Valley Limited
  'winter-wetlands' // Winter Wetlands Steam Train
];

describe('GET /api/trips', () => {
  test('returns 200 with every seeded trip as JSON', async () => {
    const response = await request(app).get('/api/trips');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('application/json');
    expect(response.body.trips).toBeInstanceOf(Array);
    expect(response.body.trips.map((trip) => trip.id)).toEqual(SEEDED_TRIP_IDS_BY_NAME);
  });

  test('includes the important fields for every trip', async () => {
    const response = await request(app).get('/api/trips');

    for (const trip of response.body.trips) {
      for (const field of TRIP_FIELDS) {
        expect(trip, `${trip.id} is missing "${field}"`).toHaveProperty(field);
      }
    }
  });

  test('returns the known data for a seeded trip in the list', async () => {
    const response = await request(app).get('/api/trips');
    const alpine = response.body.trips.find((trip) => trip.id === 'alpine-panorama');

    expect(alpine).toMatchObject({
      name: 'Alpine Panorama Express',
      region: 'central',
      startStation: 'nagoya',
      endStation: 'toyama',
      bestSeason: 'autumn'
    });
  });

  test('does not require signing in', async () => {
    // request(app) has no session cookie, like a first-time visitor.
    const response = await request(app).get('/api/trips');

    expect(response.status).toBe(200);
  });
});

describe('GET /api/trips/:id', () => {
  test('returns 200 with every field of a known seeded trip', async () => {
    const response = await request(app).get('/api/trips/alpine-panorama');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('application/json');
    expect(response.body).toMatchObject({
      id: 'alpine-panorama',
      name: 'Alpine Panorama Express',
      description: 'Journey through the Japanese Alps with stunning mountain views and traditional villages.',
      region: 'central',
      startStation: 'nagoya',
      endStation: 'toyama',
      duration: '4.5 hours',
      distance: 180,
      highlights: ['Mount Tateyama views', 'Hida River gorge', 'Traditional alpine villages'],
      bestSeason: 'autumn',
      operatingMonths: [4, 5, 6, 7, 8, 9, 10, 11]
    });
  });

  test('returns the trip that matches the requested id', async () => {
    const response = await request(app).get('/api/trips/sakura-valley');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      id: 'sakura-valley',
      name: 'Sakura Valley Limited',
      region: 'kansai',
      bestSeason: 'spring'
    });
  });

  test('returns 404 with a JSON error for a trip id that does not exist', async () => {
    const response = await request(app).get('/api/trips/does-not-exist');

    expect(response.status).toBe(404);
    expect(response.headers['content-type']).toContain('application/json');
    expect(response.body).toEqual({ error: 'Trip not found' });
  });

  test('returns 404 for a MongoDB ObjectId, because trips are looked up by their slug', async () => {
    const response = await request(app).get('/api/trips/665f1c2e9b1e8a0012345678');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'Trip not found' });
  });
});

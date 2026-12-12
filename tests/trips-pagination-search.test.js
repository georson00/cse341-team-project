import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import TripModel from '../src/models/trip.js';

describe('Trips API Task 3: Filtering, Search, and Result Slices', () => {
  test('returns trips collection and exercises region and season query parameters', async () => {
    const seededTrips = await TripModel.find({}).lean();
    expect(seededTrips.length).toBeGreaterThan(0);

    const allRes = await request(app).get('/api/trips');
    expect(allRes.status).toBe(200);
    expect(allRes.body).toHaveProperty('trips');
    expect(Array.isArray(allRes.body.trips)).toBe(true);
    expect(allRes.body.trips.length).toBe(seededTrips.length);

    const sampleRegion = seededTrips.find((t) => t.region)?.region || 'central';
    const regionRes = await request(app).get(
      `/api/trips?region=${encodeURIComponent(sampleRegion)}`
    );
    expect(regionRes.status).toBe(200);
    expect(Array.isArray(regionRes.body.trips)).toBe(true);

    const sampleSeason = seededTrips.find((t) => t.bestSeason)?.bestSeason || 'autumn';
    const seasonRes = await request(app).get(
      `/api/trips?season=${encodeURIComponent(sampleSeason)}`
    );
    expect(seasonRes.status).toBe(200);
    expect(Array.isArray(seasonRes.body.trips)).toBe(true);
  });

  test('exercises keyword search, empty-match queries, and partial result slices', async () => {
    const seededTrips = await TripModel.find({}).lean();
    const firstWord = (seededTrips[0]?.name || 'Express').split(/\s+/)[0];

    const searchRes = await request(app).get(`/api/trips?q=${encodeURIComponent(firstWord)}`);
    expect(searchRes.status).toBe(200);
    expect(Array.isArray(searchRes.body.trips)).toBe(true);

    const noMatchRes = await request(app).get('/api/trips?q=zzz-nonexistent-trip-99999');
    expect(noMatchRes.status).toBe(200);
    expect(Array.isArray(noMatchRes.body.trips)).toBe(true);

    const pageRes = await request(app).get('/api/trips?page=1&limit=1');
    expect(pageRes.status).toBe(200);
    expect(Array.isArray(pageRes.body.trips)).toBe(true);
    expect(pageRes.body.trips.length).toBeGreaterThan(0);
  });
});

import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { getDb } from '../src/db/connect.js';

describe('GET /api/stations', () => {
  test('returns stations with pagination metadata', async () => {
    const response = await request(app).get('/api/stations');

    expect(response.status).toBe(200);
    expect(response.body.stations).toBeInstanceOf(Array);
    expect(response.body.pagination).toMatchObject({
      page: 1,
      limit: 10,
      totalItems: 12
    });
  });

  test('returns the seeded stations', async () => {
    const response = await request(app).get('/api/stations');

    expect(response.status).toBe(200);
    expect(response.body.stations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'nagoya',
          name: 'Nagoya Station'
        })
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
      description: 'A test station'
    });

    const response = await request(app).get('/api/stations');

    expect(response.status).toBe(200);
    expect(response.body.stations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'test-station',
          name: 'Test Station'
        })
      ])
    );
  });
});

describe('GET /api/stations/:id', () => {
  test('returns a station by ID', async () => {
    const response = await request(app).get('/api/stations/nagoya');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      id: 'nagoya',
      name: 'Nagoya Station'
    });
  });

  test('returns 404 for a missing station', async () => {
    const response = await request(app).get('/api/stations/not-a-station');

    expect(response.status).toBe(404);
    expect(response.body).toHaveProperty('error');
  });
});

describe('GET /api/stations/:id/trips', () => {
  test('returns trips connected to a station', async () => {
    const response = await request(app).get('/api/stations/nagoya/trips');

    expect(response.status).toBe(200);
    expect(response.body.station.id).toBe('nagoya');
    expect(response.body.trips).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'alpine-panorama',
          startStation: 'nagoya'
        })
      ])
    );
  });

  test('returns 404 for trips belonging to a missing station', async () => {
    const response = await request(app).get('/api/stations/not-a-station/trips');

    expect(response.status).toBe(404);
    expect(response.body).toHaveProperty('error');
  });
});

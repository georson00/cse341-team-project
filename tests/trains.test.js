import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { getDb } from '../src/db/connect.js';

describe('GET /api/trains', () => {
  test('returns a successful JSON response with pagination metadata', async () => {
    const response = await request(app).get('/api/trains');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('application/json');
    expect(response.body).toHaveProperty('trains');
    expect(response.body.trains).toBeInstanceOf(Array);
    expect(response.body).toHaveProperty('pagination');
    expect(response.body.pagination).toMatchObject({
      page: 1,
      limit: 10,
      hasPreviousPage: false,
    });
  });

  test('returns the trains from the starter data', async () => {
    const response = await request(app).get('/api/trains');

    expect(response.status).toBe(200);
    expect(response.body.trains).toHaveLength(4);
    expect(response.body.trains).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'series-e353',
          name: 'Series E353 Limited Express',
          powerSource: 'Electric'
        })
      ])
    );
  });

  test('returns a train added to the test database', async () => {
    await getDb().collection('trains').insertOne({
      id: 'test-express',
      name: 'Test Express',
      operator: 'Test Railway'
    });

    const response = await request(app).get('/api/trains');

    expect(response.status).toBe(200);
    expect(response.body.trains).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: 'test-express',
          name: 'Test Express'
        })
      ])
    );
  });

  test('slices results cleanly across page and limit parameters', async () => {
    const page1 = await request(app).get('/api/trains?page=1&limit=2');
    const page2 = await request(app).get('/api/trains?page=2&limit=2');

    expect(page1.status).toBe(200);
    expect(page1.body.trains).toHaveLength(2);
    expect(page1.body.pagination.hasNextPage).toBe(true);
    expect(page1.body.pagination.hasPreviousPage).toBe(false);

    expect(page2.status).toBe(200);
    expect(page2.body.trains).toHaveLength(2);
    expect(page2.body.pagination.hasPreviousPage).toBe(true);

    const page1Ids = page1.body.trains.map((t) => t.id);
    const page2Ids = page2.body.trains.map((t) => t.id);
    expect(page1Ids).not.toEqual(page2Ids);
  });

  test('searches by keyword q and filters by powerSource or type', async () => {
    const searchRes = await request(app).get('/api/trains?q=coastal');
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.trains).toHaveLength(1);
    expect(searchRes.body.trains[0].id).toBe('series-287');

    const filterRes = await request(app).get('/api/trains?powerSource=Electric&type=Limited%20Express');
    expect(filterRes.status).toBe(200);
    expect(filterRes.body.trains.map((t) => t.id).sort()).toEqual(['series-287', 'series-e353']);
  });

  test('sorts results by allowlisted fields ascending and descending', async () => {
    const ascSpeed = await request(app).get('/api/trains?sort=maxSpeedKmh');
    expect(ascSpeed.status).toBe(200);
    expect(ascSpeed.body.trains[0].maxSpeedKmh).toBeLessThanOrEqual(
      ascSpeed.body.trains[ascSpeed.body.trains.length - 1].maxSpeedKmh
    );

    const descSpeed = await request(app).get('/api/trains?sort=-maxSpeedKmh');
    expect(descSpeed.status).toBe(200);
    expect(descSpeed.body.trains[0].maxSpeedKmh).toBeGreaterThanOrEqual(
      descSpeed.body.trains[descSpeed.body.trains.length - 1].maxSpeedKmh
    );
  });

  test('returns 200 with empty trains array on non-matching valid query and 400 on invalid sort or page', async () => {
    const noMatch = await request(app).get('/api/trains?q=nonexistent-train-xyz');
    expect(noMatch.status).toBe(200);
    expect(noMatch.body.trains).toEqual([]);
    expect(noMatch.body.pagination.totalItems).toBe(0);

    const badSort = await request(app).get('/api/trains?sort=invalidField');
    const badPage = await request(app).get('/api/trains?page=0');
    const badLimit = await request(app).get('/api/trains?limit=51');

    expect(badSort.status).toBe(400);
    expect(badPage.status).toBe(400);
    expect(badLimit.status).toBe(400);
  });
});

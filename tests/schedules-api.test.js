import { describe, expect, test, vi } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import Schedule from '../src/models/schemas/schedules.js';

// The test database is filled with the seed files before every test.
// alpine-panorama runs April to November and has 2 schedules.
// winter-wetlands runs January and February and has 1 schedule.

describe('GET /api/trips/:id/schedules', () => {
    test('returns the schedules for a trip', async () => {
        const response = await request(app).get('/api/trips/alpine-panorama/schedules');

        expect(response.status).toBe(200);
        expect(response.body).toHaveLength(2);
        expect(response.body[0]).toMatchObject({ tripId: 'alpine-panorama', departureTime: '08:30' });
    });

    test('returns 404 for a trip that does not exist', async () => {
        const response = await request(app).get('/api/trips/not-a-trip/schedules');

        expect(response.status).toBe(404);
        expect(response.body).toEqual({ message: 'Trip not found' });
    });

    test('a database error gives a safe 500 that does not leak details', async () => {
        const spy = vi.spyOn(Schedule, 'find').mockImplementation(() => {
            throw new Error('secret database details');
        });
        const log = vi.spyOn(console, 'error').mockImplementation(() => { });

        const response = await request(app).get('/api/trips/alpine-panorama/schedules');

        expect(response.status).toBe(500);
        expect(response.body).toEqual({ message: 'Internal server error' });
        expect(JSON.stringify(response.body)).not.toContain('secret');

        spy.mockRestore();
        log.mockRestore();
    });
});

describe('GET /api/trips/:id/schedules?month=', () => {
    test('returns the schedules when the trip runs that month', async () => {
        const response = await request(app).get('/api/trips/alpine-panorama/schedules?month=4');

        expect(response.status).toBe(200);
        expect(response.body).toHaveLength(2);
    });

    test('returns an empty list when the trip does not run that month', async () => {
        const response = await request(app).get('/api/trips/alpine-panorama/schedules?month=1');

        expect(response.status).toBe(200);
        expect(response.body).toEqual([]);
    });

    test('different months give different results for different trips', async () => {
        const winterInJan = await request(app).get('/api/trips/winter-wetlands/schedules?month=1');
        const winterInJuly = await request(app).get('/api/trips/winter-wetlands/schedules?month=7');

        expect(winterInJan.body).toHaveLength(1);
        expect(winterInJuly.body).toEqual([]);
    });

    test.each(['0', '13', 'abc', '1.5', '-1', ''])('month=%s returns 400', async (month) => {
        const response = await request(app).get(`/api/trips/alpine-panorama/schedules?month=${month}`);

        expect(response.status).toBe(400);
        expect(response.body.message).toContain('month');
    });

    test('a repeated month parameter returns 400', async () => {
        const response = await request(app).get('/api/trips/alpine-panorama/schedules?month=1&month=2');

        expect(response.status).toBe(400);
    });

    test('an unknown trip returns 404 even with a valid month', async () => {
        const response = await request(app).get('/api/trips/not-a-trip/schedules?month=4');

        expect(response.status).toBe(404);
    });
});

describe('Schedule schema validation', () => {
    const valid = {
        id: 999,
        tripId: 'alpine-panorama',
        departureTime: '08:30',
        arrivalTime: '13:00',
        daysOfWeek: ['monday'],
        status: true
    };

    test('accepts a valid schedule', () => {
        expect(new Schedule(valid).validateSync()).toBeUndefined();
    });

    test.each(['8:30', '24:00', '12:60', 'noon'])('rejects the time %s', (time) => {
        const error = new Schedule({ ...valid, departureTime: time }).validateSync();

        expect(error.errors.departureTime).toBeDefined();
    });

    test('rejects a made-up day of the week and an empty list', () => {
        expect(new Schedule({ ...valid, daysOfWeek: ['funday'] }).validateSync()).toBeDefined();
        expect(new Schedule({ ...valid, daysOfWeek: [] }).validateSync()).toBeDefined();
    });
});

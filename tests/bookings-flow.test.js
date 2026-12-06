import { describe, expect, test, vi } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { getDb } from '../src/db/connect.js';
import Booking from '../src/models/schemas/bookings.js';

const bookingData = {
    scheduleId: '1',
    ticketClass: 'standard',
    selectedDay: 'monday',
    'passengers[0][firstName]': 'Jane',
    'passengers[0][lastName]': 'Smith',
    'passengers[0][email]': 'jane@example.com',
    'passengers[0][phone]': '5551234567'
};

describe('POST /trips/book', () => {
    test('creates a booking and redirects to its confirmation page', async () => {
        const db = getDb();

        // Verify the required seeded records.
        const schedule = await db.collection('schedules').findOne({
            id: 1
        });

        expect(schedule).toMatchObject({
            id: 1,
            tripId: 'alpine-panorama',
            status: true
        });

        expect(schedule.daysOfWeek).toContain('monday');

        const trip = await db.collection('trips').findOne({
            id: 'alpine-panorama'
        });

        expect(trip).not.toBeNull();
        const ticketClass = await db.collection('ticketClasses').findOne({
    class: 'standard'
});

expect(ticketClass).not.toBeNull();

        const response = await request(app)
            .post('/trips/book')
            .type('form')
            .send(bookingData);

        expect(response.status).toBe(302);
        expect(response.headers.location).toMatch(
            /^\/trips\/confirmation\/.+$/
        );

        // Extract the confirmation ID from the response.
        const bookingId = response.headers.location
            .split('/')
            .pop();

        // Verify the persisted booking directly in MongoDB.
        const booking = await db.collection('bookings').findOne({
            id: bookingId
        });

        expect(booking).toMatchObject({
            id: bookingId,
            scheduleId: 1,
            tripId: 'alpine-panorama',
            ticketClass: 'standard',
            selectedDay: 'monday',
            passengers: [
                {
                    firstName: 'Jane',
                    lastName: 'Smith',
                    email: 'jane@example.com',
                    phone: '5551234567'
                }
            ]
        });

        expect(
            await db.collection('bookings').countDocuments()
        ).toBe(1);

        // Follow the redirect to verify the confirmation page.
        const confirmationResponse = await request(app)
            .get(response.headers.location);

        expect(confirmationResponse.status).toBe(200);
        expect(confirmationResponse.headers['content-type'])
            .toContain('text/html');

        expect(confirmationResponse.text).toContain(bookingId);
        expect(confirmationResponse.text).toContain('Jane');
        expect(confirmationResponse.text).toContain('Smith');
    });

    test('rejects a booking with an invalid ticket class', async () => {
        const db = getDb();

        const response = await request(app)
            .post('/trips/book')
            .type('form')
            .send({
                ...bookingData,
                ticketClass: 'vip'
            });

        expect(response.status).toBe(400);
        expect(response.text).toContain('Invalid ticket class');

        // Rejected submissions must not create records.
        expect(
            await db.collection('bookings').countDocuments()
        ).toBe(0);
    });

    test('retries when a generated booking ID already exists', async () => {
        const db = getDb();

        const duplicateError = new Error('Duplicate booking ID');
        duplicateError.code = 11000;
        duplicateError.keyPattern = { id: 1 };

        const originalSave = Booking.prototype.save;
        const attemptedIds = [];

        const saveSpy = vi.spyOn(Booking.prototype, 'save')
            .mockImplementationOnce(function () {
                attemptedIds.push(this.id);
                return Promise.reject(duplicateError);
            })
            .mockImplementation(function (...args) {
                attemptedIds.push(this.id);
                return originalSave.apply(this, args);
            });

        try {
            const response = await request(app)
                .post('/trips/book')
                .type('form')
                .send(bookingData);

            expect(response.status).toBe(302);
            expect(saveSpy).toHaveBeenCalledTimes(2);
            expect(attemptedIds).toHaveLength(2);
            expect(attemptedIds[1]).not.toBe(attemptedIds[0]);

            const bookings = await db.collection('bookings')
                .find({})
                .toArray();

            expect(bookings).toHaveLength(1);

            expect(bookings[0]).toMatchObject({
                id: attemptedIds[1],
                scheduleId: 1,
                tripId: 'alpine-panorama',
                ticketClass: 'standard',
                selectedDay: 'monday',
                passengers: [
                    {
                        firstName: 'Jane',
                        lastName: 'Smith',
                        email: 'jane@example.com',
                        phone: '5551234567'
                    }
                ]
            });

            expect(response.headers.location).toBe(
                `/trips/confirmation/${bookings[0].id}`
            );
        } finally {
            saveSpy.mockRestore();
        }
    });
});
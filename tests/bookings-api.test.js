import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { getDb } from '../src/db/connect.js';
import {
    createBooking,
    getBookingById
} from '../src/models/bookings.js';
import {
  signInAsAdmin,
  signInAsCustomer,
} from "./helpers/auth.js";


// Test account credentials.
const customer = {
    displayName: 'Jane Smith',
    username: 'janesmith',
    email: 'jane@example.com',
    password: 'correct-horse-42',
    confirmPassword: 'correct-horse-42'
};

const admin = {
    displayName: 'Admin User',
    username: 'bookingadmin',
    email: 'admin@example.com',
    password: 'correct-horse-42',
    confirmPassword: 'correct-horse-42'
};

const otherCustomer = {
    displayName: 'John Doe',
    username: 'johndoe',
    email: 'john@example.com',
    password: 'correct-horse-42',
    confirmPassword: 'correct-horse-42'
};

// Register and authenticate a test user.
const authenticate = async (user, isAdmin = false) => {
    const agent = request.agent(app);

    const registration = await agent
        .post('/register')
        .type('form')
        .send(user);

    expect(registration.status).toBe(302);
    expect(registration.headers.location)
        .toBe('/login?registered=1');

    if (isAdmin) {
        const db = getDb();

        const adminRole = await db
            .collection('roles')
            .findOne({ name: 'admin' });

        await db.collection('users').updateOne(
            { email: user.email },
            { $set: { role: adminRole._id } }
        );
    }

    const login = await agent
        .post('/login')
        .type('form')
        .send({
            login: user.email,
            password: user.password
        });

    expect(login.status).toBe(302);

    const me = await agent.get('/api/auth/me');

    expect(me.status).toBe(200);
    expect(me.body.user.role)
        .toBe(isAdmin ? 'admin' : 'customer');

    return agent;
};


// Create predictable booking fixtures.
const seedBookings = async () => {
    await createBooking({
        id: 'API-TEST-001',
        scheduleId: 1,
        tripId: "alpine-panorama",
        ticketClass: 'standard',
        selectedDay: 'monday',
        passengers: [
            {
                firstName: 'Jane',
                lastName: 'Smith',
                email: customer.email,
                phone: '5551234567'
            }
        ]
    });

    await createBooking({
        id: 'API-TEST-002',
        scheduleId: 1,
        tripId: "alpine-panorama",
        ticketClass: 'standard',
        selectedDay: 'monday',
        passengers: [
            {
                firstName: 'Alex',
                lastName: 'Brown',
                email: 'alex@example.com',
                phone: '5559876543'
            }
        ]
    });
};

const seedPaginatedBookings = async () => {
    for (let i = 1; i <= 25; i++) {
        await createBooking({
            id: `PAGE-TEST-${String(i).padStart(3, '0')}`,
            scheduleId: 1,
            tripId: 'alpine-panorama',
            ticketClass: 'standard',
            selectedDay: 'monday',
            createdAt: new Date(Date.UTC(2026, 0, i)),
            passengers: [
                {
                    firstName: 'Test',
                    lastName: 'Passenger',
                    email: i <= 12
                        ? customer.email
                        : otherCustomer.email,
                    phone: '5551234567'
                }
            ]
        });
    }
};
const seedFilteredBookings = async () => {
    for (let i = 1; i <= 25; i++) {
        await createBooking({
            id: `FILTER-TEST-${String(i).padStart(3, '0')}`,
            scheduleId: 1,
            tripId: 'alpine-panorama',
            ticketClass: i <= 15
                ? 'premium'
                : i <= 20
                    ? 'standard'
                    : 'first',
            selectedDay: 'monday',
            createdAt: new Date(Date.UTC(2026, 10, i, 23, 59, 59)),
            passengers: [
                {
                    firstName: 'Test',
                    lastName: 'Passenger',
                    email: i <= 12
                        ? customer.email
                        : otherCustomer.email,
                    phone: '5551234567'
                }
            ]
        });
    }
};
/* =========================================
 * Protected booking page
 * ========================================= */

describe('GET /bookings-admin', () => {
    test('redirects unauthenticated visitors to login', async () => {
        const response = await request(app)
            .get('/bookings-admin');

        expect(response.status).toBe(302);
        expect(response.headers.location).toBe('/login');
    });

    test('allows authenticated customers', async () => {
        const agent = await authenticate(customer);

        const response = await agent.get('/bookings-admin');

        expect(response.status).toBe(200);
        expect(response.text)
            .toContain('Bookings Administration');
    });

    test('allows authenticated administrators', async () => {
        const agent = await authenticate(admin, true);

        const response = await agent.get('/bookings-admin');

        expect(response.status).toBe(200);
    });

    test('includes a booking management link on the admin dashboard', async () => {
        const agent = await authenticate(admin, true);

        const response = await agent.get('/admin/dashboard');

        expect(response.status).toBe(200);
        expect(response.text).toContain('href="/bookings"');
    });
});




/* =========================================
 * Retrieve bookings
 * ========================================= */

describe('GET /api/bookings', () => {
    test('rejects unauthenticated requests', async () => {
        const response = await request(app)
            .get('/api/bookings');

        expect(response.status).toBe(401);
        expect(response.body).toEqual({
            message: 'Authentication required'
        });
    });

    test('rejects legacy API key authentication', async () => {
        const response = await request(app)
            .get('/api/bookings')
            .set('x-admin-api-key', 'kizuna-test-admin-key');

        expect(response.status).toBe(401);
        expect(response.body).toEqual({
            message: 'Authentication required'
        });
    });

    test('allows administrators to retrieve all bookings', async () => {
        await seedBookings();

        const agent = await signInAsAdmin();
        const response = await agent.get('/api/bookings');

        expect(response.status).toBe(200);
        expect(response.body.bookings).toHaveLength(2);

        expect(response.body.bookings).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    id: 'API-TEST-001',
                    scheduleId: 1,
                    tripId: 'alpine-panorama',
                    ticketClass: 'standard',
                    selectedDay: 'monday'
                }),
                expect.objectContaining({
                    id: 'API-TEST-002',
                    scheduleId: 1,
                    tripId: 'alpine-panorama',
                    ticketClass: 'standard',
                    selectedDay: 'monday'
                })
            ])
        );
    });

    test('returns only bookings associated with the customer', async () => {
        await seedBookings();

        const agent = await signInAsCustomer({
            email: 'jane@example.com'
        });

        const response = await agent.get('/api/bookings');

        expect(response.status).toBe(200);
        expect(response.body.bookings).toHaveLength(1);

        expect(response.body.bookings[0]).toMatchObject({
            id: 'API-TEST-001',
            scheduleId: 1,
            tripId: 'alpine-panorama',
            ticketClass: 'standard',
            selectedDay: 'monday',
            passengers: [
                expect.objectContaining({
                    email: 'jane@example.com'
                })
            ]
        });
    });

    test('returns an empty array for customers without bookings', async () => {
        await seedBookings();

        const agent = await signInAsCustomer({
            email: 'john@example.com'
        });

        const response = await agent.get('/api/bookings');

        expect(response.status).toBe(200);
        expect(response.body.bookings).toEqual([]);
    });

    test('revokes booking access after logout', async () => {
        const agent = await signInAsCustomer();

        const beforeLogout = await agent.get('/api/bookings');

        expect(beforeLogout.status).toBe(200);

        const logout = await agent.post('/logout');

        expect(logout.status).toBe(302);
        expect(logout.headers.location).toBe('/login');

        const afterLogout = await agent.get('/api/bookings');

        expect(afterLogout.status).toBe(401);
        expect(afterLogout.body).toEqual({
            message: 'Authentication required'
        });
    });
});

describe("GET /api/bookings/:id", () => {
  test("rejects unauthenticated requests", async () => {
    await seedBookings();

    const response = await request(app)
      .get("/api/bookings/API-TEST-001");

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      message: "Authentication required",
    });
  });

  test("allows administrators to retrieve any booking", async () => {
    await seedBookings();

    const agent = await signInAsAdmin();

    for (const id of ["API-TEST-001", "API-TEST-002"]) {
      const response = await agent.get(`/api/bookings/${id}`);

      expect(response.status).toBe(200);
      expect(response.body.booking).toMatchObject({
        id,
        scheduleId: 1,
        tripId: "alpine-panorama",
        ticketClass: "standard",
        selectedDay: "monday",
      });
    }
  });

  test("allows customers to retrieve their own booking", async () => {
    await seedBookings();

    const agent = await signInAsCustomer({
      email: "jane@example.com",
    });

    const response = await agent
      .get("/api/bookings/API-TEST-001");

    expect(response.status).toBe(200);
    expect(response.body.booking).toMatchObject({
      id: "API-TEST-001",
      scheduleId: 1,
      tripId: "alpine-panorama",
      ticketClass: "standard",
      selectedDay: "monday",
      passengers: [
        expect.objectContaining({
          email: "jane@example.com",
        }),
      ],
    });
  });

  test("prevents customers from retrieving another customer's booking", async () => {
    await seedBookings();

    const agent = await signInAsCustomer({
      email: "jane@example.com",
    });

    const response = await agent
      .get("/api/bookings/API-TEST-002");

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      message: "Booking not found",
    });
  });

  test("returns 404 when an administrator requests a nonexistent booking", async () => {
    const agent = await signInAsAdmin();

    const response = await agent
      .get("/api/bookings/NONEXISTENT-BOOKING");

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      message: "Booking not found",
    });
  });

  test("returns 404 when a customer requests a nonexistent booking", async () => {
    const agent = await signInAsCustomer();

    const response = await agent
      .get("/api/bookings/NONEXISTENT-BOOKING");

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      message: "Booking not found",
    });
  });
});
const expectBookingIds = (bookings, prefix, highest, lowest) => {
    const expectedIds = Array.from(
        { length: highest - lowest + 1 },
        (_, index) =>
            `${prefix}-${String(highest - index).padStart(3, '0')}`
    );

    expect(bookings.map(booking => booking.id))
        .toEqual(expectedIds);
};

const expectPagination = (
    pagination,
    page,
    totalItems,
    totalPages,
    hasNextPage,
    hasPrevPage
) => {
    expect(pagination).toEqual({
        page,
        limit: 10,
        totalItems,
        totalPages,
        hasNextPage,
        hasPrevPage
    });
};

describe('Booking pagination', () => {
    test('returns 10 bookings by default, newest first', async () => {
        await seedPaginatedBookings();

        const agent = await signInAsAdmin();
        const response = await agent.get('/api/bookings');

        expect(response.status).toBe(200);
        expect(response.body.filters).toEqual({
    ticketClass: null,
    startDate: null,
    endDate: null
});

        expectBookingIds(
            response.body.bookings, 'PAGE-TEST', 25, 16
        );

        expectPagination(
            response.body.pagination, 1, 25, 3, true, false
        );
    });

    test('returns the correct second page', async () => {
        await seedPaginatedBookings();

        const agent = await signInAsAdmin();
        const response = await agent.get('/api/bookings?page=2');

        expect(response.status).toBe(200);

        expectBookingIds(
            response.body.bookings, 'PAGE-TEST', 15, 6
        );

        expectPagination(
            response.body.pagination, 2, 25, 3, true, true
        );
    });

    test('returns remaining bookings on the last page', async () => {
        await seedPaginatedBookings();

        const agent = await signInAsAdmin();
        const response = await agent.get('/api/bookings?page=3');

        expect(response.status).toBe(200);

        expectBookingIds(
            response.body.bookings, 'PAGE-TEST', 5, 1
        );

        expectPagination(
            response.body.pagination, 3, 25, 3, false, true
        );
    });

    test('returns an empty list beyond the last page', async () => {
        await seedPaginatedBookings();

        const agent = await signInAsAdmin();
        const response = await agent.get('/api/bookings?page=4');

        expect(response.status).toBe(200);
        expect(response.body.bookings).toEqual([]);

        expectPagination(
            response.body.pagination, 4, 25, 3, false, true
        );
    });

    test('paginates only bookings accessible to the customer', async () => {
        await seedPaginatedBookings();

        const agent = await signInAsCustomer({
            email: customer.email
        });

        const firstPage = await agent.get('/api/bookings?page=1');
        const secondPage = await agent.get('/api/bookings?page=2');

        expect(firstPage.status).toBe(200);
        expect(secondPage.status).toBe(200);

        expectBookingIds(
            firstPage.body.bookings, 'PAGE-TEST', 12, 3
        );

        expectBookingIds(
            secondPage.body.bookings, 'PAGE-TEST', 2, 1
        );

        expectPagination(
            firstPage.body.pagination, 1, 12, 2, true, false
        );

        expectPagination(
            secondPage.body.pagination, 2, 12, 2, false, true
        );

        const bookings = [
            ...firstPage.body.bookings,
            ...secondPage.body.bookings
        ];

        for (const booking of bookings) {
            expect(
                booking.passengers.some(
                    passenger => passenger.email === customer.email
                )
            ).toBe(true);
        }
    });

    test('rejects invalid page numbers', async () => {
        const agent = await signInAsAdmin();

        const invalidPages = [
            '0',
            '-1',
            'abc',
            '1.5',
            '',
            '9007199254740992'
        ];

        for (const page of invalidPages) {
            const response = await agent.get(
                `/api/bookings?page=${page}`
            );

            expect(response.status).toBe(400);

            expect(response.body).toEqual({
                message: 'Page must be a positive integer'
            });
        }
    });

    test('returns correct pagination metadata for an empty list', async () => {
        const agent = await signInAsAdmin();
        const response = await agent.get('/api/bookings');

        expect(response.status).toBe(200);
        expect(response.body.bookings).toEqual([]);

        expectPagination(
            response.body.pagination, 1, 0, 0, false, false
        );
    });
});

describe('Booking filtering', () => {
    test('filters bookings by ticket class', async () => {
        await seedFilteredBookings();
        const agent = await signInAsAdmin();

        const response = await agent.get(
            '/api/bookings?ticketClass=standard'
        );

        expect(response.status).toBe(200);
        expect(response.body.filters).toEqual({
    ticketClass: 'standard',
    startDate: null,
    endDate: null
});

        expectBookingIds(
            response.body.bookings, 'FILTER-TEST', 20, 16
        );

        expectPagination(
            response.body.pagination, 1, 5, 1, false, false
        );

        expect(
            response.body.bookings.every(
                booking => booking.ticketClass === 'standard'
            )
        ).toBe(true);
    });

    test('filters bookings by start date', async () => {
        await seedFilteredBookings();
        const agent = await signInAsAdmin();

        const response = await agent.get(
            '/api/bookings?startDate=2026-11-20'
        );

        expect(response.status).toBe(200);

        expect(response.body.filters).toEqual({
    ticketClass: null,
    startDate: '2026-11-20',
    endDate: null
});

        expectBookingIds(
            response.body.bookings, 'FILTER-TEST', 25, 20
        );

        expectPagination(
            response.body.pagination, 1, 6, 1, false, false
        );

        expect(
            response.body.bookings.every(
                booking =>
                    new Date(booking.createdAt) >=
                    new Date('2026-11-20T00:00:00Z')
            )
        ).toBe(true);
    });

    test('includes the entire selected end date', async () => {
        await seedFilteredBookings();
        const agent = await signInAsAdmin();

        const response = await agent.get(
            '/api/bookings?endDate=2026-11-05'
        );

        expect(response.status).toBe(200);
        expect(response.body.filters).toEqual({
    ticketClass: null,
    startDate: null,
    endDate: '2026-11-05'
});

        expectBookingIds(
            response.body.bookings, 'FILTER-TEST', 5, 1
        );

        expectPagination(
            response.body.pagination, 1, 5, 1, false, false
        );

        expect(
            response.body.bookings.every(
                booking =>
                    new Date(booking.createdAt) <
                    new Date('2026-11-06T00:00:00Z')
            )
        ).toBe(true);
    });

    test('filters bookings within an inclusive date range', async () => {
        await seedFilteredBookings();
        const agent = await signInAsAdmin();

        const response = await agent.get(
            '/api/bookings?startDate=2026-11-05&endDate=2026-11-10'
        );

        expect(response.status).toBe(200);
        expect(response.body.filters).toEqual({
    ticketClass: null,
    startDate: '2026-11-05',
    endDate: '2026-11-10'
});

        expectBookingIds(
            response.body.bookings, 'FILTER-TEST', 10, 5
        );

        expectPagination(
            response.body.pagination, 1, 6, 1, false, false
        );
    });

    test('supports filtering by a single booking date', async () => {
        await seedFilteredBookings();
        const agent = await signInAsAdmin();

        const response = await agent.get(
            '/api/bookings?startDate=2026-11-10&endDate=2026-11-10'
        );

        expect(response.status).toBe(200);

        expectBookingIds(
            response.body.bookings, 'FILTER-TEST', 10, 10
        );

        expectPagination(
            response.body.pagination, 1, 1, 1, false, false
        );
    });

    test('combines ticket class and date filters', async () => {
        await seedFilteredBookings();
        const agent = await signInAsAdmin();

        const response = await agent.get(
            '/api/bookings?ticketClass=premium' +
            '&startDate=2026-11-10&endDate=2026-11-20'
        );

        expect(response.status).toBe(200);
                expect(response.body.filters).toEqual({
            ticketClass: 'premium',
            startDate: '2026-11-10',
            endDate: '2026-11-20'
        });

        expectBookingIds(
            response.body.bookings, 'FILTER-TEST', 15, 10
        );

        expectPagination(
            response.body.pagination, 1, 6, 1, false, false
        );

        expect(
            response.body.bookings.every(
                booking => booking.ticketClass === 'premium'
            )
        ).toBe(true);
    });

    test('paginates filtered bookings correctly', async () => {
        await seedFilteredBookings();
        const agent = await signInAsAdmin();

        const firstPage = await agent.get(
            '/api/bookings?ticketClass=premium&page=1'
        );

        const secondPage = await agent.get(
            '/api/bookings?ticketClass=premium&page=2'
        );

        expect(firstPage.status).toBe(200);
        expect(secondPage.status).toBe(200);

        const expectedFilters = {
            ticketClass: 'premium',
            startDate: null,
            endDate: null
        };

        expect(firstPage.body.filters).toEqual(expectedFilters);
        expect(secondPage.body.filters).toEqual(expectedFilters);

        expectBookingIds(
            firstPage.body.bookings, 'FILTER-TEST', 15, 6
        );

        expectBookingIds(
            secondPage.body.bookings, 'FILTER-TEST', 5, 1
        );

        expectPagination(
            firstPage.body.pagination, 1, 15, 2, true, false
        );

        expectPagination(
            secondPage.body.pagination, 2, 15, 2, false, true
        );

        const bookings = [
            ...firstPage.body.bookings,
            ...secondPage.body.bookings
        ];

        expect(
            bookings.every(
                booking => booking.ticketClass === 'premium'
            )
        ).toBe(true);
    });

    test('preserves customer authorization when filtering', async () => {
        await seedFilteredBookings();

        const agent = await signInAsCustomer({
            email: customer.email
        });

        const response = await agent.get(
            '/api/bookings?ticketClass=premium' +
            '&startDate=2026-11-10&endDate=2026-11-15'
        );

        expect(response.status).toBe(200);

        expectBookingIds(
            response.body.bookings, 'FILTER-TEST', 12, 10
        );

        expectPagination(
            response.body.pagination, 1, 3, 1, false, false
        );

        expect(
            response.body.bookings.every(
                booking =>
                    booking.ticketClass === 'premium' &&
                    booking.passengers.some(
                        passenger => passenger.email === customer.email
                    )
            )
        ).toBe(true);
    });

    test('rejects invalid ticket classes', async () => {
        const agent = await signInAsAdmin();

        for (const value of ['invalid', 'business', '']) {
            const response = await agent.get(
                `/api/bookings?ticketClass=${value}`
            );

            expect(response.status).toBe(400);

            expect(response.body).toEqual({
                message: 'Invalid ticket class'
            });
        }
    });

    test('rejects invalid booking dates', async () => {
        const agent = await signInAsAdmin();

        const invalidDates = [
            'invalid',
            '2026-02-30',
            '2026-13-01',
            '11-01-2026',
            ''
        ];

        for (const date of invalidDates) {
            const startResponse = await agent.get(
                `/api/bookings?startDate=${date}`
            );

            const endResponse = await agent.get(
                `/api/bookings?endDate=${date}`
            );

            expect(startResponse.status).toBe(400);
            expect(startResponse.body).toEqual({
                message: 'Start date must be a valid YYYY-MM-DD date'
            });

            expect(endResponse.status).toBe(400);
            expect(endResponse.body).toEqual({
                message: 'End date must be a valid YYYY-MM-DD date'
            });
        }
    });

    test('rejects reversed date ranges', async () => {
        const agent = await signInAsAdmin();

        const response = await agent.get(
            '/api/bookings?startDate=2026-11-20&endDate=2026-11-10'
        );

        expect(response.status).toBe(400);

        expect(response.body).toEqual({
            message: 'Start date cannot be after end date'
        });
    });

    test('returns correct metadata when no bookings match', async () => {
        await seedFilteredBookings();
        const agent = await signInAsAdmin();

        const response = await agent.get(
            '/api/bookings?ticketClass=first&endDate=2026-11-10'
        );

        expect(response.status).toBe(200);
        expect(response.body.bookings).toEqual([]);
        expect(response.body.filters).toEqual({
            ticketClass: 'first',
            startDate: null,
            endDate: '2026-11-10'
        });

        expectPagination(
            response.body.pagination, 1, 0, 0, false, false
        );
    });
});

describe('GET /bookings', () => {
    test('redirects unauthenticated visitors to login', async () => {
        const response = await request(app).get('/bookings');

        expect(response.status).toBe(302);
        expect(response.headers.location).toBe('/login');
    });

    test('allows authenticated customers', async () => {
        const agent = await authenticate(customer);
        const response = await agent.get('/bookings');

        expect(response.status).toBe(200);
        expect(response.text).toContain('Bookings Administration');
    });

    test('allows authenticated administrators', async () => {
        const agent = await authenticate(admin, true);
        const response = await agent.get('/bookings');

        expect(response.status).toBe(200);
    });
});
/* =========================================
 * Update bookings
 * ========================================= */

describe('PATCH /api/bookings/:id', () => {
    test('rejects unauthenticated requests', async () => {
        await seedBookings();

        const before = await getBookingById('API-TEST-001');

        const response = await request(app)
            .patch('/api/bookings/API-TEST-001')
            .send({ ticketClass: 'premium' });

        expect(response.status).toBe(401);
        expect(response.body).toEqual({
            message: 'Authentication required'
        });

        expect(
            await getBookingById('API-TEST-001')
        ).toEqual(before);
    });

    test('allows administrators to update any booking', async () => {
        await seedBookings();

        const agent = await signInAsAdmin();

        const response = await agent
            .patch('/api/bookings/API-TEST-002')
            .send({ ticketClass: 'premium' });

        expect(response.status).toBe(200);
        expect(response.body.message)
            .toBe('Booking updated successfully');

        const expectedBooking = {
            id: 'API-TEST-002',
            scheduleId: 1,
            tripId: 'alpine-panorama',
            ticketClass: 'premium',
            selectedDay: 'monday'
        };

        expect(response.body.booking)
            .toMatchObject(expectedBooking);

        expect(
            await getBookingById('API-TEST-002')
        ).toMatchObject(expectedBooking);
    });

    test('allows customers to update their own bookings', async () => {
        await seedBookings();

        const agent = await signInAsCustomer({
            email: 'jane@example.com'
        });

        const response = await agent
            .patch('/api/bookings/API-TEST-001')
            .send({ ticketClass: 'premium' });

        expect(response.status).toBe(200);
        expect(response.body.message)
            .toBe('Booking updated successfully');

        const expectedBooking = {
            id: 'API-TEST-001',
            ticketClass: 'premium',
            passengers: [
                expect.objectContaining({
                    email: 'jane@example.com'
                })
            ]
        };

        expect(response.body.booking)
            .toMatchObject(expectedBooking);

        expect(
            await getBookingById('API-TEST-001')
        ).toMatchObject(expectedBooking);
    });

    test('prevents customers from updating another booking', async () => {
        await seedBookings();

        const before = await getBookingById('API-TEST-002');

        const agent = await signInAsCustomer({
            email: 'jane@example.com'
        });

        const response = await agent
            .patch('/api/bookings/API-TEST-002')
            .send({ ticketClass: 'premium' });

        expect(response.status).toBe(404);
        expect(response.body).toEqual({
            message: 'Booking not found'
        });

        expect(
            await getBookingById('API-TEST-002')
        ).toEqual(before);
    });

    test('rejects invalid ticket classes', async () => {
        await seedBookings();

        const before = await getBookingById('API-TEST-001');

        const agent = await signInAsCustomer({
            email: 'jane@example.com'
        });

        const response = await agent
            .patch('/api/bookings/API-TEST-001')
            .send({ ticketClass: 'invalid-class' });

        expect(response.status).toBe(400);
        expect(response.body).toEqual({
            message: 'Invalid ticket class'
        });

        expect(
            await getBookingById('API-TEST-001')
        ).toEqual(before);
    });

    test('rejects changes to protected fields', async () => {
        await seedBookings();

        const before = await getBookingById('API-TEST-001');
        const agent = await signInAsAdmin();

        const response = await agent
            .patch('/api/bookings/API-TEST-001')
            .send({ scheduleId: 999 });

        expect(response.status).toBe(400);
        expect(response.body).toEqual({
            message: 'Invalid update fields'
        });

        expect(
            await getBookingById('API-TEST-001')
        ).toEqual(before);
    });

    test('rejects an empty passenger list', async () => {
        await seedBookings();

        const before = await getBookingById('API-TEST-001');

        const agent = await signInAsCustomer({
            email: 'jane@example.com'
        });

        const response = await agent
            .patch('/api/bookings/API-TEST-001')
            .send({ passengers: [] });

        expect(response.status).toBe(400);
        expect(response.body).toEqual({
            message: 'A booking requires 1 to 8 passengers'
        });

        expect(
            await getBookingById('API-TEST-001')
        ).toEqual(before);
    });

    test('rejects an empty update request', async () => {
        await seedBookings();

        const before = await getBookingById('API-TEST-001');

        const agent = await signInAsCustomer({
            email: 'jane@example.com'
        });

        const response = await agent
            .patch('/api/bookings/API-TEST-001')
            .send({});

        expect(response.status).toBe(400);
        expect(response.body).toEqual({
            message: 'Invalid update fields'
        });

        expect(
            await getBookingById('API-TEST-001')
        ).toEqual(before);
    });

    test('allows customers to update passenger information', async () => {
        await seedBookings();

        const agent = await signInAsCustomer({
            email: 'jane@example.com'
        });

        const passenger = {
            firstName: 'Jane',
            lastName: 'Smith',
            email: 'jane@example.com',
            phone: '5550001234'
        };

        const response = await agent
            .patch('/api/bookings/API-TEST-001')
            .send({ passengers: [passenger] });

        expect(response.status).toBe(200);
        expect(response.body.message)
            .toBe('Booking updated successfully');

        expect(response.body.booking.passengers)
            .toMatchObject([passenger]);

        const booking = await getBookingById('API-TEST-001');

        expect(booking.passengers)
            .toMatchObject([passenger]);
    });

    test('prevents customers from removing their email association', async () => {
        await seedBookings();

        const before = await getBookingById('API-TEST-001');

        const agent = await signInAsCustomer({
            email: 'jane@example.com'
        });

        const response = await agent
            .patch('/api/bookings/API-TEST-001')
            .send({
                passengers: [
                    {
                        firstName: 'Someone',
                        lastName: 'Else',
                        email: 'someone@example.com',
                        phone: '5551234567'
                    }
                ]
            });

        expect(response.status).toBe(400);
        expect(response.body).toEqual({
            message: 'Your email must remain associated with the booking'
        });

        expect(
            await getBookingById('API-TEST-001')
        ).toEqual(before);
    });

    test('returns 404 for a nonexistent booking', async () => {
        const agent = await signInAsAdmin();

        const response = await agent
            .patch('/api/bookings/DOES-NOT-EXIST')
            .send({ ticketClass: 'premium' });

        expect(response.status).toBe(404);
        expect(response.body).toEqual({
            message: 'Booking not found'
        });

        expect(
            await getBookingById('DOES-NOT-EXIST')
        ).toBeNull();
    });
});


/* =========================================
 * Delete bookings
 * ========================================= */

describe('DELETE /api/bookings/:id', () => {
    test('rejects unauthenticated requests', async () => {
        await seedBookings();

        const before = await getBookingById('API-TEST-001');

        const response = await request(app)
            .delete('/api/bookings/API-TEST-001');

        expect(response.status).toBe(401);
        expect(response.body).toEqual({
            message: 'Authentication required'
        });

        expect(
            await getBookingById('API-TEST-001')
        ).toEqual(before);
    });

    test('allows administrators to delete any booking', async () => {
        await seedBookings();

        const agent = await signInAsAdmin();

        const response = await agent
            .delete('/api/bookings/API-TEST-002');

        expect(response.status).toBe(200);
        expect(response.body).toEqual({
            message: 'Booking deleted successfully'
        });

        expect(
            await getBookingById('API-TEST-002')
        ).toBeNull();

        expect(
            await getBookingById('API-TEST-001')
        ).not.toBeNull();

        expect(
            await getDb().collection('bookings').countDocuments()
        ).toBe(1);
    });

    test('allows customers to delete their own bookings', async () => {
        await seedBookings();

        const agent = await signInAsCustomer({
            email: 'jane@example.com'
        });

        const response = await agent
            .delete('/api/bookings/API-TEST-001');

        expect(response.status).toBe(200);
        expect(response.body).toEqual({
            message: 'Booking deleted successfully'
        });

        expect(
            await getBookingById('API-TEST-001')
        ).toBeNull();

        expect(
            await getBookingById('API-TEST-002')
        ).not.toBeNull();

        expect(
            await getDb().collection('bookings').countDocuments()
        ).toBe(1);
    });

    test('prevents customers from deleting another booking', async () => {
        await seedBookings();

        const before = await getBookingById('API-TEST-002');

        const agent = await signInAsCustomer({
            email: 'jane@example.com'
        });

        const response = await agent
            .delete('/api/bookings/API-TEST-002');

        expect(response.status).toBe(404);
        expect(response.body).toEqual({
            message: 'Booking not found'
        });

        expect(
            await getBookingById('API-TEST-002')
        ).toEqual(before);

        expect(
            await getDb().collection('bookings').countDocuments()
        ).toBe(2);
    });

    test('returns 404 for a nonexistent booking', async () => {
        const agent = await signInAsAdmin();

        const response = await agent
            .delete('/api/bookings/DOES-NOT-EXIST');

        expect(response.status).toBe(404);
        expect(response.body).toEqual({
            message: 'Booking not found'
        });

        expect(
            await getBookingById('DOES-NOT-EXIST')
        ).toBeNull();
    });
});
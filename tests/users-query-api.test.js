import { describe, expect, test } from 'vitest';
import { addCustomer, signInAsAdmin, signInAsCustomer } from './helpers/users-helpers.js';

const usernames = (response) => response.body.users.map((user) => user.username);

// 25 users in total: the admin ("aaa-boss") plus customers user01 ... user24.
async function seedTwentyFive() {
    const admin = await signInAsAdmin({ username: 'aaa-boss' });
    for (let i = 1; i <= 24; i += 1) {
        await addCustomer(`user${String(i).padStart(2, '0')}`);
    }
    return admin;
}

// A few people with recognisable names, for the search tests.
async function seedPeople() {
    const admin = await signInAsAdmin(); // boss / boss@example.com / Big Boss
    await addCustomer('mei.tanaka', 'Mei Tanaka');
    await addCustomer('kenji', 'Kenji Tanaka-Smith');
    await addCustomer('sora', 'Sora Ito');
    await addCustomer('p.lus', 'Plus Person');
    return admin;
}

describe('GET /api/users pagination', () => {
    test('defaults to page 1 with 10 users, sorted by username, with full metadata', async () => {
        const admin = await seedTwentyFive();

        const response = await admin.get('/api/users');

        expect(response.status).toBe(200);
        expect(response.body.users).toHaveLength(10);
        expect(usernames(response)[0]).toBe('aaa-boss');
        expect(usernames(response)[9]).toBe('user09');
        expect(response.body.meta).toEqual({
            page: 1,
            limit: 10,
            totalItems: 25,
            totalPages: 3,
            hasNextPage: true,
            hasPrevPage: false,
            sort: 'username',
            order: 'asc',
            filters: { role: null, q: null }
        });
    });

    test('a middle page has both a next and a previous page', async () => {
        const admin = await seedTwentyFive();

        const response = await admin.get('/api/users?page=2');

        expect(usernames(response)[0]).toBe('user10');
        expect(response.body.users).toHaveLength(10);
        expect(response.body.meta).toMatchObject({ page: 2, hasNextPage: true, hasPrevPage: true });
    });

    test('the last page holds the leftover users and has no next page', async () => {
        const admin = await seedTwentyFive();

        const response = await admin.get('/api/users?page=3');

        expect(response.body.users).toHaveLength(5);
        expect(usernames(response)[4]).toBe('user24');
        expect(response.body.meta).toMatchObject({ page: 3, totalPages: 3, hasNextPage: false, hasPrevPage: true });
    });

    test('pages never overlap and together contain every user once', async () => {
        const admin = await seedTwentyFive();

        const names = [];
        for (const page of [1, 2, 3]) {
            names.push(...usernames(await admin.get(`/api/users?page=${page}&limit=10`)));
        }

        expect(names).toHaveLength(25);
        expect(new Set(names).size).toBe(25);
    });

    test('limit changes the page size (and the page count)', async () => {
        const admin = await seedTwentyFive();

        const response = await admin.get('/api/users?limit=5&page=2');

        expect(usernames(response)).toEqual(['user05', 'user06', 'user07', 'user08', 'user09']);
        expect(response.body.meta).toMatchObject({ limit: 5, totalPages: 5 });
    });

    test('accepts the smallest and the largest limit', async () => {
        const admin = await seedTwentyFive();

        const one = await admin.get('/api/users?limit=1');
        const fifty = await admin.get('/api/users?limit=50');

        expect(one.body.users).toHaveLength(1);
        expect(one.body.meta.totalPages).toBe(25);
        expect(fifty.body.users).toHaveLength(25);
        expect(fifty.body.meta).toMatchObject({ totalPages: 1, hasNextPage: false });
    });

    test('sorts by another field and in descending order', async () => {
        const admin = await seedTwentyFive();

        const response = await admin.get('/api/users?limit=3&order=desc');
        const byName = await admin.get('/api/users?limit=2&sort=displayName');

        expect(usernames(response)).toEqual(['user24', 'user23', 'user22']);
        expect(response.body.meta).toMatchObject({ sort: 'username', order: 'desc' });
        expect(byName.body.meta).toMatchObject({ sort: 'displayName', order: 'asc' });
    });

    test('a page past the end returns 200 with an empty list and the same metadata', async () => {
        const admin = await seedTwentyFive();

        const response = await admin.get('/api/users?page=99');

        expect(response.status).toBe(200);
        expect(response.body.users).toEqual([]);
        expect(response.body.meta).toMatchObject({ page: 99, totalItems: 25, totalPages: 3, hasNextPage: false });
    });

    test('a standard user only ever pages through their own account', async () => {
        const customer = await signInAsCustomer();
        await addCustomer('someone-else');

        const response = await customer.get('/api/users?page=1&limit=1');

        expect(usernames(response)).toEqual(['jsmith']);
        expect(response.body.meta).toMatchObject({ totalItems: 1, totalPages: 1, hasNextPage: false });
    });

    test.each([
        ['page=0', 'page'],
        ['page=-1', 'page'],
        ['page=abc', 'page'],
        ['page=1.5', 'page'],
        ['limit=0', 'limit'],
        ['limit=51', 'limit'],
        ['limit=ten', 'limit'],
        ['sort=passwordHash', 'sort'],
        ['order=sideways', 'order']
    ])('rejects ?%s with 400 and names the bad parameter', async (query, field) => {
        const admin = await signInAsAdmin();

        const response = await admin.get(`/api/users?${query}`);

        expect(response.status).toBe(400);
        expect(response.body.message).toContain(field);
        expect(response.body.errors.length).toBeGreaterThan(0);
    });
});

describe('GET /api/users role filter', () => {
    test('returns only the users with that role, and reports the filter in meta', async () => {
        const admin = await seedPeople();

        const admins = await admin.get('/api/users?role=admin');
        const customers = await admin.get('/api/users?role=customer');

        expect(usernames(admins)).toEqual(['boss']);
        expect(admins.body.meta).toMatchObject({ totalItems: 1, filters: { role: 'admin', q: null } });
        expect(usernames(customers)).toEqual(['kenji', 'mei.tanaka', 'p.lus', 'sora']);
        expect(customers.body.meta.totalItems).toBe(4);
    });

    test('the totals describe the filtered list, and the filtered list is paginated', async () => {
        const admin = await seedTwentyFive();

        const response = await admin.get('/api/users?role=customer&limit=10&page=3');

        expect(response.body.users).toHaveLength(4);
        expect(response.body.meta).toMatchObject({ totalItems: 24, totalPages: 3, filters: { role: 'customer' } });
    });

    test('rejects a role that does not exist with 400', async () => {
        const admin = await signInAsAdmin();

        for (const role of ['superuser', 'ADMIN']) {
            const response = await admin.get(`/api/users?role=${role}`);

            expect(response.status).toBe(400);
            expect(response.body.message).toContain('role');
        }
    });
});

describe('GET /api/users keyword search', () => {
    test('matches display name, username and email, ignoring case', async () => {
        const admin = await seedPeople();

        const byName = await admin.get('/api/users?q=TANAKA');
        const byUsername = await admin.get('/api/users?q=sor');
        const byEmail = await admin.get('/api/users?q=boss@example');

        expect(usernames(byName)).toEqual(['kenji', 'mei.tanaka']);
        expect(usernames(byUsername)).toEqual(['sora']);
        expect(usernames(byEmail)).toEqual(['boss']);
        expect(byName.body.meta.filters).toEqual({ role: null, q: 'TANAKA' });
    });

    test('role and keyword work together', async () => {
        const admin = await seedPeople();

        const both = await admin.get('/api/users?role=customer&q=tanaka');
        const noMatch = await admin.get('/api/users?role=admin&q=tanaka');

        expect(usernames(both)).toEqual(['kenji', 'mei.tanaka']);
        expect(both.body.meta.filters).toEqual({ role: 'customer', q: 'tanaka' });
        expect(usernames(noMatch)).toEqual([]);
    });

    test('search results are paginated and the totals match the results', async () => {
        const admin = await seedPeople();

        const first = await admin.get('/api/users?q=tanaka&limit=1');
        const second = await admin.get('/api/users?q=tanaka&limit=1&page=2');

        expect(usernames(first)).toEqual(['kenji']);
        expect(usernames(second)).toEqual(['mei.tanaka']);
        expect(first.body.meta).toMatchObject({ totalItems: 2, totalPages: 2, hasNextPage: true, hasPrevPage: false });
        expect(second.body.meta).toMatchObject({ hasNextPage: false, hasPrevPage: true });
    });

    test('a page with fewer results than the page size is returned in full', async () => {
        const admin = await seedPeople();

        const response = await admin.get('/api/users?q=tanaka&limit=10');

        expect(response.body.users).toHaveLength(2);
        expect(response.body.meta).toMatchObject({ limit: 10, totalItems: 2, totalPages: 1 });
    });

    test('a search with no matches returns 200, an empty list and zero totals', async () => {
        const admin = await seedPeople();

        const response = await admin.get('/api/users?q=nobody-here');

        expect(response.status).toBe(200);
        expect(response.body.users).toEqual([]);
        expect(response.body.meta).toMatchObject({ totalItems: 0, totalPages: 0, hasNextPage: false, hasPrevPage: false });
    });

    test('special characters are searched as plain text, not as a pattern', async () => {
        const admin = await seedPeople();

        const dot = await admin.get('/api/users?q=p.lus');
        const wildcard = await admin.get('/api/users?q=.*');
        const bracket = await admin.get('/api/users?q=(');

        expect(usernames(dot)).toEqual(['p.lus']);
        expect(usernames(wildcard)).toEqual([]);
        expect(bracket.status).toBe(200);
        expect(usernames(bracket)).toEqual([]);
    });

    test('a blank keyword means no search', async () => {
        const admin = await seedPeople();

        const response = await admin.get('/api/users?q=%20%20');

        expect(response.body.meta.totalItems).toBe(5);
        expect(response.body.meta.filters.q).toBeNull();
    });

    test('a standard user searching still only sees their own account', async () => {
        const customer = await signInAsCustomer();
        await addCustomer('jane-clone', 'Jane Clone');

        const response = await customer.get('/api/users?q=jane');

        expect(usernames(response)).toEqual(['jsmith']);
    });

    test.each([
        ['q=a&q=b', 'a repeated keyword'],
        [`q=${'x'.repeat(101)}`, 'a keyword over 100 characters']
    ])('rejects %s (%s) with 400', async (query) => {
        const admin = await signInAsAdmin();

        const response = await admin.get(`/api/users?${query}`);

        expect(response.status).toBe(400);
        expect(response.body.message).toContain('q');
    });
});

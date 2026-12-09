import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import {
    addCustomer,
    idOf,
    signInAsAdmin,
    signInAsCustomer
} from './helpers/users-helpers.js';

// The fields the API is allowed to show. Anything else (passwordHash, _id, __v...)
// would be a leak of private data.
const PUBLIC_USER_FIELDS = ['createdAt', 'displayName', 'email', 'id', 'role', 'username'];

describe('GET /api/users', () => {
    test('returns 401 with a JSON error when signed out', async () => {
        const response = await request(app).get('/api/users');

        expect(response.status).toBe(401);
        expect(response.body).toEqual({ message: 'Authentication required' });
    });

    test('an admin gets every user as JSON, in username order', async () => {
        const admin = await signInAsAdmin();
        await addCustomer('zed', 'Zed Last');
        await addCustomer('amy', 'Amy First');

        const response = await admin.get('/api/users');

        expect(response.status).toBe(200);
        expect(response.headers['content-type']).toContain('application/json');
        expect(response.body.users).toBeInstanceOf(Array);
        expect(response.body.users.map((user) => user.username)).toEqual(['amy', 'boss', 'zed']);
        expect(response.body.users[0]).toMatchObject({
            displayName: 'Amy First',
            email: 'amy@example.com',
            role: 'customer'
        });
        expect(response.body.users[1]).toMatchObject({ displayName: 'Big Boss', role: 'admin' });
    });

    test('a standard user only gets their own account', async () => {
        const customer = await signInAsCustomer();
        await addCustomer('someone-else');

        const response = await customer.get('/api/users');

        expect(response.status).toBe(200);
        expect(response.body.users).toHaveLength(1);
        expect(response.body.users[0]).toMatchObject({
            id: await idOf('jsmith'),
            username: 'jsmith',
            role: 'customer'
        });
        expect(response.body.meta.totalItems).toBe(1);
    });

    test('every user has exactly the public fields and the id is a string', async () => {
        const admin = await signInAsAdmin();
        await addCustomer('amy');

        const response = await admin.get('/api/users');

        for (const user of response.body.users) {
            expect(Object.keys(user).sort()).toEqual(PUBLIC_USER_FIELDS);
            expect(typeof user.id).toBe('string');
            expect(typeof user.role).toBe('string');
        }
    });

    test('never exposes password hashes or other private data, for admins or customers', async () => {
        const admin = await signInAsAdmin();
        await addCustomer('amy');
        const customer = await signInAsCustomer();

        for (const agent of [admin, customer]) {
            const response = await agent.get('/api/users');
            const text = JSON.stringify(response.body);

            expect(text).not.toContain('passwordHash');
            expect(text).not.toContain('not-a-real-hash');
            expect(text).not.toContain('$2'); // bcrypt hashes start with $2
            expect(text).not.toContain('__v');
            expect(text).not.toContain('_id');
        }
    });
});

describe('GET /api/auth/me (the signed-in user)', () => {
    // There is no GET /api/users/:id route, so /api/auth/me is the endpoint that
    // returns one user: the person who is signed in.
    test('returns 401 when signed out', async () => {
        const response = await request(app).get('/api/auth/me');

        expect(response.status).toBe(401);
        expect(response.body).toEqual({ message: 'Authentication required' });
    });

    test('returns the signed-in standard user', async () => {
        const customer = await signInAsCustomer();

        const response = await customer.get('/api/auth/me');

        expect(response.status).toBe(200);
        expect(response.body.user).toEqual({
            id: await idOf('jsmith'),
            displayName: 'Jane Smith',
            username: 'jsmith',
            email: 'jane@example.com',
            role: 'customer'
        });
    });

    test('returns the signed-in admin with the admin role', async () => {
        const admin = await signInAsAdmin();

        const response = await admin.get('/api/auth/me');

        expect(response.status).toBe(200);
        expect(response.body.user).toMatchObject({ username: 'boss', role: 'admin' });
    });

    test('does not expose the password hash', async () => {
        const customer = await signInAsCustomer();

        const response = await customer.get('/api/auth/me');
        const text = JSON.stringify(response.body);

        expect(text).not.toContain('passwordHash');
        expect(text).not.toContain('$2');
    });
});

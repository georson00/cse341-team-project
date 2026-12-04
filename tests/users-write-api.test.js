import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { getDb } from '../src/db/connect.js';
import {
    addCustomer,
    countUsers,
    findUser,
    idOf,
    password,
    roleNameOf,
    signInAsAdmin,
    signInAsCustomer
} from './helpers/users-helpers.js';

const newUser = {
    displayName: 'Mei Tanaka',
    username: 'mei.tanaka',
    email: 'mei@example.com',
    password,
    confirmPassword: password
};

const register = (overrides = {}) =>
    request(app).post('/register').type('form').send({ ...newUser, ...overrides });

describe('POST /register (creating a user)', () => {
    test('creates a customer, stores a bcrypt hash and redirects to /login', async () => {
        const response = await register();

        expect(response.status).toBe(302);
        expect(response.headers.location).toBe('/login?registered=1');

        const saved = await findUser('mei.tanaka');
        expect(saved).toMatchObject({ displayName: 'Mei Tanaka', email: 'mei@example.com' });
        expect(await roleNameOf(saved)).toBe('customer');
        expect(saved.passwordHash).toMatch(/^\$2[aby]\$/);
        expect(saved.passwordHash).not.toContain(password);
    });

    test('lowercases the username and email and trims the display name', async () => {
        await register({ username: 'MEI.Tanaka', email: 'MEI@Example.COM', displayName: '  Mei Tanaka  ' });

        const saved = await findUser('mei.tanaka');
        expect(saved).toMatchObject({ email: 'mei@example.com', displayName: 'Mei Tanaka' });
    });

    test('the new user can sign in and is a standard user, not an admin', async () => {
        await register();
        const agent = request.agent(app);

        await agent.post('/login').type('form').send({ login: 'mei@example.com', password });
        const me = await agent.get('/api/auth/me');

        expect(me.status).toBe(200);
        expect(me.body.user).toMatchObject({ username: 'mei.tanaka', role: 'customer' });
        expect((await agent.get('/api/users')).body.users).toHaveLength(1);
    });

    test('ignores a role sent in the form (nobody can register as an admin)', async () => {
        await register({ role: 'admin' });

        expect(await roleNameOf(await findUser('mei.tanaka'))).toBe('customer');
    });

    test.each([
        ['a missing display name', { displayName: '' }],
        ['a too-short username', { username: 'ab' }],
        ['an invalid email', { email: 'not-an-email' }],
        ['a too-short password', { password: 'short', confirmPassword: 'short' }],
        ['passwords that do not match', { confirmPassword: 'something-else-99' }]
    ])('rejects %s with 400 and saves nothing', async (name, overrides) => {
        const before = await countUsers();

        const response = await register(overrides);

        expect(response.status).toBe(400);
        expect(await countUsers()).toBe(before);
    });

    test('rejects a duplicate email or username with 409 and saves nothing extra', async () => {
        await register();
        const before = await countUsers();

        const sameEmail = await register({ username: 'someone-new' });
        const sameUsername = await register({ email: 'new@example.com' });

        expect(sameEmail.status).toBe(409);
        expect(sameUsername.status).toBe(409);
        expect(await countUsers()).toBe(before);
    });
});

describe('PUT /api/users/:id (updating a user)', () => {
    test('signed-out requests get 401 and change nothing', async () => {
        const id = await addCustomer('target');

        const response = await request(app).put(`/api/users/${id}`).send({ displayName: 'Nope' });

        expect(response.status).toBe(401);
        expect((await findUser('target')).displayName).toBe('Other Person');
    });

    test('a standard user can update their own details (and the database changes)', async () => {
        const customer = await signInAsCustomer();
        const id = await idOf('jsmith');

        const response = await customer.put(`/api/users/${id}`).send({
            displayName: 'Jane Q. Smith',
            email: 'JANE.NEW@example.com'
        });

        expect(response.status).toBe(200);
        expect(response.body.user).toMatchObject({
            id,
            displayName: 'Jane Q. Smith',
            email: 'jane.new@example.com',
            role: 'customer'
        });
        expect(response.body.user).not.toHaveProperty('passwordHash');
        expect(await findUser('jsmith')).toMatchObject({
            displayName: 'Jane Q. Smith',
            email: 'jane.new@example.com'
        });
    });

    test('after updating themselves, the signed-in session shows the new details', async () => {
        const customer = await signInAsCustomer();
        const id = await idOf('jsmith');

        await customer.put(`/api/users/${id}`).send({ displayName: 'Jane Q. Smith' });
        const me = await customer.get('/api/auth/me');

        expect(me.body.user.displayName).toBe('Jane Q. Smith');
    });

    test("a standard user cannot update someone else (403) and nothing changes", async () => {
        const customer = await signInAsCustomer();
        const otherId = await addCustomer('other');

        const response = await customer.put(`/api/users/${otherId}`).send({ displayName: 'Hacked' });

        expect(response.status).toBe(403);
        expect(response.body).toEqual({ message: 'Forbidden' });
        expect((await findUser('other')).displayName).toBe('Other Person');
    });

    test('a standard user cannot make themselves an admin', async () => {
        const customer = await signInAsCustomer();
        const id = await idOf('jsmith');

        const response = await customer.put(`/api/users/${id}`).send({ role: 'admin' });

        expect(response.status).toBe(403);
        expect(response.body).toEqual({ message: 'Only admins can change roles' });
        expect(await roleNameOf(await findUser('jsmith'))).toBe('customer');
    });

    test('an admin can update another user, including their role', async () => {
        const admin = await signInAsAdmin();
        const otherId = await addCustomer('other');

        const response = await admin.put(`/api/users/${otherId}`).send({ displayName: 'Renamed', role: 'admin' });

        expect(response.status).toBe(200);
        expect(response.body.user).toMatchObject({ id: otherId, displayName: 'Renamed', role: 'admin' });

        const saved = await findUser('other');
        expect(saved.displayName).toBe('Renamed');
        expect(await roleNameOf(saved)).toBe('admin');
    });

    test('an admin cannot change their own role', async () => {
        const admin = await signInAsAdmin();
        const id = await idOf('boss');

        const response = await admin.put(`/api/users/${id}`).send({ role: 'customer' });

        expect(response.status).toBe(400);
        expect(response.body).toEqual({ message: 'You cannot change your own role' });
        expect(await roleNameOf(await findUser('boss'))).toBe('admin');
    });

    test('fields that are not allowed (passwordHash, _id) are ignored', async () => {
        const customer = await signInAsCustomer();
        const id = await idOf('jsmith');
        const before = await findUser('jsmith');

        const response = await customer.put(`/api/users/${id}`).send({
            displayName: 'Still Jane',
            passwordHash: 'hacked',
            _id: '000000000000000000000000'
        });

        expect(response.status).toBe(200);
        const after = await findUser('jsmith');
        expect(after.displayName).toBe('Still Jane');
        expect(after.passwordHash).toBe(before.passwordHash);
        expect(String(after._id)).toBe(id);
    });

    test('rejects a username or email that another account already uses with 409', async () => {
        const customer = await signInAsCustomer();
        await addCustomer('taken');
        const id = await idOf('jsmith');

        const username = await customer.put(`/api/users/${id}`).send({ username: 'taken' });
        const email = await customer.put(`/api/users/${id}`).send({ email: 'taken@example.com' });

        expect(username.status).toBe(409);
        expect(email.status).toBe(409);
        expect(await findUser('jsmith')).toMatchObject({ username: 'jsmith', email: 'jane@example.com' });
    });

    test.each([
        ['an invalid email', { email: 'nope' }],
        ['a too-short username', { username: 'a' }],
        ['a blank display name', { displayName: '  ' }],
        ['an empty body', {}],
        ['only unknown fields', { unknown: 1 }]
    ])('rejects %s with 400 and changes nothing', async (name, body) => {
        const customer = await signInAsCustomer();
        const id = await idOf('jsmith');

        const response = await customer.put(`/api/users/${id}`).send(body);

        expect(response.status).toBe(400);
        expect(response.body.message).toBeTruthy();
        expect(await findUser('jsmith')).toMatchObject({ displayName: 'Jane Smith', email: 'jane@example.com' });
    });

    test('returns 400 for an id that is not a valid id and 404 for an unknown user', async () => {
        const admin = await signInAsAdmin();

        const badId = await admin.put('/api/users/not-an-id').send({ displayName: 'X' });
        const unknown = await admin.put('/api/users/000000000000000000000000').send({ displayName: 'Ghost' });

        expect(badId.status).toBe(400);
        expect(unknown.status).toBe(404);
        expect(unknown.body).toEqual({ message: 'User not found' });
    });
});

describe('DELETE /api/users/:id (deleting a user)', () => {
    test('signed-out requests get 401 and delete nothing', async () => {
        const id = await addCustomer('target');

        const response = await request(app).delete(`/api/users/${id}`);

        expect(response.status).toBe(401);
        expect(await findUser('target')).not.toBeNull();
    });

    test("a standard user cannot delete someone else's account", async () => {
        const customer = await signInAsCustomer();
        const otherId = await addCustomer('other');

        const response = await customer.delete(`/api/users/${otherId}`);

        expect(response.status).toBe(403);
        expect(await findUser('other')).not.toBeNull();
    });

    test('a standard user can delete their own account, which also signs them out', async () => {
        const customer = await signInAsCustomer();
        const id = await idOf('jsmith');

        const response = await customer.delete(`/api/users/${id}`);

        expect(response.status).toBe(204);
        expect(response.text).toBe('');
        expect(await findUser('jsmith')).toBeNull();
        expect((await customer.get('/api/auth/me')).status).toBe(401);
    });

    test('an admin can delete another user and only that user', async () => {
        const admin = await signInAsAdmin();
        const otherId = await addCustomer('other');
        await addCustomer('bystander');

        const response = await admin.delete(`/api/users/${otherId}`);

        expect(response.status).toBe(204);
        expect(await findUser('other')).toBeNull();
        expect(await findUser('bystander')).not.toBeNull();
        expect(await findUser('boss')).not.toBeNull();
    });

    test('the last admin cannot be deleted', async () => {
        const admin = await signInAsAdmin();
        const id = await idOf('boss');

        const response = await admin.delete(`/api/users/${id}`);

        expect(response.status).toBe(409);
        expect(response.body).toEqual({ message: 'You cannot delete the last admin' });
        expect(await findUser('boss')).not.toBeNull();
    });

    test('an admin can delete themselves when another admin exists', async () => {
        const admin = await signInAsAdmin();
        await addCustomer('second-admin');
        const adminRole = await getDb().collection('roles').findOne({ name: 'admin' });
        await getDb().collection('users').updateOne({ username: 'second-admin' }, { $set: { role: adminRole._id } });

        const response = await admin.delete(`/api/users/${await idOf('boss')}`);

        expect(response.status).toBe(204);
        expect(await findUser('boss')).toBeNull();
    });

    test('returns 400 for an id that is not valid and 404 for an unknown user', async () => {
        const admin = await signInAsAdmin();

        expect((await admin.delete('/api/users/not-an-id')).status).toBe(400);
        expect((await admin.delete('/api/users/000000000000000000000000')).status).toBe(404);
    });
});

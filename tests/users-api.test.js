import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { getDb } from '../src/db/connect.js';

const password = 'correct-horse-42';

// Signs in through the real /register and /login forms. Returns a supertest agent
// that keeps the session cookie, like a browser does.
async function signInAs({ username, email, displayName = 'Test User', admin = false }) {
  const agent = request.agent(app);

  await agent.post('/register').type('form').send({
    displayName,
    username,
    email,
    password,
    confirmPassword: password
  });

  if (admin) {
    const db = getDb();
    const adminRole = await db.collection('roles').findOne({ name: 'admin' });
    await db.collection('users').updateOne({ email }, { $set: { role: adminRole._id } });
  }

  await agent.post('/login').type('form').send({ login: email, password });
  return agent;
}

const signInCustomer = (overrides = {}) =>
  signInAs({ username: 'jsmith', email: 'jane@example.com', displayName: 'Jane Smith', ...overrides });

const signInAdmin = (overrides = {}) =>
  signInAs({ username: 'boss', email: 'boss@example.com', displayName: 'Big Boss', admin: true, ...overrides });

// Adds a customer straight into the database (fast, no password hashing) and returns its id.
async function addCustomer(username, displayName = 'Other Person') {
  const db = getDb();
  const customerRole = await db.collection('roles').findOne({ name: 'customer' });
  const result = await db.collection('users').insertOne({
    displayName,
    username,
    email: `${username}@example.com`,
    passwordHash: 'not-a-real-hash',
    role: customerRole._id,
    createdAt: new Date(),
    updatedAt: new Date()
  });
  return String(result.insertedId);
}

const idOf = async (username) =>
  String((await getDb().collection('users').findOne({ username }))._id);

describe('GET /users page', () => {
  test('signed-out visitors are redirected to /login', async () => {
    const response = await request(app).get('/users');

    expect(response.status).toBe(302);
    expect(response.headers.location).toBe('/login');
  });

  test('customers and admins can open the page', async () => {
    const customer = await signInCustomer();
    const admin = await signInAdmin();

    for (const agent of [customer, admin]) {
      const response = await agent.get('/users');
      expect(response.status).toBe(200);
      expect(response.text).toContain('User Admin');
      expect(response.text).toContain('/js/users-admin.js');
    }
  });

  test('the admin dashboard links to it', async () => {
    const admin = await signInAdmin();
    const response = await admin.get('/admin/dashboard');

    expect(response.text).toContain('href="/users"');
  });
});

describe('GET /api/users', () => {
  test('signed-out requests get 401', async () => {
    const response = await request(app).get('/api/users');

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ message: 'Authentication required' });
  });

  test('a customer only sees their own account', async () => {
    const customer = await signInCustomer();
    await addCustomer('someone-else');

    const response = await customer.get('/api/users');

    expect(response.status).toBe(200);
    expect(response.body.users).toHaveLength(1);
    expect(response.body.users[0]).toMatchObject({ username: 'jsmith', role: 'customer' });
  });

  test('an admin sees everyone, sorted by username, without password hashes', async () => {
    const admin = await signInAdmin();
    await addCustomer('zed');
    await addCustomer('amy');

    const response = await admin.get('/api/users');

    expect(response.status).toBe(200);
    expect(response.body.users.map((user) => user.username)).toEqual(['amy', 'boss', 'zed']);
    expect(response.body.users[1].role).toBe('admin');
    for (const user of response.body.users) {
      expect(user).not.toHaveProperty('passwordHash');
    }
  });
});

describe('GET /api/users pagination', () => {
  // 25 users in total: the admin plus 24 customers named user01..user24.
  async function seedTwentyFive() {
    const admin = await signInAdmin({ username: 'aaa-boss' });
    for (let i = 1; i <= 24; i += 1) {
      await addCustomer(`user${String(i).padStart(2, '0')}`);
    }
    return admin;
  }

  test('defaults to 10 per page, sorted by username, with metadata', async () => {
    const admin = await seedTwentyFive();

    const response = await admin.get('/api/users');

    expect(response.status).toBe(200);
    expect(response.body.users).toHaveLength(10);
    expect(response.body.users[0].username).toBe('aaa-boss');
    expect(response.body.meta).toEqual({
      page: 1,
      limit: 10,
      totalItems: 25,
      totalPages: 3,
      hasNextPage: true,
      hasPrevPage: false,
      sort: 'username',
      order: 'asc'
    });
  });

  test('the last page holds the leftovers and has no next page', async () => {
    const admin = await seedTwentyFive();

    const response = await admin.get('/api/users?page=3');

    expect(response.body.users).toHaveLength(5);
    expect(response.body.users[4].username).toBe('user24');
    expect(response.body.meta).toMatchObject({ page: 3, hasNextPage: false, hasPrevPage: true });
  });

  test('pages never overlap', async () => {
    const admin = await seedTwentyFive();

    const first = await admin.get('/api/users?page=1&limit=20');
    const second = await admin.get('/api/users?page=2&limit=20');
    const names = [...first.body.users, ...second.body.users].map((user) => user.username);

    expect(names).toHaveLength(25);
    expect(new Set(names).size).toBe(25);
  });

  test('supports limit and descending order', async () => {
    const admin = await seedTwentyFive();

    const response = await admin.get('/api/users?limit=5&order=desc');

    expect(response.body.users.map((user) => user.username)).toEqual([
      'user24', 'user23', 'user22', 'user21', 'user20'
    ]);
    expect(response.body.meta).toMatchObject({ limit: 5, totalPages: 5, order: 'desc' });
  });

  test('a page past the end returns an empty list with metadata, not an error', async () => {
    const admin = await seedTwentyFive();

    const response = await admin.get('/api/users?page=99');

    expect(response.status).toBe(200);
    expect(response.body.users).toEqual([]);
    expect(response.body.meta).toMatchObject({ page: 99, totalItems: 25, hasNextPage: false });
  });

  test('a customer is still limited to their own account when paging', async () => {
    const customer = await signInCustomer();
    await addCustomer('someone-else');

    const response = await customer.get('/api/users?page=1&limit=1');

    expect(response.body.users).toHaveLength(1);
    expect(response.body.users[0].username).toBe('jsmith');
    expect(response.body.meta).toMatchObject({ totalItems: 1, totalPages: 1 });
  });

  test.each([
    ['page=0', 'page'],
    ['page=abc', 'page'],
    ['page=1.5', 'page'],
    ['limit=0', 'limit'],
    ['limit=51', 'limit'],
    ['limit=ten', 'limit'],
    ['sort=passwordHash', 'sort'],
    ['order=sideways', 'order']
  ])('rejects ?%s with 400', async (query, field) => {
    const admin = await signInAdmin();

    const response = await admin.get(`/api/users?${query}`);

    expect(response.status).toBe(400);
    expect(response.body.message).toContain(field);
    expect(response.body.errors.length).toBeGreaterThan(0);
  });
});

describe('PUT /api/users/:id', () => {
  test('signed-out requests get 401', async () => {
    const id = await addCustomer('target');
    const response = await request(app).put(`/api/users/${id}`).send({ displayName: 'Nope' });

    expect(response.status).toBe(401);
  });

  test('a customer can update their own details, and their session follows', async () => {
    const customer = await signInCustomer();
    const id = await idOf('jsmith');

    const response = await customer.put(`/api/users/${id}`).send({
      displayName: 'Jane Q. Smith',
      email: 'JANE.NEW@example.com'
    });

    expect(response.status).toBe(200);
    expect(response.body.user).toMatchObject({
      id,
      displayName: 'Jane Q. Smith',
      email: 'jane.new@example.com'
    });
    expect(response.body.user).not.toHaveProperty('passwordHash');

    const me = await customer.get('/api/auth/me');
    expect(me.body.user).toMatchObject({ displayName: 'Jane Q. Smith', email: 'jane.new@example.com' });
  });

  test("a customer cannot update someone else's account", async () => {
    const customer = await signInCustomer();
    const otherId = await addCustomer('other');

    const response = await customer.put(`/api/users/${otherId}`).send({ displayName: 'Hacked' });

    expect(response.status).toBe(403);
    expect((await getDb().collection('users').findOne({ username: 'other' })).displayName).toBe('Other Person');
  });

  test('a customer cannot make themselves an admin', async () => {
    const customer = await signInCustomer();
    const id = await idOf('jsmith');

    const response = await customer.put(`/api/users/${id}`).send({ role: 'admin' });

    expect(response.status).toBe(403);
    expect(response.body.message).toBe('Only admins can change roles');

    const db = getDb();
    const user = await db.collection('users').findOne({ username: 'jsmith' });
    expect((await db.collection('roles').findOne({ _id: user.role })).name).toBe('customer');
  });

  test('an admin can update another user, including their role', async () => {
    const admin = await signInAdmin();
    const otherId = await addCustomer('other');

    const response = await admin.put(`/api/users/${otherId}`).send({ displayName: 'Renamed', role: 'admin' });

    expect(response.status).toBe(200);
    expect(response.body.user).toMatchObject({ displayName: 'Renamed', role: 'admin' });
  });

  test('an admin cannot change their own role', async () => {
    const admin = await signInAdmin();
    const id = await idOf('boss');

    const response = await admin.put(`/api/users/${id}`).send({ role: 'customer' });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe('You cannot change your own role');
  });

  test('fields that are not allowed (like passwordHash) are ignored', async () => {
    const customer = await signInCustomer();
    const id = await idOf('jsmith');
    const before = (await getDb().collection('users').findOne({ username: 'jsmith' })).passwordHash;

    const response = await customer.put(`/api/users/${id}`).send({
      displayName: 'Still Jane',
      passwordHash: 'hacked',
      _id: '000000000000000000000000'
    });

    expect(response.status).toBe(200);
    const after = await getDb().collection('users').findOne({ username: 'jsmith' });
    expect(after.passwordHash).toBe(before);
    expect(String(after._id)).toBe(id);
  });

  test('rejects a username or email that is already used with 409', async () => {
    const customer = await signInCustomer();
    await addCustomer('taken');
    const id = await idOf('jsmith');

    const username = await customer.put(`/api/users/${id}`).send({ username: 'taken' });
    const email = await customer.put(`/api/users/${id}`).send({ email: 'taken@example.com' });

    expect(username.status).toBe(409);
    expect(email.status).toBe(409);
  });

  test('rejects invalid input with 400', async () => {
    const customer = await signInCustomer();
    const id = await idOf('jsmith');

    for (const body of [{ email: 'nope' }, { username: 'a' }, { displayName: '  ' }, {}, { unknown: 1 }]) {
      const response = await customer.put(`/api/users/${id}`).send(body);
      expect(response.status).toBe(400);
    }
    expect((await customer.put('/api/users/not-an-id').send({ displayName: 'X' })).status).toBe(400);
  });

  test('an unknown id returns 404 for an admin', async () => {
    const admin = await signInAdmin();
    const response = await admin.put('/api/users/000000000000000000000000').send({ displayName: 'Ghost' });

    expect(response.status).toBe(404);
  });
});

describe('DELETE /api/users/:id', () => {
  test('signed-out requests get 401', async () => {
    const id = await addCustomer('target');
    const response = await request(app).delete(`/api/users/${id}`);

    expect(response.status).toBe(401);
  });

  test("a customer cannot delete someone else's account", async () => {
    const customer = await signInCustomer();
    const otherId = await addCustomer('other');

    const response = await customer.delete(`/api/users/${otherId}`);

    expect(response.status).toBe(403);
    expect(await getDb().collection('users').countDocuments({ username: 'other' })).toBe(1);
  });

  test('a customer can delete their own account, which also signs them out', async () => {
    const customer = await signInCustomer();
    const id = await idOf('jsmith');

    const response = await customer.delete(`/api/users/${id}`);

    expect(response.status).toBe(204);
    expect(await getDb().collection('users').countDocuments({ username: 'jsmith' })).toBe(0);
    expect((await customer.get('/api/auth/me')).status).toBe(401);
  });

  test('an admin can delete another user', async () => {
    const admin = await signInAdmin();
    const otherId = await addCustomer('other');

    const response = await admin.delete(`/api/users/${otherId}`);

    expect(response.status).toBe(204);
    expect(await getDb().collection('users').countDocuments({ username: 'other' })).toBe(0);
    expect((await admin.get('/api/users')).body.users).toHaveLength(1);
  });

  test('the last admin cannot be deleted', async () => {
    const admin = await signInAdmin();
    const id = await idOf('boss');

    const response = await admin.delete(`/api/users/${id}`);

    expect(response.status).toBe(409);
    expect(response.body.message).toBe('You cannot delete the last admin');
    expect(await getDb().collection('users').countDocuments({ username: 'boss' })).toBe(1);
  });

  test('an invalid id returns 400 and an unknown id returns 404', async () => {
    const admin = await signInAdmin();

    expect((await admin.delete('/api/users/not-an-id')).status).toBe(400);
    expect((await admin.delete('/api/users/000000000000000000000000')).status).toBe(404);
  });
});

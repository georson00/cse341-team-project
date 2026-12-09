import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { getDb } from '../src/db/connect.js';
import {
  createUser,
  signIn,
  signInAsAdmin,
  signInAsCustomer
} from './helpers/auth.js';

// These tests make sure the shared helpers in tests/helpers/auth.js keep
// working, since every feature set's tests depend on them.
describe('Test auth helpers', () => {
  test('signInAsCustomer returns an agent signed in as a customer', async () => {
    const { agent, user } = await signInAsCustomer({ withUser: true });

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.user).toMatchObject({ email: user.email, role: 'customer' });
  });

  test('signInAsAdmin returns an agent that can open admin-only pages', async () => {
    const admin = await signInAsAdmin();

    const me = await admin.get('/api/auth/me');
    expect(me.body.user.role).toBe('admin');

    const dashboard = await admin.get('/admin/dashboard');
    expect(dashboard.status).toBe(200);
  });

  test('a customer agent is still forbidden from admin-only pages', async () => {
    const customer = await signInAsCustomer();

    const dashboard = await customer.get('/admin/dashboard');
    expect(dashboard.status).toBe(403);
  });

  test('each call creates a different user, so one test can use several', async () => {
    const first = await signInAsCustomer({ withUser: true });
    const second = await signInAsCustomer({ withUser: true });

    expect(first.user.email).not.toBe(second.user.email);
    expect(await getDb().collection('users').countDocuments()).toBe(2);
  });

  test('accepts overrides such as a specific email', async () => {
    const { user } = await signInAsCustomer({ withUser: true, username: 'traveler', email: 'traveler@example.com' });

    expect(user.email).toBe('traveler@example.com');
  });

  test('createUser and signIn can be used separately', async () => {
    const user = await createUser();
    const agent = await signIn(user);

    expect((await agent.get('/api/auth/me')).status).toBe(200);
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
  });

  test('signIn throws a clear error for a wrong password', async () => {
    const user = await createUser();

    await expect(signIn({ ...user, password: 'wrong-password' })).rejects.toThrow(/Signing in/);
  });
});

// Shared authentication helpers for automated tests (W06 team convention).
//
// Every helper goes through the real /register and /login routes, so the
// session cookie, password hashing and role lookup are the same as in the app.
// The database is reset before each test (tests/setup.js), so users created
// here only exist for the current test.
//
// Usage:
//   import { signInAsAdmin, signInAsCustomer } from './helpers/auth.js';
//
//   const admin = await signInAsAdmin();
//   const response = await admin.get('/api/bookings');
//
//   const { agent, user } = await signInAsCustomer({ withUser: true });
//   // user.email is the signed-in customer's email

import request from 'supertest';
import app from '../../app.js';
import { getDb } from '../../src/db/connect.js';

export const TEST_PASSWORD = 'correct-horse-42';

let userCount = 0;

// Builds unique registration data so one test can create several users.
export const buildUser = (overrides = {}) => {
  userCount += 1;
  const username = overrides.username || `test-user-${userCount}`;

  return {
    displayName: `Test User ${userCount}`,
    username,
    email: `${username}@example.com`,
    password: TEST_PASSWORD,
    ...overrides
  };
};

// Gives an existing user a role from the seeded "roles" collection.
export const setUserRole = async (email, roleName) => {
  const db = getDb();
  const role = await db.collection('roles').findOne({ name: roleName });
  if (!role) {
    throw new Error(`Role "${roleName}" is not seeded`);
  }

  const result = await db
    .collection('users')
    .updateOne({ email: email.toLowerCase() }, { $set: { role: role._id } });
  if (result.matchedCount === 0) {
    throw new Error(`No user with email "${email}"`);
  }
};

// Creates a user through POST /register (always a customer) and returns the
// data that was used, including the plain-text password for signing in.
export const createUser = async (overrides = {}) => {
  const user = buildUser(overrides);
  const response = await request(app)
    .post('/register')
    .type('form')
    .send({ ...user, confirmPassword: user.password });

  if (response.status !== 302) {
    throw new Error(`Registering "${user.username}" failed with status ${response.status}`);
  }

  return user;
};

// Signs an existing user in and returns a Supertest agent that keeps the
// session cookie for every request made with it.
export const signIn = async (user) => {
  const agent = request.agent(app);
  const response = await agent
    .post('/login')
    .type('form')
    .send({ login: user.email, password: user.password });

  if (response.status !== 302 || response.headers.location === '/login') {
    throw new Error(`Signing in as "${user.email}" failed with status ${response.status}`);
  }

  return agent;
};

// Creates a user with the given role, signs in, and returns the agent.
// Pass { withUser: true } to get { agent, user } instead.
export const signInAs = async (roleName, { withUser = false, ...overrides } = {}) => {
  const user = await createUser(overrides);
  if (roleName !== 'customer') {
    await setUserRole(user.email, roleName);
  }

  const agent = await signIn(user);
  return withUser ? { agent, user } : agent;
};

export const signInAsCustomer = (options) => signInAs('customer', options);
export const signInAsAdmin = (options) => signInAs('admin', options);

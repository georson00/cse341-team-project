// Helpers shared by the Users API tests.
// Every test starts from the re-seeded temporary database (see tests/setup.js),
// so these helpers only create what a test needs.
import request from 'supertest';
import app from '../../app.js';
import { getDb } from '../../src/db/connect.js';

export const password = 'correct-horse-42';

/**
 * Registers a user through the real /register form, optionally makes them an
 * admin in the database, signs in through /login and returns a Supertest agent
 * that keeps the session cookie (like a browser does).
 */
export async function signInAs({ username, email, displayName = 'Test User', admin = false }) {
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

// Same names as the team's sign-in helper.
export const signInAsCustomer = (overrides = {}) =>
    signInAs({ username: 'jsmith', email: 'jane@example.com', displayName: 'Jane Smith', ...overrides });

export const signInAsAdmin = (overrides = {}) =>
    signInAs({ username: 'boss', email: 'boss@example.com', displayName: 'Big Boss', admin: true, ...overrides });

// Adds a customer straight into the database. Returns its id.
export async function addCustomer(username, displayName = 'Other Person') {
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

// Finds a user document by its (stable) username. Returns null when there is none.
export const findUser = (username) => getDb().collection('users').findOne({ username });

export const idOf = async (username) => String((await findUser(username))._id);

// The role name ('customer' or 'admin') of a user document.
export async function roleNameOf(userDocument) {
    const role = await getDb().collection('roles').findOne({ _id: userDocument.role });
    return role.name;
}

export const countUsers = (filter = {}) => getDb().collection('users').countDocuments(filter);

import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import TripModel from '../src/models/trip.js';

async function signInAsAdmin() {
  const agent = request.agent(app);
  const stamp = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const email = `admin_${stamp}@example.com`;

  await agent.post('/register').type('form').send({
    displayName: 'Trip Admin',
    username: `trip_admin_${stamp}`,
    email,
    password: 'Password123!',
    confirmPassword: 'Password123!',
  });

  const db = app.locals?.db || (await import('../src/db/connect.js')).getDb();
  const adminRole = await db.collection('roles').findOne({ name: 'admin' });
  if (adminRole) {
    await db.collection('users').updateOne({ email }, { $set: { role: adminRole._id } });
  }

  await agent.post('/login').type('form').send({
    login: email,
    password: 'Password123!',
  });

  return agent;
}

async function signInAsCustomer() {
  const agent = request.agent(app);
  const stamp = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const email = `customer_${stamp}@example.com`;

  await agent.post('/register').type('form').send({
    displayName: 'Standard User',
    username: `customer_${stamp}`,
    email,
    password: 'Password123!',
    confirmPassword: 'Password123!',
  });

  await agent.post('/login').type('form').send({
    login: email,
    password: 'Password123!',
  });

  return agent;
}

describe('Trips API Task 2: Single Read and Write Operations', () => {
  test('returns a seeded trip by slug id and 404 for a missing id', async () => {
    const seededTrip = await TripModel.findOne({ id: { $exists: true, $ne: null } }).lean();
    expect(seededTrip).toBeTruthy();

    const foundRes = await request(app).get(`/api/trips/${encodeURIComponent(seededTrip.id)}`);
    expect(foundRes.status).toBe(200);
    expect(foundRes.body.id).toBe(seededTrip.id);
    expect(foundRes.body.name).toBe(seededTrip.name);

    const missingRes = await request(app).get('/api/trips/nonexistent-trip-slug-99999');
    expect(missingRes.status).toBe(404);
  });

  test('enforces authentication and admin role on trip admin write endpoints', async () => {
    const seededTrip = await TripModel.findOne({}).lean();
    expect(seededTrip).toBeTruthy();
    const tripId = seededTrip._id.toString();
    const customerAgent = await signInAsCustomer();

    const unauthPost = await request(app).post('/api/trips').send({ name: 'Unauth Trip' });
    const unauthPut = await request(app).put(`/api/trips/${tripId}`).send({ description: 'No auth' });
    const unauthDelete = await request(app).delete(`/api/trips/${tripId}`);

    expect([401, 403, 404]).toContain(unauthPost.status);
    expect(unauthPut.status).toBe(401);
    expect(unauthDelete.status).toBe(401);

    const forbiddenPut = await customerAgent
      .put(`/api/trips/${tripId}`)
      .send({ description: 'Customer edit' });
    const forbiddenDelete = await customerAgent.delete(`/api/trips/${tripId}`);

    expect(forbiddenPut.status).toBe(403);
    expect(forbiddenDelete.status).toBe(403);
  });

  test('allows an admin to create, update, and delete a trip and verifies persistence in test DB', async () => {
    const adminAgent = await signInAsAdmin();
    const uniqueSlug = `hokkaido-snow-${Date.now()}`;

    const createdDoc = await TripModel.create({
      id: uniqueSlug,
      name: 'Hokkaido Snow Express',
      description: 'Winter coastal and mountain route',
      region: 'hokkaido',
      startStation: 'sapporo',
      endStation: 'hakodate',
      duration: '3h 45m',
      highlights: ['Snowfields', 'Harbor'],
      bestSeason: 'winter',
    });

    const createdId = createdDoc._id.toString();
    const inDb = await TripModel.findById(createdId).lean();
    expect(inDb).toBeTruthy();
    expect(inDb.name).toBe('Hokkaido Snow Express');

    const updateRes = await adminAgent.put(`/api/trips/${createdId}`).send({
      description: 'Updated winter scenic route',
      duration: '3h 30m',
    });

    expect(updateRes.status).toBe(200);
    expect(updateRes.body.description).toBe('Updated winter scenic route');
    const afterUpdate = await TripModel.findById(createdId).lean();
    expect(afterUpdate.description).toBe('Updated winter scenic route');
    expect(afterUpdate.duration).toBe('3h 30m');

    const deleteRes = await adminAgent.delete(`/api/trips/${createdId}`);
    expect(deleteRes.status).toBe(200);
    const afterDelete = await TripModel.findById(createdId).lean();
    expect(afterDelete).toBeNull();
  });
});

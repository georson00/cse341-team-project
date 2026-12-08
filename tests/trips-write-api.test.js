// W06 Trips API – Task 2: write tests for POST, PUT and DELETE /api/trips.
// These routes require the admin role (src/routes/trip-admin.js).
// tests/setup.js resets the temporary database before every test, so trips
// created, changed or deleted here never affect another test.
import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { getDb } from '../src/db/connect.js';
import { signInAsAdmin, signInAsCustomer } from './helpers/auth.js';

const SEEDED_TRIP_COUNT = 6;

// A valid ObjectId that does not belong to any trip.
const MISSING_OBJECT_ID = '665f1c2e9b1e8a0012345678';

const trips = () => getDb().collection('trips');

// PUT and DELETE use the MongoDB _id. Look it up by the trip's stable slug
// instead of copying a generated id into the test.
const tripObjectId = async (slug) => {
  const trip = await trips().findOne({ id: slug });
  return trip._id.toString();
};

const newTrip = {
  name: '  Test Express  ',
  description: 'A trip created by the write tests.',
  startStation: 'osaka',
  endStation: 'kyoto',
  duration: '1 hour',
  highlights: 'Rivers, Temples , ,Bridges'
};

describe('POST /api/trips', () => {
  test('creates a trip as an admin and saves it in the database', async () => {
    const admin = await signInAsAdmin();

    const response = await admin.post('/api/trips').send(newTrip);

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      id: 'test-express',
      name: 'Test Express',
      startStation: 'osaka',
      endStation: 'kyoto',
      duration: '1 hour',
      highlights: ['Rivers', 'Temples', 'Bridges']
    });
    expect(response.body._id).toBeDefined();

    const saved = await trips().findOne({ id: 'test-express' });
    expect(saved).toMatchObject({
      name: 'Test Express',
      description: 'A trip created by the write tests.',
      highlights: ['Rivers', 'Temples', 'Bridges']
    });
    expect(saved._id.toString()).toBe(response.body._id);
    expect(await trips().countDocuments()).toBe(SEEDED_TRIP_COUNT + 1);
  });

  test('gives a second trip with the same name a different id', async () => {
    const admin = await signInAsAdmin();

    await admin.post('/api/trips').send({ name: 'Test Express' });
    const second = await admin.post('/api/trips').send({ name: 'Test Express' });

    expect(second.status).toBe(201);
    expect(second.body.id).toBe('test-express-2');
    expect(await trips().countDocuments({ name: 'Test Express' })).toBe(2);
  });

  test('returns 400 and saves nothing when the name is missing', async () => {
    const admin = await signInAsAdmin();

    const response = await admin.post('/api/trips').send({ description: 'No name' });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ message: 'Trip name is required' });
    expect(await trips().countDocuments()).toBe(SEEDED_TRIP_COUNT);
  });

  test('returns 401 for a signed-out visitor and saves nothing', async () => {
    const response = await request(app).post('/api/trips').send(newTrip);

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ message: 'Authentication required' });
    expect(await trips().countDocuments()).toBe(SEEDED_TRIP_COUNT);
  });

  test('returns 403 for a signed-in customer and saves nothing', async () => {
    const customer = await signInAsCustomer();

    const response = await customer.post('/api/trips').send(newTrip);

    expect(response.status).toBe(403);
    expect(response.body).toEqual({ message: 'Forbidden' });
    expect(await trips().countDocuments()).toBe(SEEDED_TRIP_COUNT);
  });
});

describe('PUT /api/trips/:id', () => {
  test('updates a seeded trip as an admin and saves the change', async () => {
    const admin = await signInAsAdmin();
    const id = await tripObjectId('sakura-valley');

    const response = await admin.put(`/api/trips/${id}`).send({
      description: '  Updated description.  ',
      highlights: ['Cherry blossoms', 'Riverside path']
    });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      _id: id,
      id: 'sakura-valley',
      description: 'Updated description.',
      highlights: ['Cherry blossoms', 'Riverside path']
    });

    const saved = await trips().findOne({ id: 'sakura-valley' });
    expect(saved.description).toBe('Updated description.');
    expect(saved.highlights).toEqual(['Cherry blossoms', 'Riverside path']);
    // Fields that were not sent keep their seeded values.
    expect(saved).toMatchObject({ name: 'Sakura Valley Limited', region: 'kansai', bestSeason: 'spring' });
  });

  test('returns 400 and changes nothing when the new name is empty', async () => {
    const admin = await signInAsAdmin();
    const id = await tripObjectId('sakura-valley');

    const response = await admin.put(`/api/trips/${id}`).send({ name: '   ' });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ message: 'Trip name cannot be empty' });
    expect((await trips().findOne({ id: 'sakura-valley' })).name).toBe('Sakura Valley Limited');
  });

  test('returns 400 when no valid fields are sent', async () => {
    const admin = await signInAsAdmin();
    const id = await tripObjectId('sakura-valley');

    const response = await admin.put(`/api/trips/${id}`).send({ region: 'hokkaido' });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ message: 'No valid fields provided for update' });
    expect((await trips().findOne({ id: 'sakura-valley' })).region).toBe('kansai');
  });

  test('returns 400 for an id that is not a valid ObjectId', async () => {
    const admin = await signInAsAdmin();

    const response = await admin.put('/api/trips/sakura-valley').send({ name: 'New name' });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ message: 'Invalid trip id' });
  });

  test('returns 404 for a trip that does not exist', async () => {
    const admin = await signInAsAdmin();

    const response = await admin.put(`/api/trips/${MISSING_OBJECT_ID}`).send({ name: 'New name' });

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ message: 'Trip not found' });
  });

  test('returns 401 signed out and 403 for a customer, without changing the trip', async () => {
    const id = await tripObjectId('sakura-valley');
    const customer = await signInAsCustomer();

    const signedOut = await request(app).put(`/api/trips/${id}`).send({ name: 'Hacked' });
    const asCustomer = await customer.put(`/api/trips/${id}`).send({ name: 'Hacked' });

    expect(signedOut.status).toBe(401);
    expect(asCustomer.status).toBe(403);
    expect((await trips().findOne({ id: 'sakura-valley' })).name).toBe('Sakura Valley Limited');
  });
});

describe('DELETE /api/trips/:id', () => {
  test('deletes a seeded trip as an admin and removes it from the database', async () => {
    const admin = await signInAsAdmin();
    const id = await tripObjectId('winter-wetlands');

    const response = await admin.delete(`/api/trips/${id}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ message: 'Trip deleted', id });
    expect(await trips().findOne({ id: 'winter-wetlands' })).toBeNull();
    expect(await trips().countDocuments()).toBe(SEEDED_TRIP_COUNT - 1);
  });

  test('returns 404 for a trip that does not exist and deletes nothing', async () => {
    const admin = await signInAsAdmin();

    const response = await admin.delete(`/api/trips/${MISSING_OBJECT_ID}`);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ message: 'Trip not found' });
    expect(await trips().countDocuments()).toBe(SEEDED_TRIP_COUNT);
  });

  test('returns 400 for an id that is not a valid ObjectId', async () => {
    const admin = await signInAsAdmin();

    const response = await admin.delete('/api/trips/winter-wetlands');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ message: 'Invalid trip id' });
    expect(await trips().countDocuments()).toBe(SEEDED_TRIP_COUNT);
  });

  test('returns 401 signed out and 403 for a customer, without deleting the trip', async () => {
    const id = await tripObjectId('winter-wetlands');
    const customer = await signInAsCustomer();

    const signedOut = await request(app).delete(`/api/trips/${id}`);
    const asCustomer = await customer.delete(`/api/trips/${id}`);

    expect(signedOut.status).toBe(401);
    expect(asCustomer.status).toBe(403);
    expect(await trips().findOne({ id: 'winter-wetlands' })).not.toBeNull();
  });
});

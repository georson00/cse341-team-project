import { describe, expect, test } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import app from '../app.js';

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

  const db = mongoose.connection.db;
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

describe('Trips API (/api/trips)', () => {
  test('allows public GET /api/trips without authentication', async () => {
    const response = await request(app).get('/api/trips');

    expect(response.status).toBe(200);
    expect(Array.isArray(response.body)).toBe(true);
  });

  test('rejects unauthenticated POST /api/trips with 401', async () => {
    const response = await request(app).post('/api/trips').send({
      name: 'Alpine Express',
      originStation: 'Tokyo',
      destinationStation: 'Kyoto',
    });

    expect(response.status).toBe(401);
  });

  test('rejects a signed-in customer on POST /api/trips with 403', async () => {
    const agent = request.agent(app);
    const stamp = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    await agent.post('/register').type('form').send({
      displayName: 'Customer W06',
      username: `customer_${stamp}`,
      email: `customer_${stamp}@example.com`,
      password: 'Password123!',
      confirmPassword: 'Password123!',
    });

    await agent.post('/login').type('form').send({
      login: `customer_${stamp}@example.com`,
      password: 'Password123!',
    });

    const response = await agent.post('/api/trips').send({
      name: 'Customer Attempt Trip',
    });

    expect(response.status).toBe(403);
  });

  test('createTrip creates a trip for an admin with slug id and normalized highlights', async () => {
    const adminAgent = await signInAsAdmin();

    const response = await adminAgent.post('/api/trips').send({
      name: '  Coastal Scenic Line  ',
      description: 'Ocean views along the coast',
      region: 'Kyushu',
      startStation: 'Fukuoka',
      endStation: 'Nagasaki',
      duration: '2h 15m',
      highlights: ' Cliffs , Bays, , Sunset ',
    });

    expect(response.status).toBe(201);
    expect(response.body.name).toBe('Coastal Scenic Line');
    expect(response.body.id).toBe('coastal-scenic-line');
    expect(response.body.highlights).toEqual(['Cliffs', 'Bays', 'Sunset']);
  });

  test('createTrip returns 400 when name is missing', async () => {
    const adminAgent = await signInAsAdmin();

    const response = await adminAgent.post('/api/trips').send({
      description: 'Missing name should fail',
    });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ message: 'Trip name is required' });
  });
});

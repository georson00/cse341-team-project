import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';

describe('Trips Admin API (/api/trips)', () => {
  test('rejects unauthenticated GET /api/trips with 401', async () => {
    const response = await request(app).get('/api/trips');

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ message: 'Authentication required' });
  });

  test('rejects unauthenticated POST /api/trips with 401', async () => {
    const response = await request(app).post('/api/trips').send({
      trainNumber: 'EXP-101',
      origin: 'Tokyo',
      destination: 'Kyoto',
    });

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ message: 'Authentication required' });
  });

  test('rejects a signed-in customer on GET /api/trips with 403', async () => {
    const agent = request.agent(app);

    await agent.post('/register').type('form').send({
      displayName: 'Customer W06',
      username: 'customer_w06',
      email: 'customer_w06@example.com',
      password: 'Password123!',
      confirmPassword: 'Password123!',
    });

    await agent.post('/login').type('form').send({
      login: 'customer_w06@example.com',
      password: 'Password123!',
    });

    const response = await agent.get('/api/trips');
    expect(response.status).toBe(403);
    expect(response.body).toEqual({ message: 'Forbidden' });
  });
});

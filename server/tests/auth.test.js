const mongoose = require('mongoose');
const { app, request, signupUser, auth } = require('./helpers');
const User = require('../src/models/user');

describe('POST /api/auth/signup', () => {
  test('creates an account and returns a token', async () => {
    const { response } = await signupUser({ username: 'mona', email: 'mona@example.com' });

    expect(response.status).toBe(201);
    expect(response.body.token).toEqual(expect.any(String));
    expect(response.body.user).toMatchObject({ username: 'mona', email: 'mona@example.com' });
    expect(response.body.user.passwordHash).toBeUndefined();
  });

  test('stores a bcrypt hash, never the plain password', async () => {
    await signupUser({ username: 'hazem', email: 'hazem@example.com', password: 'sup3rsecret' });

    const stored = await User.findOne({ username: 'hazem' }).select('+passwordHash');
    expect(stored.passwordHash).not.toBe('sup3rsecret');
    expect(stored.passwordHash).toMatch(/^\$2[aby]\$/);
    expect(await stored.checkPassword('sup3rsecret')).toBe(true);
    expect(await stored.checkPassword('wrong-password')).toBe(false);
  });

  test('refuses a duplicate email', async () => {
    await signupUser({ username: 'first', email: 'same@example.com' });
    const { response } = await signupUser({ username: 'second', email: 'same@example.com' });

    expect(response.status).toBe(409);
    expect(await User.countDocuments({ email: 'same@example.com' })).toBe(1);
  });

  test('refuses a password shorter than eight characters', async () => {
    const { response } = await signupUser({ username: 'shorty', password: 'abc123' });

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/at least 8/);
    expect(await User.countDocuments({ username: 'shorty' })).toBe(0);
  });

  test('refuses an invalid username', async () => {
    const { response } = await signupUser({ username: 'bad name!' });

    expect(response.status).toBe(400);
  });
});

describe('POST /api/auth/login', () => {
  test('returns a working token for the right password', async () => {
    const { payload } = await signupUser({ username: 'sara', email: 'sara@example.com' });

    const response = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'sara@example.com', password: payload.password });

    expect(response.status).toBe(200);
    expect(response.body.token).toEqual(expect.any(String));

    const me = await request(app).get('/api/auth/me').set(auth(response.body.token));
    expect(me.status).toBe(200);
    expect(me.body.user.username).toBe('sara');
  });

  test('accepts the username as the identifier too', async () => {
    const { payload } = await signupUser({ username: 'kareem', email: 'kareem@example.com' });

    const response = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'kareem', password: payload.password });

    expect(response.status).toBe(200);
  });

  test('rejects a wrong password', async () => {
    await signupUser({ username: 'nour', email: 'nour@example.com' });

    const response = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'nour@example.com', password: 'not-the-password' });

    expect(response.status).toBe(401);
  });

  test('rejects an unknown account', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'ghost@example.com', password: 'password123' });

    expect(response.status).toBe(401);
  });
});

describe('GET /api/auth/me', () => {
  test('requires a token', async () => {
    const response = await request(app).get('/api/auth/me');
    expect(response.status).toBe(401);
  });

  test('rejects a forged token', async () => {
    const response = await request(app).get('/api/auth/me').set(auth('not.a.real.token'));
    expect(response.status).toBe(401);
  });
});

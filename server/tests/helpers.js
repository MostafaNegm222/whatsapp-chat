const request = require('supertest');
const { createApp } = require('../src/app');

const app = createApp();

let counter = 0;

async function signupUser(overrides = {}) {
  counter += 1;
  const payload = {
    username: `user${counter}`,
    displayName: `User ${counter}`,
    email: `user${counter}@example.com`,
    password: 'password123',
    ...overrides,
  };
  const response = await request(app).post('/api/auth/signup').send(payload);
  return { response, payload, token: response.body.token, user: response.body.user };
}

function auth(token) {
  return { Authorization: `Bearer ${token}` };
}

module.exports = { app, request, signupUser, auth };

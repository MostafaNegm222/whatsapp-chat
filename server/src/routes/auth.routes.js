const express = require('express');
const User = require('../models/user');
const { signToken, requireAuth } = require('../middleware/auth');
const { HttpError } = require('../middleware/errors');

const router = express.Router();

function readCredentials(body) {
  const username = String(body.username || '').trim().toLowerCase();
  const displayName = String(body.displayName || body.username || '').trim();
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  return { username, displayName, email, password };
}

router.post('/signup', async (req, res, next) => {
  try {
    const { username, displayName, email, password } = readCredentials(req.body || {});
    if (!username || !email || !password) {
      throw new HttpError(400, 'username, email and password are required');
    }
    if (password.length < User.PASSWORD_MIN_LENGTH) {
      throw new HttpError(400, `Password must be at least ${User.PASSWORD_MIN_LENGTH} characters`);
    }
    if (await User.findOne({ $or: [{ email }, { username }] })) {
      throw new HttpError(409, 'That email or username is already taken');
    }
    const user = new User({ username, displayName: displayName || username, email });
    await user.setPassword(password);
    await user.save();
    res.status(201).json({ token: signToken(user), user: user.toPublicJSON() });
  } catch (error) {
    next(error);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const identifier = String((req.body || {}).identifier || (req.body || {}).email || '')
      .trim()
      .toLowerCase();
    const password = String((req.body || {}).password || '');
    if (!identifier || !password) throw new HttpError(400, 'identifier and password are required');

    const user = await User.findOne({
      $or: [{ email: identifier }, { username: identifier }],
    }).select('+passwordHash');
    if (!user || !(await user.checkPassword(password))) {
      throw new HttpError(401, 'Wrong email/username or password');
    }
    res.json({ token: signToken(user), user: user.toPublicJSON() });
  } catch (error) {
    next(error);
  }
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user.toPublicJSON() });
});

module.exports = router;

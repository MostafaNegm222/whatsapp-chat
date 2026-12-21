const jwt = require('jsonwebtoken');
const User = require('../models/user');
const env = require('../config/env');
const { HttpError } = require('./errors');

function signToken(user) {
  return jwt.sign({ sub: user._id.toString(), username: user.username }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });
}

function verifyToken(token) {
  return jwt.verify(token, env.jwtSecret);
}

async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) {
      throw new HttpError(401, 'Missing bearer token');
    }
    const payload = verifyToken(token);
    const user = await User.findById(payload.sub);
    if (!user) throw new HttpError(401, 'Account no longer exists');
    req.user = user;
    return next();
  } catch (error) {
    if (error instanceof HttpError) return next(error);
    return next(new HttpError(401, 'Invalid or expired token'));
  }
}

module.exports = { signToken, verifyToken, requireAuth };

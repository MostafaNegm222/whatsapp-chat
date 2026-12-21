const express = require('express');
const User = require('../models/user');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const search = String(req.query.search || '').trim();
    const filter = { _id: { $ne: req.user._id } };
    if (search) {
      const pattern = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ username: pattern }, { displayName: pattern }];
    }
    const users = await User.find(filter).sort({ displayName: 1 }).limit(30);
    res.json({ users: users.map((user) => user.toPublicJSON()) });
  } catch (error) {
    next(error);
  }
});

module.exports = router;

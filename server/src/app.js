const express = require('express');
const cors = require('cors');
const env = require('./config/env');
const authRoutes = require('./routes/auth.routes');
const userRoutes = require('./routes/users.routes');
const conversationRoutes = require('./routes/conversations.routes');
const { notFound, errorHandler } = require('./middleware/errors');

function createApp() {
  const app = express();
  const allowAll = env.clientOrigins.includes('*');

  app.use(
    cors({
      origin: allowAll ? true : env.clientOrigins,
    }),
  );
  app.use(express.json({ limit: '32kb' }));

  app.get('/api/health', (req, res) => {
    res.json({ ok: true, uptime: Math.round(process.uptime()) });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/conversations', conversationRoutes);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };

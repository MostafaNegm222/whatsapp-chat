const http = require('http');
const env = require('./config/env');
const { connectDatabase } = require('./config/db');
const { createApp } = require('./app');
const { initSockets } = require('./sockets/chat.socket');

async function start() {
  await connectDatabase(env.mongoUri, env.mongoDbName);

  const app = createApp();
  const httpServer = http.createServer(app);
  initSockets(httpServer, { clientOrigins: env.clientOrigins });

  httpServer.listen(env.port, () => {
    console.log(`Chat API listening on port ${env.port}`);
  });
}

start().catch((error) => {
  console.error('Failed to start the chat API', error);
  process.exit(1);
});

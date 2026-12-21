require('dotenv').config();

const isProduction = process.env.NODE_ENV === 'production';

function requiredInProduction(name, fallback) {
  const value = process.env[name];
  if (value && value.trim() !== '') return value;
  if (isProduction) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return fallback;
}

const env = {
  isProduction,
  port: Number(process.env.PORT) || 4000,
  mongoUri: requiredInProduction('MONGO_URI', 'mongodb://127.0.0.1:27017/chat'),
  mongoDbName: process.env.MONGO_DB_NAME || undefined,
  jwtSecret: requiredInProduction('JWT_SECRET', 'dev-only-insecure-secret'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientOrigins: (process.env.CLIENT_ORIGIN || '*')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean),
};

module.exports = env;

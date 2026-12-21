const mongoose = require('mongoose');

async function connectDatabase(uri, dbName) {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, dbName ? { dbName } : {});
  return mongoose.connection;
}

async function disconnectDatabase() {
  await mongoose.disconnect();
}

module.exports = { connectDatabase, disconnectDatabase };

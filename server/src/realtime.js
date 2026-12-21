let io = null;

function setIo(instance) {
  io = instance;
}

function getIo() {
  return io;
}

function emitToConversation(conversationId, event, payload) {
  if (!io) return;
  io.to(`conv:${conversationId}`).emit(event, payload);
}

function emitToUser(userId, event, payload) {
  if (!io) return;
  io.to(`user:${userId}`).emit(event, payload);
}

module.exports = { setIo, getIo, emitToConversation, emitToUser };

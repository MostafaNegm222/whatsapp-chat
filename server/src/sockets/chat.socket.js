const { Server } = require('socket.io');
const Conversation = require('../models/conversation');
const Message = require('../models/message');
const { verifyToken } = require('../middleware/auth');
const { messageToJSON } = require('../serializers');
const { setIo } = require('../realtime');

function initSockets(httpServer, options = {}) {
  const allowAll = !options.clientOrigins || options.clientOrigins.includes('*');
  const io = new Server(httpServer, {
    cors: { origin: allowAll ? true : options.clientOrigins },
  });
  setIo(io);

  io.use((socket, next) => {
    const token = socket.handshake.auth && socket.handshake.auth.token;
    if (!token) return next(new Error('Missing token'));
    try {
      const payload = verifyToken(token);
      socket.data.userId = payload.sub;
      return next();
    } catch (error) {
      return next(new Error('Invalid or expired token'));
    }
  });

  io.on('connection', async (socket) => {
    const userId = socket.data.userId;
    socket.join(`user:${userId}`);

    try {
      const conversations = await Conversation.find({ participants: userId }).select('_id');
      conversations.forEach((conversation) => socket.join(`conv:${conversation._id}`));
    } catch (error) {
      console.error('Could not join conversations on connect', error.message);
    }

    socket.on('conversation:join', async (payload, ack) => {
      try {
        const conversationId = String((payload || {}).conversationId || '');
        const conversation = await Conversation.findOne({
          _id: conversationId,
          participants: userId,
        });
        if (!conversation) {
          if (typeof ack === 'function') ack({ ok: false, error: 'Conversation not found' });
          return;
        }
        socket.join(`conv:${conversation._id}`);
        if (typeof ack === 'function') ack({ ok: true });
      } catch (error) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Could not join conversation' });
      }
    });

    socket.on('message:send', async (payload, ack) => {
      try {
        const conversationId = String((payload || {}).conversationId || '');
        const body = String((payload || {}).body || '').trim();
        if (!body) {
          if (typeof ack === 'function') ack({ ok: false, error: 'Message body is required' });
          return;
        }
        const conversation = await Conversation.findOne({
          _id: conversationId,
          participants: userId,
        });
        if (!conversation) {
          if (typeof ack === 'function') ack({ ok: false, error: 'Conversation not found' });
          return;
        }
        const message = await Message.create({
          conversation: conversation._id,
          sender: userId,
          body,
        });
        conversation.lastMessageAt = message.createdAt;
        await conversation.save();
        await message.populate('sender');
        const dto = messageToJSON(message);
        io.to(`conv:${conversation._id}`).emit('message:new', dto);
        conversation.participants.forEach((participant) => {
          io.to(`user:${participant}`).emit('message:new', dto);
        });
        if (typeof ack === 'function') ack({ ok: true, message: dto });
      } catch (error) {
        console.error('message:send failed', error.message);
        if (typeof ack === 'function') ack({ ok: false, error: 'Could not send message' });
      }
    });
  });

  return io;
}

module.exports = { initSockets };

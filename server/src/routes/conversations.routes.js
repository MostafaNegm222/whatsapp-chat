const express = require('express');
const mongoose = require('mongoose');
const Conversation = require('../models/conversation');
const Message = require('../models/message');
const User = require('../models/user');
const { requireAuth } = require('../middleware/auth');
const { HttpError } = require('../middleware/errors');
const { messageToJSON, conversationToJSON } = require('../serializers');
const { emitToConversation, emitToUser } = require('../realtime');

const router = express.Router();
router.use(requireAuth);

async function loadMembership(conversationId, userId) {
  if (!mongoose.isValidObjectId(conversationId)) {
    throw new HttpError(404, 'Conversation not found');
  }
  const conversation = await Conversation.findById(conversationId);
  if (!conversation) throw new HttpError(404, 'Conversation not found');
  const isMember = conversation.participants.some((id) => id.toString() === String(userId));
  if (!isMember) throw new HttpError(403, 'You are not part of this conversation');
  return conversation;
}

async function describeConversations(conversations, userId) {
  const described = [];
  for (const conversation of conversations) {
    const otherId = conversation.participants.find((id) => id.toString() !== String(userId));
    const [other, lastMessage] = await Promise.all([
      otherId ? User.findById(otherId) : Promise.resolve(null),
      Message.findOne({ conversation: conversation._id }).sort({ createdAt: -1 }).populate('sender'),
    ]);
    described.push(conversationToJSON(conversation, userId, lastMessage, other));
  }
  return described;
}

router.get('/', async (req, res, next) => {
  try {
    const conversations = await Conversation.find({ participants: req.user._id }).sort({
      lastMessageAt: -1,
    });
    res.json({ conversations: await describeConversations(conversations, req.user._id) });
  } catch (error) {
    next(error);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const participantId = String((req.body || {}).participantId || '');
    if (!mongoose.isValidObjectId(participantId)) throw new HttpError(400, 'participantId is required');
    if (participantId === String(req.user._id)) {
      throw new HttpError(400, 'You cannot start a conversation with yourself');
    }
    const participant = await User.findById(participantId);
    if (!participant) throw new HttpError(404, 'That user does not exist');

    let conversation = await Conversation.findDirect(req.user._id, participant._id);
    const created = !conversation;
    if (!conversation) {
      conversation = await Conversation.create({
        participants: [req.user._id, participant._id],
      });
    }
    const [described] = await describeConversations([conversation], req.user._id);
    if (created) {
      emitToUser(participant._id, 'conversation:new', described);
      emitToUser(req.user._id, 'conversation:new', described);
    }
    res.status(created ? 201 : 200).json({ conversation: described });
  } catch (error) {
    next(error);
  }
});

router.get('/:conversationId/messages', async (req, res, next) => {
  try {
    const conversation = await loadMembership(req.params.conversationId, req.user._id);
    const limit = Math.min(Number(req.query.limit) || 50, 100);
    const filter = { conversation: conversation._id };
    if (req.query.before) {
      const before = new Date(String(req.query.before));
      if (!Number.isNaN(before.getTime())) filter.createdAt = { $lt: before };
    }
    const messages = await Message.find(filter)
      .sort({ createdAt: -1 })
      .limit(limit)
      .populate('sender');
    res.json({ messages: messages.reverse().map(messageToJSON) });
  } catch (error) {
    next(error);
  }
});

router.post('/:conversationId/messages', async (req, res, next) => {
  try {
    const conversation = await loadMembership(req.params.conversationId, req.user._id);
    const body = String((req.body || {}).body || '').trim();
    if (!body) throw new HttpError(400, 'Message body is required');
    if (body.length > 2000) throw new HttpError(400, 'Message is longer than 2000 characters');

    const message = await Message.create({
      conversation: conversation._id,
      sender: req.user._id,
      body,
    });
    conversation.lastMessageAt = message.createdAt;
    await conversation.save();
    await message.populate('sender');

    const payload = messageToJSON(message);
    emitToConversation(conversation._id, 'message:new', payload);
    conversation.participants.forEach((participant) => {
      emitToUser(participant, 'message:new', payload);
    });
    res.status(201).json({ message: payload });
  } catch (error) {
    next(error);
  }
});

module.exports = router;

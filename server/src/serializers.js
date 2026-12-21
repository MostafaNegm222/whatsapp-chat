function messageToJSON(message) {
  const sender = message.sender && message.sender.toPublicJSON
    ? message.sender.toPublicJSON()
    : { id: String(message.sender) };

  return {
    id: message._id.toString(),
    conversationId: message.conversation.toString(),
    body: message.body,
    createdAt: message.createdAt,
    sender,
  };
}

function conversationToJSON(conversation, currentUserId, lastMessage, otherParticipant) {
  return {
    id: conversation._id.toString(),
    participants: conversation.participants.map((participant) => String(participant)),
    otherParticipant: otherParticipant ? otherParticipant.toPublicJSON() : null,
    lastMessage: lastMessage ? messageToJSON(lastMessage) : null,
    lastMessageAt: conversation.lastMessageAt,
    createdAt: conversation.createdAt,
    currentUserId: currentUserId ? String(currentUserId) : null,
  };
}

module.exports = { messageToJSON, conversationToJSON };

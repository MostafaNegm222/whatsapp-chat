const mongoose = require('mongoose');

const conversationSchema = new mongoose.Schema(
  {
    participants: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
      required: true,
      validate: {
        validator: (value) => Array.isArray(value) && value.length === 2,
        message: 'A direct conversation has exactly two participants',
      },
    },
    lastMessageAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

conversationSchema.index({ participants: 1 });

conversationSchema.statics.findDirect = function findDirect(firstUserId, secondUserId) {
  return this.findOne({ participants: { $all: [firstUserId, secondUserId], $size: 2 } });
};

module.exports = mongoose.model('Conversation', conversationSchema);

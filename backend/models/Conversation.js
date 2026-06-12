const mongoose = require('mongoose');

const ConversationSchema = new mongoose.Schema({
  participants: [
    {
      type: String, // Stored as User PINs
      required: true
    }
  ],
  type: {
    type: String,
    enum: ['personal', 'group'],
    default: 'personal'
  },
  name: {
    type: String,
    trim: true,
    default: null
  },
  pin: {
    type: String,
    unique: true,
    sparse: true, // Only enforces uniqueness if key is present
    index: true
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  // E2EE: per-participant encrypted group key envelopes
  // Map keyed by participant PIN: { encryptedKey, iv, encryptorPin?, ephemeralPublicKey? }
  encryptedGroupKeys: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  }
});

// Create index to optimize finding conversations by participants
ConversationSchema.index({ participants: 1 });

const { registerSyncHooks } = require('../utils/syncExport');
registerSyncHooks(ConversationSchema, 'conversations', 'Conversation');

module.exports = mongoose.model('Conversation', ConversationSchema);

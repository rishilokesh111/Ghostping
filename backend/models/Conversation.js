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
  profilePhoto: {
    type: String, // Base64 data URL
    default: null
  },
  createdBy: {
    type: String,
    default: null
  },
  pausedBy: {
    type: [String],
    default: []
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
  },
  // Per-user custom nicknames for this connection: { [userPin]: customNickname }
  nicknames: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  // Shared relationship label and note for the connection (visible to both participants)
  relationship: {
    type: String,
    trim: true,
    default: null
  },
  relationshipNote: {
    type: String,
    trim: true,
    default: null
  },
  // Per-user relationship labels fallback: { [userPin]: "Friends" }
  relationships: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  }
});

// Create index to optimize finding conversations by participants
ConversationSchema.index({ participants: 1 });

module.exports = mongoose.model('Conversation', ConversationSchema);

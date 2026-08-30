const mongoose = require('mongoose');

const ConnectionRequestSchema = new mongoose.Schema({
  senderPin: {
    type: String,
    required: true,
    index: true
  },
  recipientPin: {
    type: String,
    required: true,
    index: true
  },
  status: {
    type: String,
    enum: ['pending', 'accepted', 'rejected'],
    default: 'pending'
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.model('ConnectionRequest', ConnectionRequestSchema);

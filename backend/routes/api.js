const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const User = require('../models/User');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const ConnectionRequest = require('../models/ConnectionRequest');
const Status = require('../models/Status');
const { decrypt, sha256 } = require('../utils/cryptoMnemonic');

/**
 * Generate a collision-resistant 8-character unique alphanumeric PIN (Format: XXXX-XXXX)
 * Excludes ambiguous numbers and letters (O, I, L, 0, 1) to prevent user entry errors.
 */
async function generateUniquePin() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let pin;
  let isUnique = false;
  let attempts = 0;
  
  while (!isUnique && attempts < 100) {
    attempts++;
    let part1 = '';
    let part2 = '';
    for (let i = 0; i < 4; i++) {
      part1 += alphabet[crypto.randomInt(alphabet.length)];
      part2 += alphabet[crypto.randomInt(alphabet.length)];
    }
    pin = `${part1}-${part2}`;
    
    // Validate uniqueness in database
    const existing = await User.findOne({ pin });
    if (!existing) {
      isUnique = true;
    }
  }

  if (!isUnique) {
    throw new Error('Failed to generate a unique PIN, pool saturated.');
  }

  return pin;
}

/**
 * @route   POST /api/users/register
 * @desc    Register a new user with only a Display Name
 * @access  Public
 */
router.post('/users/register', async (req, res) => {
  try {
    const { displayName } = req.body;

    if (!displayName || typeof displayName !== 'string' || !displayName.trim()) {
      return res.status(400).json({ error: 'Display Name is required and must be a valid string' });
    }

    const pin = await generateUniquePin();

    // 12-word recovery mnemonic list
    const words = [
      'apple', 'banana', 'cherry', 'danger', 'eagle', 'forest', 'galaxy', 'harbor', 
      'island', 'jungle', 'knight', 'lemon', 'mountain', 'nature', 'ocean', 'palace', 
      'quartz', 'river', 'shadow', 'tiger', 'umbrella', 'valley', 'winter', 'xenon', 
      'yellow', 'zebra', 'active', 'brave', 'clever', 'doctor', 'energy', 'future'
    ];
    let mnemonicWords = [];
    for (let i = 0; i < 12; i++) {
      mnemonicWords.push(words[crypto.randomInt(words.length)]);
    }
    const recoveryMnemonic = mnemonicWords.join(' ');
    
    const newUser = new User({
      displayName: displayName.trim(),
      pin,
      recoveryMnemonic
    });

    await newUser.save();

    res.status(201).json({
      message: 'User registered successfully',
      user: {
        displayName: newUser.displayName,
        pin: newUser.pin,
        isPrivate: newUser.isPrivate,
        profilePhoto: newUser.profilePhoto,
        recoveryMnemonic: decrypt(newUser.recoveryMnemonic)
      }
    });
  } catch (error) {
    console.error('Registration Error:', error);
    res.status(500).json({ error: 'Server error during registration process' });
  }
});

/**
 * @route   POST /api/users/login-pin
 * @desc    Log in directly using a User PIN
 * @access  Public
 */
router.post('/users/login-pin', async (req, res) => {
  try {
    const { pin } = req.body;
    if (!pin || typeof pin !== 'string' || !pin.trim()) {
      return res.status(400).json({ error: 'PIN is required' });
    }
    const cleanPin = pin.trim().toUpperCase();
    const user = await User.findOne({ pin: cleanPin });
    if (!user) {
      return res.status(404).json({ error: 'No user found with this PIN.' });
    }
    res.json({
      message: 'Login successful',
      user: {
        displayName: user.displayName,
        pin: user.pin,
        isPrivate: user.isPrivate,
        profilePhoto: user.profilePhoto,
        recoveryMnemonic: user.recoveryMnemonic ? decrypt(user.recoveryMnemonic) : null
      }
    });
  } catch (error) {
    console.error('PIN Login Error:', error);
    res.status(500).json({ error: 'Server error during PIN login' });
  }
});

/**
 * @route   POST /api/users/connect
 * @desc    Authorize connection between User A and User B using B's PIN
 * @access  Public
 */
router.post('/users/connect', async (req, res) => {
  try {
    const { senderPin, recipientPin } = req.body;

    if (!senderPin || !recipientPin) {
      return res.status(400).json({ error: 'Both sender and recipient PINs are required' });
    }

    if (senderPin === recipientPin) {
      return res.status(400).json({ error: 'You cannot connect with your own PIN' });
    }

    // Verify recipient exists
    const recipient = await User.findOne({ pin: recipientPin });
    if (!recipient) {
      return res.status(404).json({ error: 'Recipient PIN not found' });
    }

    // Verify sender exists
    const sender = await User.findOne({ pin: senderPin });
    if (!sender) {
      return res.status(404).json({ error: 'Sender PIN not found' });
    }

    // Check if conversation already exists (order-independent search)
    let conversation = await Conversation.findOne({
      participants: { $all: [senderPin, recipientPin] },
      type: 'personal'
    });

    // If conversation already exists, return it
    if (conversation) {
      return res.status(200).json({
        message: 'Connected successfully',
        status: 'active',
        conversationId: conversation._id,
        recipient: {
          displayName: recipient.displayName,
          pin: recipient.pin,
          profilePhoto: recipient.profilePhoto
        }
      });
    }

    // If recipient is private, create a connection request
    if (recipient.isPrivate) {
      // Check if a request already exists
      let request = await ConnectionRequest.findOne({ senderPin, recipientPin, status: 'pending' });
      if (!request) {
        request = new ConnectionRequest({ senderPin, recipientPin });
        await request.save();
      }

      // Notify recipient
      const io = req.app.get('socketio');
      if (io) {
        io.to(recipientPin).emit('connection_request_received', {
          _id: request._id,
          sender: { displayName: sender.displayName, pin: sender.pin, profilePhoto: sender.profilePhoto },
          createdAt: request.createdAt
        });
      }

      return res.status(200).json({
        message: 'Connection request sent',
        status: 'pending',
        recipient: {
          displayName: recipient.displayName,
          pin: recipient.pin
        }
      });
    }

    // If recipient is public, create conversation instantly
    conversation = new Conversation({
      participants: [senderPin, recipientPin]
    });
    await conversation.save();

    const io = req.app.get('socketio');
    if (io) {
      // Notify the recipient in real-time that a connection is established
      io.to(recipientPin).emit('new_connection', {
        conversationId: conversation._id,
        recipient: {
          displayName: sender.displayName,
          pin: sender.pin
        }
      });
    }

    res.status(200).json({
      message: 'Connected successfully',
      status: 'active',
      conversationId: conversation._id,
      recipient: {
        displayName: recipient.displayName,
        pin: recipient.pin,
        profilePhoto: recipient.profilePhoto
      }
    });
  } catch (error) {
    console.error('Connection Error:', error);
    res.status(500).json({ error: 'Server error establishing chat connection' });
  }
});

/**
 * @route   PUT /api/users/:pin/privacy
 * @desc    Toggle Private Account ON/OFF
 * @access  Public
 */
router.put('/users/:pin/privacy', async (req, res) => {
  try {
    const { isPrivate } = req.body;
    const user = await User.findOneAndUpdate(
      { pin: req.params.pin },
      { isPrivate },
      { new: true }
    );
    if (!user) return res.status(404).json({ error: 'User not found' });
    
    res.status(200).json({ message: 'Privacy setting updated', isPrivate: user.isPrivate });
  } catch (error) {
    console.error('Privacy Toggle Error:', error);
    res.status(500).json({ error: 'Server error updating privacy setting' });
  }
});

/**
 * @route   GET /api/users/:pin/connection-requests
 * @desc    Get all pending incoming connection requests for a user
 * @access  Public
 */
router.get('/users/:pin/connection-requests', async (req, res) => {
  try {
    const requests = await ConnectionRequest.find({ recipientPin: req.params.pin, status: 'pending' }).sort({ createdAt: -1 });
    
    // Populate sender details
    const populated = await Promise.all(requests.map(async (req) => {
      const sender = await User.findOne({ pin: req.senderPin }, 'displayName pin profilePhoto');
      return {
        _id: req._id,
        sender: sender ? { displayName: sender.displayName, pin: sender.pin, profilePhoto: sender.profilePhoto } : { displayName: 'Unknown', pin: req.senderPin },
        createdAt: req.createdAt
      };
    }));

    res.status(200).json(populated);
  } catch (error) {
    console.error('Fetch Requests Error:', error);
    res.status(500).json({ error: 'Server error fetching connection requests' });
  }
});

/**
 * @route   POST /api/users/connection-requests/:id/respond
 * @desc    Accept or Reject a connection request
 * @access  Public
 */
router.post('/users/connection-requests/:id/respond', async (req, res) => {
  try {
    const { action } = req.body; // 'accept' or 'reject'
    const request = await ConnectionRequest.findById(req.params.id);
    if (!request) return res.status(404).json({ error: 'Request not found' });
    if (request.status !== 'pending') return res.status(400).json({ error: 'Request already processed' });

    request.status = action === 'accept' ? 'accepted' : 'rejected';
    await request.save();

    if (action === 'accept') {
      // Check if conversation already exists just in case
      let conversation = await Conversation.findOne({
        participants: { $all: [request.senderPin, request.recipientPin] },
        type: 'personal'
      });

      if (!conversation) {
        conversation = new Conversation({
          participants: [request.senderPin, request.recipientPin]
        });
        await conversation.save();
      }

      // Notify both parties
      const io = req.app.get('socketio');
      if (io) {
        const sender = await User.findOne({ pin: request.senderPin });
        const recipient = await User.findOne({ pin: request.recipientPin });
        
        io.to(request.recipientPin).emit('new_connection', {
          conversationId: conversation._id,
          recipient: sender ? { displayName: sender.displayName, pin: sender.pin, profilePhoto: sender.profilePhoto } : null
        });
        
        io.to(request.senderPin).emit('new_connection', {
          conversationId: conversation._id,
          recipient: recipient ? { displayName: recipient.displayName, pin: recipient.pin, profilePhoto: recipient.profilePhoto } : null
        });
      }
      
      return res.status(200).json({ message: 'Request accepted', conversationId: conversation._id });
    } else {
      // Notify sender that the request was rejected
      const io = req.app.get('socketio');
      if (io) {
        const recipient = await User.findOne({ pin: request.recipientPin });
        io.to(request.senderPin).emit('connection_request_rejected', {
          recipientPin: request.recipientPin,
          recipientName: recipient ? recipient.displayName : request.recipientPin
        });
      }
      return res.status(200).json({ message: 'Request rejected' });
    }
  } catch (error) {
    console.error('Respond Request Error:', error);
    res.status(500).json({ error: 'Server error responding to request' });
  }
});

/**
 * @route   GET /api/users/:pin/connection-requests/rejected
 * @desc    Get all rejected connection requests sent by the user
 * @access  Public
 */
router.get('/users/:pin/connection-requests/rejected', async (req, res) => {
  try {
    const requests = await ConnectionRequest.find({ senderPin: req.params.pin, status: 'rejected' }).sort({ createdAt: -1 });
    
    // Populate recipient details
    const populated = await Promise.all(requests.map(async (r) => {
      const recipient = await User.findOne({ pin: r.recipientPin }, 'displayName pin profilePhoto');
      return {
        _id: r._id,
        recipient: recipient ? { displayName: recipient.displayName, pin: r.recipientPin, profilePhoto: recipient.profilePhoto } : { displayName: 'Unknown', pin: r.recipientPin },
        createdAt: r.createdAt
      };
    }));

    res.status(200).json(populated);
  } catch (error) {
    console.error('Fetch Rejected Requests Error:', error);
    res.status(500).json({ error: 'Server error fetching rejected requests' });
  }
});

/**
 * @route   DELETE /api/users/connection-requests/:id
 * @desc    Dismiss/delete a connection request
 * @access  Public
 */
router.delete('/users/connection-requests/:id', async (req, res) => {
  try {
    await ConnectionRequest.findByIdAndDelete(req.params.id);
    res.status(200).json({ message: 'Request deleted successfully' });
  } catch (error) {
    console.error('Delete Request Error:', error);
    res.status(500).json({ error: 'Server error deleting connection request' });
  }
});

/**
 * Generate a unique 4-character Group PIN (GRUP-XXXX)
 */
async function generateUniqueGroupPin() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let pin;
  let isUnique = false;
  
  while (!isUnique) {
    let token = '';
    for (let i = 0; i < 4; i++) {
      token += alphabet[crypto.randomInt(alphabet.length)];
    }
    pin = `GRUP-${token}`;
    const existing = await Conversation.findOne({ pin });
    if (!existing) isUnique = true;
  }
  return pin;
}

/**
 * @route   POST /api/groups/create
 * @desc    Create a new group conversation and generate a Group PIN
 * @access  Public
 */
router.post('/groups/create', async (req, res) => {
  try {
    const { groupName, creatorPin } = req.body;

    if (!groupName || !creatorPin) {
      return res.status(400).json({ error: 'Group Name and Creator PIN are required' });
    }

    const groupPin = await generateUniqueGroupPin();

    const newGroup = new Conversation({
      participants: [creatorPin],
      type: 'group',
      name: groupName.trim(),
      pin: groupPin,
      createdBy: creatorPin
    });

    await newGroup.save();

    const creatorUser = await User.findOne({ pin: creatorPin });
    const creatorName = creatorUser ? creatorUser.displayName : creatorPin;

    res.status(201).json({
      message: 'Group created successfully',
      conversationId: newGroup._id,
      participants: newGroup.participants,
      recipient: {
        displayName: newGroup.name,
        pin: newGroup.pin,
        profilePhoto: newGroup.profilePhoto || null,
        members: [creatorName]
      }
    });
  } catch (error) {
    console.error('Group Creation Error:', error);
    res.status(500).json({ error: 'Server error creating group chat' });
  }
});

/**
 * @route   POST /api/groups/join
 * @desc    Join an existing group conversation using the Group PIN
 * @access  Public
 */
router.post('/groups/join', async (req, res) => {
  try {
    const { groupPin, userPin } = req.body;

    if (!groupPin || !userPin) {
      return res.status(400).json({ error: 'Group PIN and User PIN are required' });
    }

    const formattedPin = groupPin.trim().toUpperCase();

    // Find the group chat
    const group = await Conversation.findOne({ pin: formattedPin, type: 'group' });
    if (!group) {
      return res.status(404).json({ error: 'Group PIN not found' });
    }

    // Add user to participants if not already added
    if (!group.participants.includes(userPin)) {
      group.participants.push(userPin);
      await group.save();

      // Trigger socket notification to existing group members
      const io = req.app.get('socketio');
      if (io) {
        const user = await User.findOne({ pin: userPin });
        const name = user ? user.displayName : userPin;
        io.to(group._id.toString()).emit('receive_message', {
          _id: 'sys-' + Date.now(),
          conversationId: group._id,
          senderPin: 'system',
          text: `📢 ${name} has joined the group.`,
          timestamp: new Date()
        });
      }
    }

    const groupMembers = await User.find({ pin: { $in: group.participants } });
    const memberNames = group.participants.map(pPin => {
      const u = groupMembers.find(m => m.pin === pPin);
      return u ? u.displayName : pPin;
    });

    res.status(200).json({
      message: 'Joined group successfully',
      conversationId: group._id,
      participants: group.participants,
      recipient: {
        displayName: group.name,
        pin: group.pin,
        profilePhoto: group.profilePhoto || null,
        members: memberNames
      }
    });
  } catch (error) {
    console.error('Group Join Error:', error);
    res.status(500).json({ error: 'Server error joining group chat' });
  }
});

/**
 * @route   GET /api/users/:pin/conversations
 * @desc    Retrieve all conversations involving the user's PIN (Direct & Groups)
 * @access  Public
 */
router.get('/users/:pin/conversations', async (req, res) => {
  try {
    const { pin } = req.params;
    if (!pin) {
      return res.status(400).json({ error: 'PIN is required' });
    }

    // Find all conversations where this user is a participant
    const conversations = await Conversation.find({
      participants: pin
    });

    const result = [];
    for (const conn of conversations) {
      // Find the last message in this conversation
      const lastMessage = await Message.findOne({ conversationId: conn._id })
        .sort({ timestamp: -1 });

      const lastMsgData = lastMessage ? {
        text: lastMessage.text,
        timestamp: lastMessage.timestamp,
        senderPin: lastMessage.senderPin,
        iv: lastMessage.iv || null,
        encrypted: lastMessage.encrypted || false,
        status: lastMessage.status || 'sent'
      } : null;

      if (conn.type === 'group') {
        const groupMembers = await User.find({ pin: { $in: conn.participants } });
        const memberNames = conn.participants.map(pPin => {
          const u = groupMembers.find(m => m.pin === pPin);
          return u ? u.displayName : pPin;
        });

        result.push({
          conversationId: conn._id,
          type: 'group',
          participants: conn.participants,
          recipient: {
            displayName: conn.name,
            pin: conn.pin,
            profilePhoto: conn.profilePhoto || null,
            members: memberNames
          },
          pausedBy: conn.pausedBy || [],
          lastMessage: lastMsgData
        });
      } else {
        const partnerPin = conn.participants.find(p => p !== pin);
        const partner = await User.findOne({ pin: partnerPin });
        if (partner) {
          const nicknames = conn.nicknames || {};
          const relationships = conn.relationships || {};
          // Shared relationship (supports new shared field or legacy per-user relationship)
          const sharedRel = conn.relationship || relationships[pin] || relationships[partnerPin] || (Object.values(relationships)[0] || null);
          const sharedNote = conn.relationshipNote || null;

          result.push({
            conversationId: conn._id,
            type: 'personal',
            recipient: {
              displayName: partner.displayName,
              pin: partner.pin,
              profilePhoto: partner.profilePhoto
            },
            nickname: nicknames[pin] || null,
            relationship: sharedRel,
            relationshipNote: sharedNote,
            pausedBy: conn.pausedBy || [],
            lastMessage: lastMsgData
          });
        }
      }
    }

    res.status(200).json(result);
  } catch (error) {
    console.error('Fetch Conversations Error:', error);
    res.status(500).json({ error: 'Server error loading conversations' });
  }
});

/**
 * @route   PUT /api/conversations/:id/contact-info
 * @desc    Save nickname (private) and relationship + note (shared for both participants)
 * @body    { pin: string, nickname?: string|null, relationship?: string|null, relationshipNote?: string|null }
 * @access  Public
 */
router.put('/conversations/:id/contact-info', async (req, res) => {
  try {
    const { id } = req.params;
    const { pin, nickname, relationship, relationshipNote } = req.body;

    if (!pin) return res.status(400).json({ error: 'PIN is required' });

    const conversation = await Conversation.findById(id);
    if (!conversation) return res.status(404).json({ error: 'Conversation not found' });
    if (!conversation.participants.includes(pin)) {
      return res.status(403).json({ error: 'Not authorized' });
    }

    // Update nickname (private per-user)
    if (nickname !== undefined) {
      const trimmed = nickname && nickname.trim() ? nickname.trim() : null;
      const nicknames = conversation.nicknames ? { ...conversation.nicknames } : {};
      if (trimmed) { nicknames[pin] = trimmed; } else { delete nicknames[pin]; }
      conversation.nicknames = nicknames;
      conversation.markModified('nicknames');
    }

    // Update relationship (shared across both participants)
    if (relationship !== undefined) {
      const trimmedRel = relationship && relationship.trim() ? relationship.trim() : null;
      conversation.relationship = trimmedRel;
      const relationships = conversation.relationships ? { ...conversation.relationships } : {};
      (conversation.participants || []).forEach(p => {
        if (trimmedRel) relationships[p] = trimmedRel;
        else delete relationships[p];
      });
      conversation.relationships = relationships;
      conversation.markModified('relationship');
      conversation.markModified('relationships');
    }

    // Update relationship note (shared across both participants)
    if (relationshipNote !== undefined) {
      const trimmedNote = relationshipNote && relationshipNote.trim() ? relationshipNote.trim() : null;
      conversation.relationshipNote = trimmedNote;
      conversation.markModified('relationshipNote');
    }

    await conversation.save();

    const savedNickname = (conversation.nicknames || {})[pin] || null;
    const savedRelationship = conversation.relationship || null;
    const savedRelationshipNote = conversation.relationshipNote || null;

    // Broadcast real-time update to both conversation participants
    const io = req.app.get('socketio');
    if (io) {
      (conversation.participants || []).forEach(p => {
        io.to(p).emit('contact_info_updated', {
          conversationId: id,
          relationship: savedRelationship,
          relationshipNote: savedRelationshipNote,
          updatedBy: pin
        });
      });
      io.to(id).emit('contact_info_updated', {
        conversationId: id,
        relationship: savedRelationship,
        relationshipNote: savedRelationshipNote,
        updatedBy: pin
      });
    }

    res.status(200).json({
      message: 'Contact info updated',
      nickname: savedNickname,
      relationship: savedRelationship,
      relationshipNote: savedRelationshipNote
    });
  } catch (error) {
    console.error('Contact Info Update Error:', error);
    res.status(500).json({ error: 'Server error updating contact info' });
  }
});

// Keep old nickname endpoint for backwards compat
router.put('/conversations/:id/nickname', async (req, res) => {
  req.body.relationship = undefined;
  return res.redirect(307, `/api/conversations/${req.params.id}/contact-info`);
});

/**
 * @route   DELETE /api/users/:pin/conversations/:id
 * @desc    Disconnect from a conversation (delete 1-on-1, leave group)
 * @access  Public
 */
router.delete('/users/:pin/conversations/:id', async (req, res) => {
  try {
    const { pin, id } = req.params;
    
    const conversation = await Conversation.findById(id);
    if (!conversation) {
      return res.status(404).json({ error: 'Conversation not found' });
    }
    
    // Ensure the user is a participant
    if (!conversation.participants.includes(pin)) {
      return res.status(403).json({ error: 'Not authorized to disconnect from this conversation' });
    }
    
    if (conversation.type === 'personal') {
      // 1-on-1: Delete the conversation and all messages entirely
      await Message.deleteMany({ conversationId: id });
      await Conversation.findByIdAndDelete(id);
      
      // Notify the other user
      const partnerPin = conversation.participants.find(p => p !== pin);
      const io = req.app.get('socketio');
      if (io && partnerPin) {
        io.to(partnerPin).emit('connection_removed', { conversationId: id });
      }
      
      return res.status(200).json({ message: 'Disconnected successfully' });
    } else {
      // Group: Remove user from participants
      conversation.participants = conversation.participants.filter(p => p !== pin);
      
      // If no participants left, delete the group entirely
      if (conversation.participants.length === 0) {
        await Message.deleteMany({ conversationId: id });
        await Conversation.findByIdAndDelete(id);
      } else {
        await conversation.save();
        
        // Notify remaining members
        const io = req.app.get('socketio');
        if (io) {
          const user = await User.findOne({ pin });
          const name = user ? user.displayName : pin;
          io.to(id).emit('receive_message', {
            _id: 'sys-' + Date.now(),
            conversationId: id,
            senderPin: 'system',
            text: `📢 ${name} has left the group.`,
            timestamp: new Date()
          });
        }
      }
      
      return res.status(200).json({ message: 'Left group successfully' });
    }
  } catch (error) {
    console.error('Disconnect Error:', error);
    res.status(500).json({ error: 'Server error disconnecting' });
  }
});

/**
 * @route   GET /api/messages/:conversationId
 * @desc    Fetch message history for a conversation
 * @access  Public
 */
router.get('/messages/:conversationId', async (req, res) => {
  try {
    const { conversationId } = req.params;
    const { pin } = req.query;

    if (!conversationId) {
      return res.status(400).json({ error: 'Conversation ID is required' });
    }

    const query = { conversationId };
    if (pin) {
      query.deletedForUsers = { $ne: pin };
      
      // Mark messages as read when opening conversation
      await Message.updateMany(
        { conversationId, senderPin: { $ne: pin }, status: { $ne: 'read' } },
        { $set: { status: 'read' } }
      );
      
      // Notify other participant via socket
      const io = req.app.get('socketio');
      if (io) {
        io.to(conversationId).emit('messages_read', { conversationId, readerPin: pin });
      }
    }

    const messages = await Message.find(query)
      .sort({ timestamp: 1 }) // Chronological order
      .limit(100); // Prevent buffer overflow, paginatable in prod

    // Fetch display names for all distinct senders (excluding system)
    const senderPins = [...new Set(messages.map(m => m.senderPin).filter(p => p !== 'system'))];
    const users = await User.find({ pin: { $in: senderPins } });
    const userMap = {};
    users.forEach(u => {
      userMap[u.pin] = u.displayName;
    });

    const result = messages.map(msg => {
      const msgObj = msg.toObject();
      msgObj.senderName = msg.senderPin === 'system' ? 'System' : (userMap[msg.senderPin] || msg.senderPin);
      return msgObj;
    });

    res.status(200).json(result);
  } catch (error) {
    console.error('Fetch Messages Error:', error);
    res.status(500).json({ error: 'Server error loading messages' });
  }
});

/**
 * @route   PUT /api/messages/:messageId/delete-for-me
 * @desc    Mark a message as deleted for a specific user (delete for me)
 * @access  Public
 */
router.put('/messages/:messageId/delete-for-me', async (req, res) => {
  try {
    const { messageId } = req.params;
    const { pin } = req.body;

    if (!messageId || !pin) {
      return res.status(400).json({ error: 'Message ID and user PIN are required' });
    }

    const msg = await Message.findById(messageId);
    if (!msg) {
      return res.status(404).json({ error: 'Message not found' });
    }

    if (!msg.deletedForUsers.includes(pin)) {
      msg.deletedForUsers.push(pin);
      await msg.save();
    }

    res.status(200).json({ success: true, messageId });
  } catch (error) {
    console.error('Delete Message For Me Error:', error);
    res.status(500).json({ error: 'Server error marking message as deleted' });
  }
});

/**
 * @route   PUT /api/messages/:messageId/star
 * @desc    Toggle star/unstar a message for a specific user
 * @access  Public
 */
router.put('/messages/:messageId/star', async (req, res) => {
  try {
    const { messageId } = req.params;
    const { pin } = req.body;

    if (!messageId || !pin) {
      return res.status(400).json({ error: 'Message ID and user PIN are required' });
    }

    const msg = await Message.findById(messageId);
    if (!msg) {
      return res.status(404).json({ error: 'Message not found' });
    }

    if (!msg.starredBy) msg.starredBy = [];
    const isStarred = msg.starredBy.includes(pin);
    if (isStarred) {
      msg.starredBy = msg.starredBy.filter(p => p !== pin);
    } else {
      msg.starredBy.push(pin);
    }
    await msg.save();

    res.status(200).json({ success: true, messageId, isStarred: !isStarred, starredBy: msg.starredBy });
  } catch (error) {
    console.error('Star Message Error:', error);
    res.status(500).json({ error: 'Server error toggling star on message' });
  }
});

/**
 * @route   PUT /api/messages/bulk-star
 * @desc    Star multiple messages for a specific user
 * @access  Public
 */
router.put('/messages/bulk-star', async (req, res) => {
  try {
    const { messageIds, pin } = req.body;
    if (!pin || !Array.isArray(messageIds) || messageIds.length === 0) {
      return res.status(400).json({ error: 'Message IDs and user PIN are required' });
    }

    await Message.updateMany(
      { _id: { $in: messageIds } },
      { $addToSet: { starredBy: pin } }
    );

    res.status(200).json({ success: true, messageIds });
  } catch (error) {
    console.error('Bulk Star Messages Error:', error);
    res.status(500).json({ error: 'Server error starring messages' });
  }
});

/**
 * @route   PUT /api/users/:pin
 * @desc    Update user display name
 * @access  Public
 */
router.put('/users/:pin', async (req, res) => {
  try {
    const { pin } = req.params;
    const { displayName, profilePhoto } = req.body;
    if (!displayName || typeof displayName !== 'string' || !displayName.trim()) {
      return res.status(400).json({ error: 'Display Name is required' });
    }
    const updateData = { displayName: displayName.trim() };
    if (profilePhoto !== undefined) {
      updateData.profilePhoto = profilePhoto;
    }
    const user = await User.findOneAndUpdate(
      { pin },
      updateData,
      { new: true }
    );
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    res.status(200).json({
      message: 'Profile updated successfully',
      user: {
        displayName: user.displayName,
        pin: user.pin,
        profilePhoto: user.profilePhoto,
        recoveryMnemonic: decrypt(user.recoveryMnemonic)
      }
    });
  } catch (error) {
    console.error('Update Profile Error:', error);
    res.status(500).json({ error: 'Server error updating profile' });
  }
});

/**
 * @route   POST /api/users/recover
 * @desc    Recover user account using 12-word mnemonic
 * @access  Public
 */
router.post('/users/recover', async (req, res) => {
  try {
    const { mnemonic } = req.body;
    if (!mnemonic || typeof mnemonic !== 'string' || !mnemonic.trim()) {
      return res.status(400).json({ error: 'Recovery phrase is required' });
    }

    // Clean mnemonic
    const cleanMnemonic = mnemonic.trim().toLowerCase().replace(/\s+/g, ' ');
    const hashedMnemonic = sha256(cleanMnemonic);

    let user = await User.findOne({ recoveryMnemonicHash: hashedMnemonic });
    if (!user) {
      // Legacy fallback
      user = await User.findOne({ recoveryMnemonic: cleanMnemonic });
      if (user) {
        // Migrate to encrypted/hashed format on recovery
        user.recoveryMnemonic = cleanMnemonic;
        await user.save();
        console.log(`[Legacy Migration] Migrated plain-text recovery mnemonic for PIN ${user.pin}`);
      }
    }

    if (!user) {
      return res.status(404).json({ error: 'Invalid recovery phrase. User not found.' });
    }

    res.status(200).json({
      message: 'Account recovered successfully',
      user: {
        displayName: user.displayName,
        pin: user.pin,
        isPrivate: user.isPrivate,
        profilePhoto: user.profilePhoto,
        recoveryMnemonic: decrypt(user.recoveryMnemonic)
      }
    });
  } catch (error) {
    console.error('Account Recovery Error:', error);
    res.status(500).json({ error: 'Server error recovering account' });
  }
});

/**
 * @route   DELETE /api/users/:pin/delete-account
 * @desc    Permanently delete user account and all associated data from the database.
 *          This performs a cascading purge:
 *            1. Deletes all messages sent by this user across all conversations
 *            2. Removes the user from all group conversations (participants array)
 *            3. Deletes all personal 1-on-1 conversations where this user was a participant
 *            4. Deletes the user document itself
 * @access  Public
 */
router.delete('/users/:pin/delete-account', async (req, res) => {
  try {
    const { pin } = req.params;

    if (!pin) {
      return res.status(400).json({ error: 'PIN is required' });
    }

    // Step 1: Verify the user exists
    const user = await User.findOne({ pin });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Step 2: Find all conversations this user is part of (one query)
    const conversations = await Conversation.find({ participants: pin }, '_id type participants');

    const personalConvIds = conversations
      .filter(c => c.type !== 'group')
      .map(c => c._id);

    const groupConvs = conversations.filter(c => c.type === 'group');
    const emptyGroupIds = groupConvs
      .filter(c => c.participants.filter(p => p !== pin).length === 0)
      .map(c => c._id);
    const nonEmptyGroupIds = groupConvs
      .filter(c => c.participants.filter(p => p !== pin).length > 0)
      .map(c => c._id);

    // Step 3: Run ALL deletions in parallel — much faster than sequential
    const [msgDeleteResult] = await Promise.all([
      // Delete all messages sent by this user across all conversations
      Message.deleteMany({ senderPin: pin }),

      // Delete all messages inside personal 1-on-1 conversations
      personalConvIds.length > 0
        ? Message.deleteMany({ conversationId: { $in: personalConvIds } })
        : Promise.resolve(),

      // Delete all personal conversations entirely
      personalConvIds.length > 0
        ? Conversation.deleteMany({ _id: { $in: personalConvIds } })
        : Promise.resolve(),

      // Delete empty groups (user was the only member)
      emptyGroupIds.length > 0
        ? Message.deleteMany({ conversationId: { $in: emptyGroupIds } })
        : Promise.resolve(),

      emptyGroupIds.length > 0
        ? Conversation.deleteMany({ _id: { $in: emptyGroupIds } })
        : Promise.resolve(),

      // Pull user from non-empty groups in a single bulk write
      nonEmptyGroupIds.length > 0
        ? Conversation.updateMany(
            { _id: { $in: nonEmptyGroupIds } },
            { $pull: { participants: pin } }
          )
        : Promise.resolve(),

      // Delete the user document
      User.deleteOne({ pin })
    ]);

    console.log(`[Account Deletion] PIN ${pin} purged. Messages: ${msgDeleteResult.deletedCount}, Personal chats: ${personalConvIds.length}`);

    res.status(200).json({
      message: 'Account and all associated data permanently deleted.',
      deletedMessages: msgDeleteResult.deletedCount,
      deletedConversations: personalConvIds.length
    });

  } catch (error) {
    console.error('Account Deletion Error:', error);
    res.status(500).json({ error: 'Server error during account deletion' });
  }
});


/**
 * @route   GET /api/users/:pin/status
 * @desc    Fetch online status and lastSeen timestamp for a user
 *          isOnline = true if socketId is set (null lastSeen)
 * @access  Public
 */
router.get('/users/:pin/status', async (req, res) => {
  try {
    const user = await User.findOne({ pin: req.params.pin }, 'socketId lastSeen');
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json({
      isOnline: !!user.socketId,
      lastSeen: user.lastSeen ? user.lastSeen.toISOString() : null
    });
  } catch (error) {
    console.error('Fetch User Status Error:', error);
    res.status(500).json({ error: 'Server error fetching user status' });
  }
});

/**
 * @route   GET /api/users/:pin/public-key
 * @desc    Fetch the ECDH public key for a user (used by sender to encrypt messages)
 * @access  Public
 */
router.get('/users/:pin/public-key', async (req, res) => {
  try {
    const rawPin = req.params.pin;
    if (!rawPin) return res.status(400).json({ error: 'PIN is required' });
    const cleanPin = rawPin.trim().toUpperCase();

    const user = await User.findOne({ pin: cleanPin }, 'publicKey encryptedPrivateKey');
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json({
      publicKey: user.publicKey || null,
      encryptedPrivateKey: user.encryptedPrivateKey || null
    });
  } catch (error) {
    console.error('Fetch Public Key Error:', error);
    res.status(500).json({ error: 'Server error fetching public key' });
  }
});

/**
 * @route   PUT /api/users/:pin/public-key
 * @desc    Upload or rotate the ECDH public key and encrypted private key backup for a user.
 *          Called on registration or when logging in on a new device.
 * @access  Public
 */
router.put('/users/:pin/public-key', async (req, res) => {
  try {
    const rawPin = req.params.pin;
    if (!rawPin) return res.status(400).json({ error: 'PIN is required' });
    const cleanPin = rawPin.trim().toUpperCase();
    const { publicKey, encryptedPrivateKey } = req.body;
    if (!publicKey) return res.status(400).json({ error: 'publicKey is required' });

    const updateFields = { publicKey };
    if (encryptedPrivateKey) {
      updateFields.encryptedPrivateKey = encryptedPrivateKey;
    }

    const user = await User.findOneAndUpdate(
      { pin: cleanPin },
      { $set: updateFields },
      { new: true }
    );
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json({ message: 'Public key and backup registered successfully' });
  } catch (error) {
    console.error('Store Public Key Error:', error);
    res.status(500).json({ error: 'Server error storing public key' });
  }
});

/**
 * @route   GET /api/groups/:conversationId/my-key/:pin
 * @desc    Return the encrypted group key envelope for a specific member.
 *          The envelope is ECDH-encrypted ciphertext — server cannot read the group key.
 * @access  Public
 */
router.get('/groups/:conversationId/my-key/:pin', async (req, res) => {
  try {
    const cleanPin = req.params.pin ? req.params.pin.trim().toUpperCase() : '';
    const conv = await Conversation.findById(req.params.conversationId, 'encryptedGroupKeys');
    if (!conv) return res.status(404).json({ error: 'Group not found' });
    const envelope = (conv.encryptedGroupKeys || {})[cleanPin] || null;
    res.json({ keyEnvelope: envelope });
  } catch (error) {
    console.error('Fetch Group Key Error:', error);
    res.status(500).json({ error: 'Server error fetching group key' });
  }
});

/**
 * @route   PUT /api/groups/:conversationId/set-member-key
 * @desc    Store an encrypted group key envelope for a member.
 *          Called by existing members when a new participant joins and needs the group key.
 * @body    { memberPin: string, keyEnvelope: { encryptedKey, iv, encryptorPin?, ephemeralPublicKey? } }
 * @access  Public
 */
router.put('/groups/:conversationId/set-member-key', async (req, res) => {
  try {
    const { memberPin, keyEnvelope } = req.body;
    if (!memberPin || !keyEnvelope) {
      return res.status(400).json({ error: 'memberPin and keyEnvelope are required' });
    }
    const cleanMemberPin = memberPin.trim().toUpperCase();

    // Use $set with dot notation to update just this member's key slot
    await Conversation.findByIdAndUpdate(
      req.params.conversationId,
      { $set: { [`encryptedGroupKeys.${cleanMemberPin}`]: keyEnvelope } }
    );
    res.json({ message: 'Group key stored for member ' + cleanMemberPin });
  } catch (error) {
    console.error('Store Group Key Error:', error);
    res.status(500).json({ error: 'Server error storing group key' });
  }
});

/**
 * @route   GET /api/groups/:conversationId/info
 * @desc    Fetch group info, creator/admin details, and members list
 * @access  Public
 */
router.get('/groups/:conversationId/info', async (req, res) => {
  try {
    const { conversationId } = req.params;
    const group = await Conversation.findById(conversationId);
    if (!group || group.type !== 'group') {
      return res.status(404).json({ error: 'Group conversation not found' });
    }

    const creatorPin = group.createdBy || group.participants[0] || null;
    const creatorUser = creatorPin ? await User.findOne({ pin: creatorPin }, 'displayName pin profilePhoto') : null;

    const members = await User.find({ pin: { $in: group.participants } }, 'pin displayName profilePhoto isOnline lastSeen');
    
    const memberList = group.participants.map(pPin => {
      const u = members.find(m => m.pin === pPin);
      return {
        pin: pPin,
        displayName: u ? u.displayName : pPin,
        profilePhoto: u ? u.profilePhoto : null,
        isOnline: u ? u.isOnline : false,
        lastSeen: u ? u.lastSeen : null,
        role: pPin === creatorPin ? 'admin' : 'member'
      };
    });

    res.status(200).json({
      group: {
        _id: group._id,
        name: group.name,
        pin: group.pin,
        createdBy: creatorPin,
        creatorName: creatorUser ? creatorUser.displayName : creatorPin,
        createdAt: group.createdAt,
        memberCount: group.participants.length,
        profilePhoto: group.profilePhoto || null
      },
      members: memberList
    });
  } catch (error) {
    console.error('Fetch Group Info Error:', error);
    res.status(500).json({ error: 'Server error fetching group details' });
  }
});

/**
 * @route   PUT /api/groups/:conversationId/rename
 * @desc    Rename group chat
 * @access  Public
 */
router.put('/groups/:conversationId/rename', async (req, res) => {
  try {
    const { conversationId } = req.params;
    const { groupName, pin } = req.body;
    if (!groupName || !groupName.trim()) {
      return res.status(400).json({ error: 'New group name is required' });
    }

    const group = await Conversation.findById(conversationId);
    if (!group || group.type !== 'group') {
      return res.status(404).json({ error: 'Group conversation not found' });
    }

    if (!group.participants.includes(pin)) {
      return res.status(403).json({ error: 'Not authorized to modify this group' });
    }

    const oldName = group.name;
    group.name = groupName.trim();
    await group.save();

    const user = await User.findOne({ pin });
    const editorName = user ? user.displayName : pin;

    const io = req.app.get('socketio');
    if (io) {
      io.to(conversationId).emit('group_renamed', {
        conversationId,
        newName: group.name
      });
      io.to(conversationId).emit('receive_message', {
        _id: 'sys-' + Date.now(),
        conversationId: group._id,
        senderPin: 'system',
        text: `📢 ${editorName} renamed the group to "${group.name}".`,
        timestamp: new Date()
      });
    }

    res.status(200).json({ message: 'Group renamed successfully', name: group.name });
  } catch (error) {
    console.error('Rename Group Error:', error);
    res.status(500).json({ error: 'Server error renaming group' });
  }
});

/**
 * @route   PUT /api/groups/:conversationId/photo
 * @desc    Upload or update group profile photo
 * @access  Public
 */
router.put('/groups/:conversationId/photo', async (req, res) => {
  try {
    const { conversationId } = req.params;
    const { profilePhoto, pin } = req.body;

    const group = await Conversation.findById(conversationId);
    if (!group || group.type !== 'group') {
      return res.status(404).json({ error: 'Group conversation not found' });
    }

    if (!group.participants.includes(pin)) {
      return res.status(403).json({ error: 'Only group members can update group photo' });
    }

    group.profilePhoto = profilePhoto || null;
    await group.save();

    const user = await User.findOne({ pin });
    const editorName = user ? user.displayName : pin;

    const io = req.app.get('socketio');
    if (io) {
      io.to(conversationId).emit('group_photo_updated', {
        conversationId,
        profilePhoto: group.profilePhoto
      });
      io.to(conversationId).emit('receive_message', {
        _id: 'sys-' + Date.now(),
        conversationId: group._id,
        senderPin: 'system',
        text: `📢 ${editorName} updated the group profile photo.`,
        timestamp: new Date()
      });
    }

    res.status(200).json({ message: 'Group photo updated successfully', profilePhoto: group.profilePhoto });
  } catch (error) {
    console.error('Update Group Photo Error:', error);
    res.status(500).json({ error: 'Server error updating group photo' });
  }
});

/**
 * @route   DELETE /api/groups/:conversationId/members/:memberPin
 * @desc    Admin removes a member from the group
 * @access  Public
 */
router.delete('/groups/:conversationId/members/:memberPin', async (req, res) => {
  try {
    const { conversationId, memberPin } = req.params;
    const { adminPin } = req.body;

    const group = await Conversation.findById(conversationId);
    if (!group || group.type !== 'group') {
      return res.status(404).json({ error: 'Group conversation not found' });
    }

    const creatorPin = group.createdBy || group.participants[0];
    if (adminPin !== creatorPin) {
      return res.status(403).json({ error: 'Only the Group Creator / Admin can remove members' });
    }

    if (memberPin === creatorPin) {
      return res.status(400).json({ error: 'Cannot remove group creator' });
    }

    group.participants = group.participants.filter(p => p !== memberPin);
    await group.save();

    const targetUser = await User.findOne({ pin: memberPin });
    const targetName = targetUser ? targetUser.displayName : memberPin;

    const io = req.app.get('socketio');
    if (io) {
      io.to(conversationId).emit('member_removed', {
        conversationId,
        removedPin: memberPin
      });
      io.to(conversationId).emit('receive_message', {
        _id: 'sys-' + Date.now(),
        conversationId: group._id,
        senderPin: 'system',
        text: `📢 Admin removed ${targetName} from the group.`,
        timestamp: new Date()
      });
    }

    res.status(200).json({ message: `Member ${memberPin} removed from group` });
  } catch (error) {
    console.error('Remove Group Member Error:', error);
    res.status(500).json({ error: 'Server error removing group member' });
  }
});

/**
 * @route   PUT /api/conversations/:id/pause
 * @desc    Pause/temporarily off the connection for this user
 * @access  Public
 */
router.put('/conversations/:id/pause', async (req, res) => {
  try {
    const { id } = req.params;
    const { pin, pause } = req.body;

    if (!pin) {
      return res.status(400).json({ error: 'PIN is required' });
    }

    const conversation = await Conversation.findById(id);
    if (!conversation) {
      return res.status(404).json({ error: 'Conversation not found' });
    }

    if (!conversation.participants.includes(pin)) {
      return res.status(403).json({ error: 'Not authorized to modify this conversation' });
    }

    let pausedBy = conversation.pausedBy || [];
    if (pause) {
      if (!pausedBy.includes(pin)) {
        pausedBy.push(pin);
      }
    } else {
      pausedBy = pausedBy.filter(p => p !== pin);
    }

    conversation.pausedBy = pausedBy;
    await conversation.save();

    // Notify other participants via socket in real time
    const io = req.app.get('socketio');
    if (io) {
      io.to(id).emit('conversation_pause_changed', {
        conversationId: id,
        pausedBy: conversation.pausedBy
      });
    }

    res.status(200).json({ message: 'Conversation pause state updated', pausedBy: conversation.pausedBy });
  } catch (error) {
    console.error('Conversation Pause Error:', error);
    res.status(500).json({ error: 'Server error updating pause state' });
  }
});

/**
 * @route   POST /api/status
 * @desc    Create a new status update (text or photo)
 * @access  Public
 */
router.post('/status', async (req, res) => {
  try {
    const { userPin, type, content, caption, bgColor, iv, encrypted, keyEnvelopes } = req.body;

    if (!userPin || !content) {
      return res.status(400).json({ error: 'User PIN and content are required' });
    }

    const cleanPin = userPin.trim().toUpperCase();

    const user = await User.findOne({ pin: cleanPin });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const newStatus = new Status({
      userPin: cleanPin,
      type: type || 'text',
      content: content.trim(),
      caption: caption ? caption.trim() : '',
      bgColor: bgColor || '#00a884',
      iv: iv || null,
      encrypted: encrypted === true,
      keyEnvelopes: keyEnvelopes || {}
    });

    await newStatus.save();

    // Broadcast status notification via socket to all connections
    const io = req.app.get('socketio');
    if (io) {
      const conversations = await Conversation.find({ participants: cleanPin });
      const targetPins = new Set();
      conversations.forEach(c => {
        c.participants.forEach(p => {
          if (p !== cleanPin) targetPins.add(p);
        });
      });

      targetPins.forEach(p => {
        io.to(p).emit('status_updated', {
          userPin: cleanPin,
          displayName: user.displayName,
          profilePhoto: user.profilePhoto,
          statusId: newStatus._id
        });
      });
    }

    res.status(201).json({
      message: 'Status created successfully',
      status: {
        _id: newStatus._id,
        userPin: newStatus.userPin,
        displayName: user.displayName,
        profilePhoto: user.profilePhoto,
        type: newStatus.type,
        content: newStatus.content,
        caption: newStatus.caption,
        bgColor: newStatus.bgColor,
        iv: newStatus.iv,
        encrypted: newStatus.encrypted,
        keyEnvelopes: newStatus.keyEnvelopes,
        createdAt: newStatus.createdAt
      }
    });
  } catch (error) {
    console.error('Create Status Error:', error);
    res.status(500).json({ error: 'Server error creating status update' });
  }
});

/**
 * @route   GET /api/status/feed/:pin
 * @desc    Fetch active status updates (< 24 hours old) for user and their connections
 * @access  Public
 */
router.get('/status/feed/:pin', async (req, res) => {
  try {
    const rawPin = req.params.pin;
    if (!rawPin) return res.status(400).json({ error: 'PIN is required' });
    const cleanPin = rawPin.trim().toUpperCase();

    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000); // 24 hours ago

    // Permanently remove expired statuses (> 24 hours old) from the database
    await Status.deleteMany({ createdAt: { $lt: cutoff } });

    // Find all conversations involving this user
    const conversations = await Conversation.find({ participants: cleanPin });
    const connectionPins = new Set([cleanPin]);
    conversations.forEach(c => {
      c.participants.forEach(p => connectionPins.add(p));
    });

    const activeStatuses = await Status.find({
      userPin: { $in: Array.from(connectionPins) },
      createdAt: { $gte: cutoff }
    }).sort({ createdAt: 1 });

    // Fetch user details (displayName, profilePhoto) for all status authors
    const distinctPins = [...new Set(activeStatuses.map(s => s.userPin))];
    const users = await User.find({ pin: { $in: distinctPins } }, 'pin displayName profilePhoto');
    const userMap = {};
    users.forEach(u => {
      userMap[u.pin] = { displayName: u.displayName, profilePhoto: u.profilePhoto };
    });

    const myStatuses = [];
    const recentUpdatesMap = {};

    activeStatuses.forEach(s => {
      const uInfo = userMap[s.userPin] || { displayName: s.userPin, profilePhoto: null };
      const statusItem = {
        _id: s._id,
        userPin: s.userPin,
        displayName: uInfo.displayName,
        profilePhoto: uInfo.profilePhoto,
        type: s.type,
        content: s.content,
        caption: s.caption,
        bgColor: s.bgColor,
        iv: s.iv || null,
        encrypted: s.encrypted || false,
        keyEnvelopes: s.keyEnvelopes || {},
        createdAt: s.createdAt
      };

      if (s.userPin === cleanPin) {
        myStatuses.push(statusItem);
      } else {
        // If the status is end-to-end encrypted, only include it if a key envelope exists for this user
        if (s.encrypted && s.keyEnvelopes && !s.keyEnvelopes[cleanPin]) {
          return;
        }
        if (!recentUpdatesMap[s.userPin]) {
          recentUpdatesMap[s.userPin] = {
            userPin: s.userPin,
            displayName: uInfo.displayName,
            profilePhoto: uInfo.profilePhoto,
            statuses: []
          };
        }
        recentUpdatesMap[s.userPin].statuses.push(statusItem);
      }
    });

    res.status(200).json({
      myStatuses,
      recentUpdates: Object.values(recentUpdatesMap)
    });
  } catch (error) {
    console.error('Fetch Status Feed Error:', error);
    res.status(500).json({ error: 'Server error fetching status feed' });
  }
});

/**
 * @route   GET /api/users/:pin/status-recipients
 * @desc    Fetch all contacts and group members (with public keys) eligible to receive status updates
 * @access  Public
 */
router.get('/users/:pin/status-recipients', async (req, res) => {
  try {
    const rawPin = req.params.pin;
    if (!rawPin) return res.status(400).json({ error: 'PIN is required' });
    const cleanPin = rawPin.trim().toUpperCase();

    // Find all conversations where this user is a participant
    const conversations = await Conversation.find({ participants: cleanPin });
    const recipientPins = new Set();
    conversations.forEach(c => {
      (c.participants || []).forEach(p => {
        const pClean = p.trim().toUpperCase();
        if (pClean !== cleanPin) recipientPins.add(pClean);
      });
    });

    const users = await User.find(
      { pin: { $in: Array.from(recipientPins) } },
      'pin publicKey displayName'
    );

    res.status(200).json(users);
  } catch (error) {
    console.error('Status Recipients Error:', error);
    res.status(500).json({ error: 'Failed to fetch status recipients' });
  }
});

/**
 * @route   PUT /api/status/:id/envelope
 * @desc    Add or update a key envelope for a contact on an active status
 * @access  Public
 */
router.put('/status/:id/envelope', async (req, res) => {
  try {
    const { id } = req.params;
    const { pin, envelope } = req.body;
    if (!pin || !envelope) return res.status(400).json({ error: 'PIN and envelope are required' });
    const cleanPin = pin.trim().toUpperCase();

    await Status.updateOne(
      { _id: id },
      { $set: { [`keyEnvelopes.${cleanPin}`]: envelope } }
    );

    res.status(200).json({ success: true });
  } catch (error) {
    console.error('Update Status Envelope Error:', error);
    res.status(500).json({ error: 'Failed to update status envelope' });
  }
});

/**
 * @route   DELETE /api/status/:id
 * @desc    Delete a status update
 * @access  Public
 */
router.delete('/status/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { pin } = req.body;
    const cleanPin = pin ? pin.trim().toUpperCase() : null;

    const status = await Status.findById(id);
    if (!status) {
      return res.status(404).json({ error: 'Status not found' });
    }

    if (cleanPin && status.userPin !== cleanPin) {
      return res.status(403).json({ error: 'Not authorized to delete this status' });
    }

    await Status.findByIdAndDelete(id);
    res.status(200).json({ message: 'Status deleted successfully', statusId: id });
  } catch (error) {
    console.error('Delete Status Error:', error);
    res.status(500).json({ error: 'Server error deleting status update' });
  }
});

module.exports = router;


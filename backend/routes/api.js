const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const User = require('../models/User');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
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
        recoveryMnemonic: decrypt(newUser.recoveryMnemonic)
      }
    });
  } catch (error) {
    console.error('Registration Error:', error);
    res.status(500).json({ error: 'Server error during registration process' });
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

    // Check if conversation already exists (order-independent search)
    let conversation = await Conversation.findOne({
      participants: { $all: [senderPin, recipientPin] }
    });

    // If no existing conversation, create a new one
    if (!conversation) {
      conversation = new Conversation({
        participants: [senderPin, recipientPin]
      });
      await conversation.save();
    }

    // Fetch sender details to transmit them to recipient
    const sender = await User.findOne({ pin: senderPin });
    if (sender) {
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
    }

    res.status(200).json({
      message: 'Connected successfully',
      conversationId: conversation._id,
      recipient: {
        displayName: recipient.displayName,
        pin: recipient.pin
      }
    });
  } catch (error) {
    console.error('Connection Error:', error);
    res.status(500).json({ error: 'Server error establishing chat connection' });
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
      pin: groupPin
    });

    await newGroup.save();

    res.status(201).json({
      message: 'Group created successfully',
      conversationId: newGroup._id,
      recipient: {
        displayName: newGroup.name,
        pin: newGroup.pin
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

    res.status(200).json({
      message: 'Joined group successfully',
      conversationId: group._id,
      recipient: {
        displayName: group.name,
        pin: group.pin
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
        encrypted: lastMessage.encrypted || false
      } : null;

      if (conn.type === 'group') {
        result.push({
          conversationId: conn._id,
          type: 'group',
          recipient: {
            displayName: conn.name,
            pin: conn.pin
          },
          lastMessage: lastMsgData
        });
      } else {
        const partnerPin = conn.participants.find(p => p !== pin);
        const partner = await User.findOne({ pin: partnerPin });
        if (partner) {
          result.push({
            conversationId: conn._id,
            type: 'personal',
            recipient: {
              displayName: partner.displayName,
              pin: partner.pin
            },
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
 * @route   GET /api/messages/:conversationId
 * @desc    Fetch message history for a conversation
 * @access  Public
 */
router.get('/messages/:conversationId', async (req, res) => {
  try {
    const { conversationId } = req.params;

    if (!conversationId) {
      return res.status(400).json({ error: 'Conversation ID is required' });
    }

    const messages = await Message.find({ conversationId })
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
 * @route   PUT /api/users/:pin
 * @desc    Update user display name
 * @access  Public
 */
router.put('/users/:pin', async (req, res) => {
  try {
    const { pin } = req.params;
    const { displayName } = req.body;
    if (!displayName || typeof displayName !== 'string' || !displayName.trim()) {
      return res.status(400).json({ error: 'Display Name is required' });
    }
    const user = await User.findOneAndUpdate(
      { pin },
      { displayName: displayName.trim() },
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
 * @route   GET /api/users/:pin/public-key
 * @desc    Fetch the ECDH public key for a user (used by sender to encrypt messages)
 * @access  Public
 */
router.get('/users/:pin/public-key', async (req, res) => {
  try {
    const user = await User.findOne({ pin: req.params.pin }, 'publicKey');
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json({ publicKey: user.publicKey || null });
  } catch (error) {
    console.error('Fetch Public Key Error:', error);
    res.status(500).json({ error: 'Server error fetching public key' });
  }
});

/**
 * @route   PUT /api/users/:pin/public-key
 * @desc    Upload or rotate the ECDH public key for a user.
 *          Called on registration or when logging in on a new device.
 * @access  Public
 */
router.put('/users/:pin/public-key', async (req, res) => {
  try {
    const { publicKey } = req.body;
    if (!publicKey) return res.status(400).json({ error: 'publicKey is required' });

    const user = await User.findOneAndUpdate(
      { pin: req.params.pin },
      { publicKey },
      { new: true }
    );
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json({ message: 'Public key registered successfully' });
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
    const conv = await Conversation.findById(req.params.conversationId, 'encryptedGroupKeys');
    if (!conv) return res.status(404).json({ error: 'Group not found' });
    const envelope = (conv.encryptedGroupKeys || {})[req.params.pin] || null;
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

    // Use $set with dot notation to update just this member's key slot
    await Conversation.findByIdAndUpdate(
      req.params.conversationId,
      { $set: { [`encryptedGroupKeys.${memberPin}`]: keyEnvelope } }
    );
    res.json({ message: `Group key stored for member ${memberPin}` });
  } catch (error) {
    console.error('Store Group Key Error:', error);
    res.status(500).json({ error: 'Server error storing group key' });
  }
});

module.exports = router;

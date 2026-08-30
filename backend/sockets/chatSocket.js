const User = require('../models/User');
const Message = require('../models/Message');
const Conversation = require('../models/Conversation');

module.exports = function (io) {
  io.on('connection', (socket) => {
    console.log(`Socket connection initialized: ${socket.id}`);

    /**
     * Bind socket connection to user PIN session
     */
    socket.on('register_session', async ({ pin }) => {
      try {
        if (!pin) return;

        // Join their own room (enables targeting notifications by user PIN)
        socket.join(pin);

        // Mark online: clear lastSeen, store socketId
        await User.findOneAndUpdate({ pin }, { socketId: socket.id, lastSeen: null });
        console.log(`User ${pin} registered socket association: ${socket.id}`);

        // Mark all sent messages meant for this user as delivered
        const conversations = await Conversation.find({ participants: pin });
        const convIds = conversations.map(c => c._id);
        
        await Message.updateMany(
          { conversationId: { $in: convIds }, senderPin: { $ne: pin }, status: 'sent' },
          { $set: { status: 'delivered' } }
        );

        // Notify all conversation partners that this user is online and messages are delivered
        conversations.forEach(conv => {
          conv.participants.forEach(participantPin => {
            if (participantPin !== pin) {
              io.to(participantPin).emit('user_online', { pin });
              io.to(participantPin).emit('messages_delivered', { conversationId: conv._id.toString() });
            }
          });
        });
      } catch (error) {
        console.error('Session Registration Error:', error);
      }
    });

    /**
     * Attach socket to a specific conversation room
     */
    socket.on('join_conversation', ({ conversationId }) => {
      if (!conversationId) return;
      socket.join(conversationId);
      console.log(`Socket ${socket.id} joined conversation room: ${conversationId}`);
    });

    /**
     * Receive and broadcast message payloads
     */
    socket.on('send_message', async ({ conversationId, senderPin, text, iv, encrypted, replyTo, clientMsgId }) => {
      try {
        if (!conversationId || !senderPin || !text || !text.trim()) {
          return;
        }

        // Abort if connection is temporarily paused (off)
        const conv = await Conversation.findById(conversationId);
        if (conv && conv.pausedBy && conv.pausedBy.length > 0) {
          console.log(`[Socket Message Blocked] Chat ${conversationId} is paused.`);
          return;
        }

        // Determine initial message status based on recipient online status
        let initialStatus = 'sent';
        if (conv && conv.type === 'personal') {
          const otherPin = conv.participants.find(p => p !== senderPin);
          if (otherPin) {
            const recipientUser = await User.findOne({ pin: otherPin });
            if (recipientUser && recipientUser.socketId) {
              initialStatus = 'delivered';
            }
          }
        }

        // Save message to DB — if encrypted, text is base64 ciphertext + iv is the AES-GCM nonce
        const newMessage = new Message({
          conversationId,
          senderPin,
          text: text.trim(),
          iv: iv || null,
          encrypted: encrypted || false,
          replyTo: replyTo || null,
          status: initialStatus
        });

        // Run database operations in parallel to optimize response speed
        const [savedMessage, senderUser] = await Promise.all([
          newMessage.save(),
          User.findOne({ pin: senderPin })
        ]);

        const senderName = senderUser ? senderUser.displayName : senderPin;

        // Broadcast to all participants — server never decrypts, just relays ciphertext
        io.to(conversationId).emit('receive_message', {
          _id: savedMessage._id,
          conversationId,
          senderPin,
          senderName,
          text: savedMessage.text,
          iv: savedMessage.iv,
          encrypted: savedMessage.encrypted,
          replyTo: savedMessage.replyTo,
          timestamp: savedMessage.timestamp,
          reactions: [],
          clientMsgId: clientMsgId || null,
          status: savedMessage.status
        });
      } catch (error) {
        console.error('Socket Message Transmission Error:', error);
      }
    });

    /**
     * Mark messages in a conversation as read
     */
    socket.on('mark_read', async ({ conversationId, readerPin }) => {
      try {
        if (!conversationId || !readerPin) return;
        await Message.updateMany(
          { conversationId, senderPin: { $ne: readerPin }, status: { $ne: 'read' } },
          { $set: { status: 'read' } }
        );
        io.to(conversationId).emit('messages_read', { conversationId, readerPin });
      } catch (err) {
        console.error('Socket Mark Read Error:', err);
      }
    });

    /**
     * Handle socket disconnect event
     */
    socket.on('disconnect', async () => {
      try {
        const lastSeenAt = new Date();
        // Clear socket ID and record lastSeen timestamp
        const user = await User.findOneAndUpdate(
          { socketId: socket.id },
          { socketId: null, lastSeen: lastSeenAt },
          { new: true }
        );
        if (user) {
          console.log(`User ${user.pin} disconnected socket: ${socket.id}`);
          // Notify all conversation partners that this user went offline
          const conversations = await Conversation.find({ participants: user.pin, type: 'personal' }, 'participants');
          conversations.forEach(conv => {
            conv.participants.forEach(participantPin => {
              if (participantPin !== user.pin) {
                io.to(participantPin).emit('user_offline', { pin: user.pin, lastSeen: lastSeenAt.toISOString() });
              }
            });
          });
        } else {
          console.log(`Anonymous Socket disconnected: ${socket.id}`);
        }
      } catch (error) {
        console.error('Socket Disconnect Handling Error:', error);
      }
    });

    // ── Group E2EE Key Distribution Events ─────────────────────────────────────

    /**
     * New group member requests the group key from existing online members.
     * Relay the request (with their public key) to all members currently in the room.
     */
    socket.on('request_group_key', ({ conversationId, requestorPin, requestorPublicKey }) => {
      if (!conversationId || !requestorPin || !requestorPublicKey) return;
      // Broadcast to all others in the room — any one online member can respond
      socket.to(conversationId).emit('group_key_needed', {
        conversationId,
        requestorPin,
        requestorPublicKey
      });
      console.log(`[E2EE] Group key requested by ${requestorPin} in room ${conversationId}`);
    });

    /**
     * Existing member has finished storing the group key for a new joiner.
     * Broadcast to the room so the new joiner knows their key is ready.
     */
    socket.on('broadcast_group_key_provided', ({ conversationId }) => {
      if (!conversationId) return;
      io.to(conversationId).emit('group_key_provided', { conversationId });
      console.log(`[E2EE] Group key provided — notified room ${conversationId}`);
    });

    // ── WebRTC Signaling Events ──────────────────────────────────────────

    /**
     * User initiates a call to another user
     */
    socket.on('call_user', async ({ targetPin, callerPin, callerName, type, groupId, groupName }) => {
      if (!targetPin || !callerPin) return;

      try {
        const conv = await Conversation.findOne({
          participants: { $all: [callerPin, targetPin] },
          type: 'personal'
        });
        if (conv && conv.pausedBy && conv.pausedBy.length > 0) {
          console.log(`[Socket Call Blocked] Call from ${callerPin} to ${targetPin} blocked because connection is paused.`);
          io.to(callerPin).emit('call_response_received', {
            calleePin: targetPin,
            accept: false,
            reason: 'paused'
          });
          return;
        }
      } catch (err) {
        console.error('Error checking pause status for call:', err);
      }

      console.log(`[Calling] Call request from ${callerPin} to ${targetPin} (${type})`);
      // Emit to the target user's PIN room
      socket.to(targetPin).emit('incoming_call', {
        callerPin,
        callerName,
        type, // 'voice' or 'video'
        groupId,
        groupName
      });
    });

    /**
     * Recipient accepts/declines/busy response
     */
    socket.on('call_response', async ({ callerPin, calleePin, accept, reason }) => {
      if (!callerPin || !calleePin) return;

      try {
        const conv = await Conversation.findOne({
          participants: { $all: [callerPin, calleePin] },
          type: 'personal'
        });
        if (conv && conv.pausedBy && conv.pausedBy.length > 0) {
          console.log(`[Socket Call Response Blocked] Call response from ${calleePin} to ${callerPin} blocked because connection is paused.`);
          return;
        }
      } catch (err) {
        console.error('Error checking pause status for call response:', err);
      }

      console.log(`[Calling] Call response from ${calleePin} to ${callerPin}: accept=${accept}, reason=${reason}`);
      // Emit to the caller user's PIN room
      socket.to(callerPin).emit('call_response_received', {
        calleePin,
        accept,
        reason // e.g. 'busy', 'declined'
      });
    });

    /**
     * Relay WebRTC SDP offers/answers and ICE candidate payloads instantaneously
     */
    socket.on('webrtc_signal', ({ targetPin, senderPin, signal }) => {
      if (!targetPin || !senderPin || !signal) return;
      socket.to(targetPin).emit('webrtc_signal_received', {
        senderPin,
        signal
      });
    });

    /**
     * Terminate or cancel call
     */
    socket.on('hangup', ({ targetPin, senderPin }) => {
      if (!targetPin || !senderPin) return;
      console.log(`[Calling] Hangup call between ${senderPin} and ${targetPin}`);
      socket.to(targetPin).emit('hangup_received', {
        senderPin
      });
    });

    /**
     * Add or toggle emoji reaction to a message
     */
    socket.on('react_message', async ({ messageId, conversationId, pin, emoji }) => {
      try {
        if (!messageId || !conversationId || !pin) return;
        const msg = await Message.findById(messageId);
        if (!msg) return;

        const existingIdx = msg.reactions.findIndex(r => r.pin === pin);
        if (existingIdx > -1) {
          if (msg.reactions[existingIdx].emoji === emoji) {
            msg.reactions.splice(existingIdx, 1);
          } else {
            msg.reactions[existingIdx].emoji = emoji;
          }
        } else {
          msg.reactions.push({ pin, emoji });
        }
        await msg.save();

        io.to(conversationId).emit('message_reacted', {
          messageId,
          reactions: msg.reactions
        });
      } catch (err) {
        console.error('React Message Socket Error:', err);
      }
    });

    /**
     * Permanent delete of a message for everyone
     */
    socket.on('delete_message_everyone', async ({ messageId, conversationId, pin }) => {
      try {
        if (!messageId || !conversationId || !pin) return;
        const msg = await Message.findById(messageId);
        if (!msg) return;

        if (msg.senderPin !== pin) {
          console.warn(`[Security Alert] User ${pin} tried to delete message sent by ${msg.senderPin}`);
          return;
        }

        msg.deletedForEveryone = true;
        msg.text = 'This message was deleted';
        msg.iv = null;
        msg.encrypted = false;
        await msg.save();

        io.to(conversationId).emit('message_deleted_everyone', {
          messageId
        });
      } catch (err) {
        console.error('Delete Message Socket Error:', err);
      }
    });

    /**
     * Notify connections of status update
     */
    socket.on('notify_status_update', async ({ userPin }) => {
      try {
        if (!userPin) return;
        const user = await User.findOne({ pin: userPin });
        if (!user) return;

        const conversations = await Conversation.find({ participants: userPin });
        conversations.forEach(c => {
          c.participants.forEach(p => {
            if (p !== userPin) {
              io.to(p).emit('status_updated', {
                userPin,
                displayName: user.displayName,
                profilePhoto: user.profilePhoto
              });
            }
          });
        });
      } catch (err) {
        console.error('Status Socket Event Error:', err);
      }
    });
  });
};

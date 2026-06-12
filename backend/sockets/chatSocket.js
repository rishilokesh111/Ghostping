const User = require('../models/User');
const Message = require('../models/Message');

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

        // Update database mapping
        await User.findOneAndUpdate({ pin }, { socketId: socket.id });
        console.log(`User ${pin} registered socket association: ${socket.id}`);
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
    socket.on('send_message', async ({ conversationId, senderPin, text, iv, encrypted }) => {
      try {
        if (!conversationId || !senderPin || !text || !text.trim()) {
          return;
        }

        // Save message to DB — if encrypted, text is base64 ciphertext + iv is the AES-GCM nonce
        const newMessage = new Message({
          conversationId,
          senderPin,
          text: text.trim(),
          iv: iv || null,
          encrypted: encrypted || false
        });
        await newMessage.save();

        const senderUser = await User.findOne({ pin: senderPin });
        const senderName = senderUser ? senderUser.displayName : senderPin;

        // Broadcast to all participants — server never decrypts, just relays ciphertext
        io.to(conversationId).emit('receive_message', {
          _id: newMessage._id,
          conversationId,
          senderPin,
          senderName,
          text: newMessage.text,
          iv: newMessage.iv,
          encrypted: newMessage.encrypted,
          timestamp: newMessage.timestamp
        });
      } catch (error) {
        console.error('Socket Message Transmission Error:', error);
      }
    });

    /**
     * Handle socket disconnect event
     */
    socket.on('disconnect', async () => {
      try {
        // Clear socket ID in DB on clean disconnects
        const user = await User.findOneAndUpdate({ socketId: socket.id }, { socketId: null });
        if (user) {
          console.log(`User ${user.pin} disconnected socket: ${socket.id}`);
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
    socket.on('call_user', ({ targetPin, callerPin, callerName, type }) => {
      if (!targetPin || !callerPin) return;
      console.log(`[Calling] Call request from ${callerPin} to ${targetPin} (${type})`);
      // Emit to the target user's PIN room
      socket.to(targetPin).emit('incoming_call', {
        callerPin,
        callerName,
        type // 'voice' or 'video'
      });
    });

    /**
     * Recipient accepts/declines/busy response
     */
    socket.on('call_response', ({ callerPin, calleePin, accept, reason }) => {
      if (!callerPin || !calleePin) return;
      console.log(`[Calling] Call response from ${calleePin} to ${callerPin}: accept=${accept}, reason=${reason}`);
      // Emit to the caller user's PIN room
      socket.to(callerPin).emit('call_response_received', {
        calleePin,
        accept,
        reason // e.g. 'busy', 'declined'
      });
    });

    /**
     * Relay WebRTC SDP offers/answers and ICE candidate payloads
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
  });
};

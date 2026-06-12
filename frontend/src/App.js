import React, { useState, useEffect, useRef } from 'react';
import io from 'socket.io-client';
import QRCode from 'qrcode';
import { Html5Qrcode } from 'html5-qrcode';
import {
  generateKeyPair, exportPublicKey,
  loadPrivateKey, storePrivateKey, removePrivateKey,
  importPublicKey, deriveSharedKey,
  encryptMessage, decryptMessage,
  generateGroupKey, encryptGroupKeyForSelf, decryptGroupKeyForSelf,
  encryptGroupKeyFor, decryptGroupKeyFrom,
  encryptWithGroupKey, decryptWithGroupKey
} from './crypto';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || 'http://localhost:5000';

export default function App() {
  // Authentication & Profile States
  const [user, setUser] = useState(null); // { displayName, pin, recoveryMnemonic }
  const [displayName, setDisplayName] = useState('');
  const [isRecovering, setIsRecovering] = useState(false);
  const [recoveryInput, setRecoveryInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [tempDisplayName, setTempDisplayName] = useState('');
  const [profileMsg, setProfileMsg] = useState('');

  // Tab & View Navigation States
  const [currentTab, setCurrentTab] = useState('chats'); // 'chats', 'groups', 'calls', 'connections', 'settings'
  const [callLog, setCallLog] = useState([]); // [{ id, partnerName, partnerPin, type, direction, status, startedAt, duration }]
  const [activeChat, setActiveChat] = useState(null); // { conversationId, type, recipient: { displayName, pin } }
  const [connections, setConnections] = useState([]); // Array of { conversationId, type, recipient, lastMessage, unreadCount }
  const [messages, setMessages] = useState([]);
  const [messageText, setMessageText] = useState('');

  // ── Call States ───────────────────────────────────────────────────────────
  const [callState, setCallState] = useState('idle'); // 'idle', 'ringing', 'calling', 'active'
  const [callType, setCallType] = useState('voice'); // 'voice', 'video'
  const [callPartner, setCallPartner] = useState(null); // { pin, displayName }
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isCamOff, setIsCamOff] = useState(false);

  const callStateRef = useRef('idle');
  const callPartnerRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const peerConnectionRef = useRef(null);
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const callStartTimeRef = useRef(null);  // tracks when an active call began (for duration)
  const activeCallLogIdRef = useRef(null); // id of the current in-progress call log entry

  const ringAudioContextRef = useRef(null);
  const ringOscillatorsRef = useRef([]);

  useEffect(() => {
    callStateRef.current = callState;
  }, [callState]);

  useEffect(() => {
    callPartnerRef.current = callPartner;
  }, [callPartner]);

  const connectionsRef = useRef([]);
  useEffect(() => {
    connectionsRef.current = connections;
  }, [connections]);

  // Modals & Forms States
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [showJoinGroup, setShowJoinGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [joinGroupPin, setJoinGroupPin] = useState('');
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteLoading, setDeleteLoading] = useState(false);

  // Utilities & Visual States
  const [copyStatus, setCopyStatus] = useState('Copy PIN');
  const [mnemonicCopyStatus, setMnemonicCopyStatus] = useState('Copy Phrase');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [activeTheme, setActiveTheme] = useState('emerald'); // 'emerald', 'cyberpunk', 'midnight', 'ocean'
  const [recipientPinInput, setRecipientPinInput] = useState('');
  const [showScanner, setShowScanner] = useState(false);

  const socketRef = useRef(null);
  const messagesEndRef = useRef(null);
  const scannerRef = useRef(null);
  const myPrivateKeyRef = useRef(null);      // ECDH private key — lives in memory + localStorage
  const publicKeyCacheRef = useRef({});      // { pin: CryptoKey } cache of fetched public keys
  const groupKeyCacheRef = useRef({});       // { conversationId: CryptoKey } cached group keys
  const activeChatRef = useRef(null);        // keep current chat in sync for socket listener

  // Calculate unread counts for navigation badges (defined early to prevent no-use-before-define warnings)
  const totalUnreadChats = (connections || [])
    .filter(c => c.type === 'personal')
    .reduce((sum, c) => sum + (c.unreadCount || 0), 0);

  const totalUnreadGroups = (connections || [])
    .filter(c => c.type === 'group')
    .reduce((sum, c) => sum + (c.unreadCount || 0), 0);

  // Load active user, connections, and theme on startup
  useEffect(() => {
    const savedUser = sessionStorage.getItem('ghostping_user');
    if (savedUser) {
      const parsedUser = JSON.parse(savedUser);
      // Load private key from localStorage for existing session
      loadPrivateKey(parsedUser.pin).then((key) => {
        if (key) {
          myPrivateKeyRef.current = key;
          console.log('[GhostPing E2EE] Private key loaded from local storage.');
        } else {
          console.warn('[GhostPing E2EE] No private key on this device — messages encrypted on other devices cannot be decrypted.');
        }
        setUser(parsedUser);
        setTempDisplayName(parsedUser.displayName);
      });
    }
    const savedTheme = localStorage.getItem('ghostping_theme') || 'emerald';
    setActiveTheme(savedTheme);
    document.documentElement.className = `theme-${savedTheme}`;

    const savedConnections = sessionStorage.getItem('ghostping_connections');
    if (savedConnections) {
      setConnections(JSON.parse(savedConnections));
    }
  }, []);

  /**
   * Fetch or cache another user's ECDH public key.
   * Results are cached in publicKeyCacheRef to avoid repeated API calls.
   */
  const getOrFetchPublicKey = async (pin) => {
    if (publicKeyCacheRef.current[pin]) return publicKeyCacheRef.current[pin];
    try {
      const resp = await fetch(`${BACKEND_URL}/api/users/${pin}/public-key`);
      const data = await resp.json();
      if (data.publicKey) {
        const cryptoKey = await importPublicKey(data.publicKey);
        publicKeyCacheRef.current[pin] = cryptoKey;
        return cryptoKey;
      }
    } catch (e) {
      console.error('[GhostPing E2EE] Failed to fetch public key for', pin, e);
    }
    return null;
  };

  /**
   * Generate (or load existing) ECDH key pair for this identity, then upload the public key.
   * Called after every registration, recovery, or first-time login on a new device.
   */
  const initE2EE = async (pin) => {
    try {
      // Try loading an existing private key first (same device, different session)
      let privateKey = await loadPrivateKey(pin);

      if (!privateKey) {
        // New device or first registration — generate fresh key pair
        const keyPair = await generateKeyPair();
        privateKey = keyPair.privateKey;
        await storePrivateKey(pin, privateKey);

        // Upload the public key so others can encrypt messages to us
        const pubKeyString = await exportPublicKey(keyPair.publicKey);
        await fetch(`${BACKEND_URL}/api/users/${pin}/public-key`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ publicKey: pubKeyString })
        });
        console.log('[GhostPing E2EE] New key pair generated and public key uploaded.');
      } else {
        console.log('[GhostPing E2EE] Existing private key loaded for this device.');
      }

      myPrivateKeyRef.current = privateKey;
    } catch (e) {
      console.error('[GhostPing E2EE] Key initialization failed:', e);
    }
  };

  /**
   * Decrypt a single message object. Returns the message with text replaced by plaintext.
   * If decryption fails (wrong key, legacy message) returns a placeholder.
   */
  const tryDecryptMsg = async (msg, otherPin) => {
    if (!msg.encrypted || !msg.iv || !myPrivateKeyRef.current) return msg;
    try {
      const theirPublicKey = await getOrFetchPublicKey(otherPin);
      if (!theirPublicKey) return { ...msg, text: '🔒 [Encrypted — key unavailable]', decrypted: true };
      const sharedKey = await deriveSharedKey(myPrivateKeyRef.current, theirPublicKey);
      const plaintext = await decryptMessage(msg.text, msg.iv, sharedKey);
      return { ...msg, text: plaintext, decrypted: true };
    } catch {
      return { ...msg, text: '🔒 [Cannot decrypt]', decrypted: true };
    }
  };

  /**
   * Fetch, decrypt, and cache the group symmetric key for a given conversation.
   * Handles both self-encrypted (ephemeralPublicKey present) and member-encrypted envelopes.
   */
  const getGroupKey = async (conversationId) => {
    if (groupKeyCacheRef.current[conversationId]) return groupKeyCacheRef.current[conversationId];
    if (!myPrivateKeyRef.current || !user) return null;
    try {
      const resp = await fetch(`${BACKEND_URL}/api/groups/${conversationId}/my-key/${user.pin}`);
      const data = await resp.json();
      if (!data.keyEnvelope) return null;
      const envelope = data.keyEnvelope;
      let groupKey;
      if (envelope.ephemeralPublicKey) {
        // Self-encrypted (creator's key envelope)
        groupKey = await decryptGroupKeyForSelf(envelope, myPrivateKeyRef.current);
      } else if (envelope.encryptorPin) {
        // Encrypted by another member
        const encryptorPubKey = await getOrFetchPublicKey(envelope.encryptorPin);
        if (!encryptorPubKey) return null;
        groupKey = await decryptGroupKeyFrom(envelope, myPrivateKeyRef.current, encryptorPubKey);
      } else {
        return null;
      }
      groupKeyCacheRef.current[conversationId] = groupKey;
      return groupKey;
    } catch (e) {
      console.error('[GhostPing E2EE] Failed to get group key for', conversationId, e);
      return null;
    }
  };

  /**
   * Decrypt the last message preview of a conversation channel
   */
  const decryptLastMessage = async (conn) => {
    if (!conn.lastMessage || !conn.lastMessage.encrypted || !conn.lastMessage.iv) {
      return conn;
    }

    let decryptedMsg = conn.lastMessage;
    if (conn.type === 'personal') {
      const otherPin = conn.recipient.pin;
      decryptedMsg = await tryDecryptMsg(conn.lastMessage, otherPin);
    } else if (conn.type === 'group') {
      const groupKey = await getGroupKey(conn.conversationId);
      if (groupKey) {
        try {
          const plaintext = await decryptWithGroupKey(conn.lastMessage.text, conn.lastMessage.iv, groupKey);
          decryptedMsg = { ...conn.lastMessage, text: plaintext, decrypted: true };
        } catch {
          decryptedMsg = { ...conn.lastMessage, text: '🔒 [Cannot decrypt]', decrypted: true };
        }
      } else {
        decryptedMsg = { ...conn.lastMessage, text: '🔒 [Key unavailable]', decrypted: true };
      }
    }

    return {
      ...conn,
      lastMessage: decryptedMsg
    };
  };

  // Set theme globally
  const handleThemeChange = (themeName) => {
    setActiveTheme(themeName);
    localStorage.setItem('ghostping_theme', themeName);
    document.documentElement.className = `theme-${themeName}`;
  };

  // Sync connections list from backend dynamically
  useEffect(() => {
    if (user) {
      const fetchConnections = async () => {
        try {
          const response = await fetch(`${BACKEND_URL}/api/users/${user.pin}/conversations`);
          if (response.ok) {
            const data = await response.json();
            
            // Decrypt last messages for all connections in parallel
            const decryptedData = await Promise.all(data.map(conn => decryptLastMessage(conn)));
            
            // Merge connections, keeping any unreadCounts we have tracked in memory
            setConnections((prev) => {
              const merged = decryptedData.map((newConn) => {
                const existing = (prev || []).find((c) => c.conversationId === newConn.conversationId);
                return {
                  ...newConn,
                  unreadCount: existing ? (existing.unreadCount || 0) : (newConn.unreadCount || 0)
                };
              });
              sessionStorage.setItem('ghostping_connections', JSON.stringify(merged));
              return merged;
            });

            // Join socket rooms for all these conversations to listen to background messages
            if (socketRef.current) {
              data.forEach((conn) => {
                socketRef.current.emit('join_conversation', { conversationId: conn.conversationId });
              });
            }
          }
        } catch (err) {
          console.error('Error synchronizing conversations:', err);
        }
      };

      fetchConnections();

      // Poll as a fallback every 8 seconds to ensure lists stay synced across clients
      const interval = setInterval(fetchConnections, 8000);
      return () => clearInterval(interval);
    }
  }, [user]);

  // Generate QR Code URL local vector/raster representation
  useEffect(() => {
    if (user && user.pin) {
      const darkColor = 
        activeTheme === 'cyberpunk' ? '#ff007f' :
        activeTheme === 'midnight' ? '#00f0ff' :
        activeTheme === 'ocean' ? '#00d2ff' : '#10b981';

      QRCode.toDataURL(user.pin, {
        margin: 2,
        scale: 6,
        color: {
          dark: darkColor,
          light: '#111827' // match CSS var(--bg-panel)
        }
      })
        .then(url => setQrDataUrl(url))
        .catch(err => console.error('Error generating QR code:', err));
    }
  }, [user, activeTheme]);

  // Update browser tab title with unread notifications count
  useEffect(() => {
    const totalUnread = totalUnreadChats + totalUnreadGroups;
    if (totalUnread > 0) {
      document.title = `(${totalUnread}) GhostPing — Secure Ghost Chat`;
    } else {
      document.title = 'GhostPing — Secure Ghost Chat';
    }
  }, [totalUnreadChats, totalUnreadGroups]);

  // Sync activeChatRef on every activeChat state change (keeps socket listener accurate)
  useEffect(() => {
    activeChatRef.current = activeChat;
  }, [activeChat]);

  // ── WebRTC Media Stream Bindings ──────────────────────────────────────────
  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream, callState]);

  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream;
    }
  }, [remoteStream, callState]);

  // ── Audio Ringtone Synthesizer (Dynamic offline tones using Web Audio) ─────
  const playOutgoingRing = () => {
    try {
      stopRingSound();
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      ringAudioContextRef.current = ctx;

      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gainNode = ctx.createGain();

      osc1.frequency.value = 440;
      osc2.frequency.value = 480;
      gainNode.gain.setValueAtTime(0, ctx.currentTime);

      osc1.connect(gainNode);
      osc2.connect(gainNode);
      gainNode.connect(ctx.destination);

      osc1.start();
      osc2.start();

      ringOscillatorsRef.current = [osc1, osc2, gainNode];

      let time = ctx.currentTime;
      for (let i = 0; i < 20; i++) {
        gainNode.gain.setValueAtTime(0.08, time);
        gainNode.gain.setValueAtTime(0, time + 1.2);
        time += 3;
      }
    } catch (e) {
      console.warn('Audio Context error:', e);
    }
  };

  const playIncomingRing = () => {
    try {
      stopRingSound();
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      ringAudioContextRef.current = ctx;

      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gainNode = ctx.createGain();

      osc1.frequency.value = 550;
      osc2.frequency.value = 650;
      gainNode.gain.setValueAtTime(0, ctx.currentTime);

      osc1.connect(gainNode);
      osc2.connect(gainNode);
      gainNode.connect(ctx.destination);

      osc1.start();
      osc2.start();

      ringOscillatorsRef.current = [osc1, osc2, gainNode];

      let time = ctx.currentTime;
      for (let i = 0; i < 20; i++) {
        for (let w = 0; w < 15; w++) {
          osc1.frequency.setValueAtTime(550, time + w * 0.1);
          osc2.frequency.setValueAtTime(650, time + w * 0.1);
          osc1.frequency.setValueAtTime(600, time + w * 0.1 + 0.05);
          osc2.frequency.setValueAtTime(700, time + w * 0.1 + 0.05);
        }
        gainNode.gain.setValueAtTime(0.12, time);
        gainNode.gain.setValueAtTime(0, time + 1.5);
        time += 3.5;
      }
    } catch (e) {
      console.warn('Audio Context error:', e);
    }
  };

  const stopRingSound = () => {
    if (ringOscillatorsRef.current.length > 0) {
      ringOscillatorsRef.current.forEach(node => {
        try {
          node.disconnect();
          node.stop();
        } catch {}
      });
      ringOscillatorsRef.current = [];
    }
    if (ringAudioContextRef.current) {
      try {
        ringAudioContextRef.current.close();
      } catch {}
      ringAudioContextRef.current = null;
    }
  };

  // ── WebRTC Call Actions ──────────────────────────────────────────────────
  const setupPeerConnection = async (isCaller) => {
    try {
      const pc = new RTCPeerConnection({
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' }
        ]
      });
      peerConnectionRef.current = pc;

      pc.onicecandidate = (event) => {
        if (event.candidate && socketRef.current && callPartnerRef.current) {
          socketRef.current.emit('webrtc_signal', {
            targetPin: callPartnerRef.current.pin,
            senderPin: user.pin,
            signal: { candidate: event.candidate }
          });
        }
      };

      pc.ontrack = (event) => {
        console.log('[WebRTC] Received remote track:', event.streams[0]);
        if (event.streams && event.streams[0]) {
          setRemoteStream(event.streams[0]);
          remoteStreamRef.current = event.streams[0];
        }
      };

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          pc.addTrack(track, localStreamRef.current);
        });
      }

      if (isCaller) {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socketRef.current.emit('webrtc_signal', {
          targetPin: callPartnerRef.current.pin,
          senderPin: user.pin,
          signal: { sdp: pc.localDescription }
        });
      }
    } catch (e) {
      console.error('[WebRTC] Peer Connection error:', e);
    }
  };

  /* Format seconds into m:ss duration string */
  const formatCallDuration = (seconds) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  const cleanupCall = (logStatus = null) => {
    stopRingSound();

    // Log duration if this was an active call
    if (activeCallLogIdRef.current && callStartTimeRef.current) {
      const durationSecs = Math.round((Date.now() - callStartTimeRef.current) / 1000);
      const duration = durationSecs > 0 ? formatCallDuration(durationSecs) : null;
      setCallLog(prev => prev.map(c =>
        c.id === activeCallLogIdRef.current
          ? { ...c, status: logStatus || 'completed', duration }
          : c
      ));
    } else if (activeCallLogIdRef.current && logStatus) {
      setCallLog(prev => prev.map(c =>
        c.id === activeCallLogIdRef.current ? { ...c, status: logStatus } : c
      ));
    }
    callStartTimeRef.current = null;
    activeCallLogIdRef.current = null;

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        try { track.stop(); } catch (e) { console.error('[WebRTC] Error stopping track:', e); }
      });
      localStreamRef.current = null;
    }
    setLocalStream(null);
    remoteStreamRef.current = null;
    setRemoteStream(null);
    if (peerConnectionRef.current) {
      try { peerConnectionRef.current.close(); } catch (e) { console.error('[WebRTC] Error closing peer connection:', e); }
      peerConnectionRef.current = null;
    }
    setCallState('idle');
    setCallType('voice');
    setCallPartner(null);
    setIsMicMuted(false);
    setIsCamOff(false);
  };

  const handleStartCall = async (type) => {
    if (!activeChat || activeChat.type === 'group') return;
    const partner = activeChat.recipient;

    // Log the outgoing call immediately
    const callId = `call-${Date.now()}`;
    const newEntry = {
      id: callId,
      partnerName: partner.displayName,
      partnerPin: partner.pin,
      type,
      direction: 'outgoing',
      status: 'calling',
      startedAt: new Date().toISOString(),
      duration: null
    };
    setCallLog(prev => [...prev, newEntry]);
    activeCallLogIdRef.current = callId;

    try {
      const constraints = { audio: true, video: type === 'video' };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      setLocalStream(stream);
      localStreamRef.current = stream;
      setCallState('calling');
      setCallType(type);
      setCallPartner(partner);
      playOutgoingRing();
      socketRef.current.emit('call_user', {
        targetPin: partner.pin,
        callerPin: user.pin,
        callerName: user.displayName,
        type
      });
    } catch (err) {
      console.error('Failed to get media access for calling:', err);
      alert('Could not access microphone/camera. Call aborted.');
      // Mark this call as failed
      setCallLog(prev => prev.map(c => c.id === callId ? { ...c, status: 'missed' } : c));
      activeCallLogIdRef.current = null;
    }
  };

  const handleAcceptCall = async () => {
    stopRingSound();
    if (!callPartner) return;

    // Mark the incoming log entry as active and record start time
    callStartTimeRef.current = Date.now();
    if (activeCallLogIdRef.current) {
      setCallLog(prev => prev.map(c =>
        c.id === activeCallLogIdRef.current ? { ...c, status: 'active' } : c
      ));
    }

    try {
      const constraints = { audio: true, video: callType === 'video' };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      setLocalStream(stream);
      localStreamRef.current = stream;
      setCallState('active');
      socketRef.current.emit('call_response', {
        callerPin: callPartner.pin, calleePin: user.pin, accept: true
      });
      await setupPeerConnection(false);
    } catch (err) {
      console.error('Mic/Camera access denied:', err);
      alert('Could not access microphone/camera. Call declined.');
      socketRef.current.emit('call_response', {
        callerPin: callPartner.pin, calleePin: user.pin, accept: false, reason: 'declined'
      });
      cleanupCall('declined');
    }
  };

  const handleDeclineCall = () => {
    stopRingSound();
    if (callPartner && socketRef.current) {
      socketRef.current.emit('call_response', {
        callerPin: callPartner.pin, calleePin: user.pin, accept: false, reason: 'declined'
      });
    }
    cleanupCall('declined');
  };

  const handleHangup = () => {
    stopRingSound();
    if (callPartner && socketRef.current) {
      socketRef.current.emit('hangup', { targetPin: callPartner.pin, senderPin: user.pin });
    }
    cleanupCall('completed');
  };

  const handleToggleMic = () => {
    if (localStreamRef.current) {
      const audioTracks = localStreamRef.current.getAudioTracks();
      if (audioTracks.length > 0) {
        const nextMuted = !isMicMuted;
        audioTracks[0].enabled = !nextMuted;
        setIsMicMuted(nextMuted);
      }
    }
  };

  const handleToggleCam = () => {
    if (localStreamRef.current) {
      const videoTracks = localStreamRef.current.getVideoTracks();
      if (videoTracks.length > 0) {
        const nextCamOff = !isCamOff;
        videoTracks[0].enabled = !nextCamOff;
        setIsCamOff(nextCamOff);
      }
    }
  };

  // Set up WebSocket Connection on successful login
  useEffect(() => {
    if (user) {
      socketRef.current = io(BACKEND_URL);

      // Register this socket session to the user PIN
      socketRef.current.emit('register_session', { pin: user.pin });

      // ── WebRTC Calling Listeners ─────────────────────────────────────────
      socketRef.current.on('incoming_call', ({ callerPin, callerName, type }) => {
        if (callStateRef.current !== 'idle') {
          socketRef.current.emit('call_response', {
            callerPin, calleePin: user.pin, accept: false, reason: 'busy'
          });
          return;
        }
        // Log incoming call as 'ringing' (will update to missed/declined/completed)
        const callId = `call-${Date.now()}`;
        const newEntry = {
          id: callId,
          partnerName: callerName,
          partnerPin: callerPin,
          type,
          direction: 'incoming',
          status: 'ringing',
          startedAt: new Date().toISOString(),
          duration: null
        };
        setCallLog(prev => [...prev, newEntry]);
        activeCallLogIdRef.current = callId;

        setCallState('ringing');
        setCallType(type);
        setCallPartner({ pin: callerPin, displayName: callerName });
        playIncomingRing();
      });

      socketRef.current.on('call_response_received', async ({ calleePin, accept, reason }) => {
        if (callStateRef.current !== 'calling') return;
        if (accept) {
          stopRingSound();
          setCallState('active');
          callStartTimeRef.current = Date.now();
          // Update log entry to active
          setCallLog(prev => prev.map(c =>
            c.id === activeCallLogIdRef.current ? { ...c, status: 'active' } : c
          ));
          await setupPeerConnection(true);
        } else {
          stopRingSound();
          const status = reason === 'busy' ? 'missed' : 'declined';
          setCallLog(prev => prev.map(c =>
            c.id === activeCallLogIdRef.current ? { ...c, status } : c
          ));
          activeCallLogIdRef.current = null;
          alert(reason === 'busy'
            ? `${callPartnerRef.current?.displayName || 'Partner'} is busy in another call.`
            : `${callPartnerRef.current?.displayName || 'Partner'} declined the call.`
          );
          cleanupCall();
        }
      });

      socketRef.current.on('webrtc_signal_received', async ({ senderPin, signal }) => {
        if (callStateRef.current !== 'active' && callStateRef.current !== 'calling') return;
        try {
          const pc = peerConnectionRef.current;
          if (!pc) return;

          if (signal.sdp) {
            await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
            if (signal.sdp.type === 'offer') {
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              socketRef.current.emit('webrtc_signal', {
                targetPin: senderPin,
                senderPin: user.pin,
                signal: { sdp: pc.localDescription }
              });
            }
          } else if (signal.candidate) {
            await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
          }
        } catch (e) {
          console.error('[WebRTC] Signal handling error:', e);
        }
      });

      socketRef.current.on('hangup_received', () => {
        cleanupCall();
      });

      // Listen for real-time incoming messages (decrypt if E2EE)
      socketRef.current.on('receive_message', async (msg) => {
        const currentActive = activeChatRef.current;

        // Decrypt the message for display (E2EE/Group)
        let decryptedMsg = msg;
        if (msg.encrypted && msg.iv) {
          // Find the connection for this message to get conversation type and participant details
          const targetConn = (connectionsRef.current || []).find(c => c.conversationId === msg.conversationId);
          if (targetConn) {
            if (targetConn.type === 'personal') {
              const otherPin = targetConn.recipient.pin;
              decryptedMsg = await tryDecryptMsg(msg, otherPin);
            } else if (targetConn.type === 'group') {
              const groupKey = await getGroupKey(msg.conversationId);
              if (groupKey) {
                try {
                  const plaintext = await decryptWithGroupKey(msg.text, msg.iv, groupKey);
                  decryptedMsg = { ...msg, text: plaintext, decrypted: true };
                } catch {
                  decryptedMsg = { ...msg, text: '🔒 [Cannot decrypt]', decrypted: true };
                }
              } else {
                decryptedMsg = { ...msg, text: '🔒 [Key unavailable]', decrypted: true };
              }
            }
          } else {
            // Fallback if targetConn not in connections yet
            if (msg.senderPin !== user.pin) {
              decryptedMsg = await tryDecryptMsg(msg, msg.senderPin);
            }
          }
        }

        // Only append message if it belongs to the current conversation
        if (currentActive && msg.conversationId === currentActive.conversationId) {
          setMessages((prev) => [...prev, decryptedMsg]);
        }

        // Update lastMessage property and unreadCount atomically using the decrypted text
        setConnections((prev) => {
          const updated = (prev || []).map((conn) => {
            if (conn.conversationId === msg.conversationId) {
              const isCurrentActive = currentActive && msg.conversationId === currentActive.conversationId;
              const currentUnread = conn.unreadCount || 0;
              return {
                ...conn,
                unreadCount: isCurrentActive ? 0 : currentUnread + 1,
                lastMessage: decryptedMsg
              };
            }
            return conn;
          });
          sessionStorage.setItem('ghostping_connections', JSON.stringify(updated));
          return updated;
        });
      });

      // Listen for real-time connection pushes from partners
      socketRef.current.on('new_connection', async (conn) => {
        const decryptedConn = await decryptLastMessage(conn);
        setConnections((prev) => {
          if ((prev || []).some((c) => c.conversationId === decryptedConn.conversationId)) return prev;
          socketRef.current.emit('join_conversation', { conversationId: decryptedConn.conversationId });
          const updated = [decryptedConn, ...(prev || [])];
          sessionStorage.setItem('ghostping_connections', JSON.stringify(updated));
          return updated;
        });
      });

      // ── Group E2EE: provide group key to new joiners ────────────────────────
      socketRef.current.on('group_key_needed', async ({ conversationId, requestorPin, requestorPublicKey }) => {
        // Only respond if we have the group key
        const myGroupKey = await getGroupKey(conversationId);
        if (!myGroupKey || !myPrivateKeyRef.current) return;
        try {
          const reqPubKey = await importPublicKey(requestorPublicKey);
          const envelope = await encryptGroupKeyFor(myGroupKey, myPrivateKeyRef.current, reqPubKey, user.pin);
          await fetch(`${BACKEND_URL}/api/groups/${conversationId}/set-member-key`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ memberPin: requestorPin, keyEnvelope: envelope })
          });
          // Notify the room so the new joiner can fetch their key
          socketRef.current.emit('broadcast_group_key_provided', { conversationId });
          console.log(`[GhostPing E2EE] Provided group key to ${requestorPin}`);
        } catch (e) {
          console.error('[GhostPing E2EE] Failed to provide group key:', e);
        }
      });

      // ── Group E2EE: new joiner receives their key and re-decrypts messages ──
      socketRef.current.on('group_key_provided', async ({ conversationId }) => {
        delete groupKeyCacheRef.current[conversationId]; // clear stale cache
        const currentActive = activeChatRef.current;
        if (currentActive && currentActive.conversationId === conversationId && currentActive.type === 'group') {
          // Re-fetch and decrypt message history now that key is available
          try {
            const resp = await fetch(`${BACKEND_URL}/api/messages/${conversationId}`);
            if (resp.ok) {
              const history = await resp.json();
              const gKey = await getGroupKey(conversationId);
              if (gKey) {
                const decrypted = await Promise.all(history.map(async (msg) => {
                  if (!msg.encrypted || !msg.iv) return msg;
                  try {
                    const pt = await decryptWithGroupKey(msg.text, msg.iv, gKey);
                    return { ...msg, text: pt };
                  } catch { return { ...msg, text: '🔒 [Cannot decrypt]' }; }
                }));
                setMessages(decrypted);
              }
            }
          } catch (e) {
            console.error('[GhostPing E2EE] Error re-decrypting after group key received:', e);
          }
        }
      });

      return () => { if (socketRef.current) socketRef.current.disconnect(); };
    }
  }, [user]);

  // Smooth scroll message container when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Handle Account Registration
  const handleRegister = async (e) => {
    e.preventDefault();
    if (!displayName.trim()) return;

    setLoading(true);
    try {
      const response = await fetch(`${BACKEND_URL}/api/users/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName })
      });
      const data = await response.json();

      if (response.ok) {
        // Generate key pair and upload public key first
        await initE2EE(data.user.pin);
        setUser(data.user);
        setTempDisplayName(data.user.displayName);
        sessionStorage.setItem('ghostping_user', JSON.stringify(data.user));
      } else {
        alert(data.error || 'Registration failed');
      }
    } catch (err) {
      console.error(err);
      alert('Cannot connect to backend server. Make sure server is running on port 5000.');
    } finally {
      setLoading(false);
    }
  };

  // Handle Account Recovery via Mnemonic
  const handleRecover = async (e) => {
    e.preventDefault();
    if (!recoveryInput.trim()) return;

    setLoading(true);
    try {
      const response = await fetch(`${BACKEND_URL}/api/users/recover`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mnemonic: recoveryInput })
      });
      const data = await response.json();

      if (response.ok) {
        // Load or generate key pair for recovered account first
        await initE2EE(data.user.pin);
        setUser(data.user);
        setTempDisplayName(data.user.displayName);
        sessionStorage.setItem('ghostping_user', JSON.stringify(data.user));
        setIsRecovering(false);
        setRecoveryInput('');
      } else {
        alert(data.error || 'Recovery failed. Mnemonic is invalid.');
      }
    } catch (err) {
      console.error(err);
      alert('Server error during recovery process.');
    } finally {
      setLoading(false);
    }
  };

  // Update profile display name
  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    if (!tempDisplayName.trim()) return;

    setLoading(true);
    setProfileMsg('');
    try {
      const response = await fetch(`${BACKEND_URL}/api/users/${user.pin}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName: tempDisplayName })
      });
      const data = await response.json();

      if (response.ok) {
        setUser(data.user);
        sessionStorage.setItem('ghostping_user', JSON.stringify(data.user));
        setProfileMsg('✅ Profile updated successfully!');
        setTimeout(() => setProfileMsg(''), 3000);
      } else {
        setProfileMsg(`❌ Error: ${data.error || 'Failed to update'}`);
      }
    } catch (err) {
      console.error(err);
      setProfileMsg('❌ Server error updating display name.');
    } finally {
      setLoading(false);
    }
  };

  // Connect to another User by their PIN (Connections Tab)
  const handleConnect = async (e) => {
    e.preventDefault();
    if (!recipientPinInput.trim()) return;

    const pinFormatted = recipientPinInput.trim().toUpperCase();
    
    // Guard: Prevent duplicate connections
    const alreadyConnected = (connections || []).find((c) => c.recipient.pin === pinFormatted && c.type === 'personal');
    if (alreadyConnected) {
      openConversation(alreadyConnected);
      setRecipientPinInput('');
      return;
    }

    try {
      const response = await fetch(`${BACKEND_URL}/api/users/connect`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ senderPin: user.pin, recipientPin: pinFormatted })
      });
      const data = await response.json();

      if (response.ok) {
        const newConnection = {
          conversationId: data.conversationId,
          type: 'personal',
          recipient: data.recipient
        };

        const updatedConnections = [newConnection, ...(connections || [])];
        setConnections(updatedConnections);
        sessionStorage.setItem('ghostping_connections', JSON.stringify(updatedConnections));

        // Connect WebSocket to new room
        if (socketRef.current) {
          socketRef.current.emit('join_conversation', { conversationId: data.conversationId });
        }

        openConversation(newConnection);
        setRecipientPinInput('');
      } else {
        alert(data.error || 'Connection failed');
      }
    } catch (err) {
      console.error(err);
      alert('Error establishing conversation');
    }
  };

  // Handle scanned connection PIN
  const handleScannedPin = async (scannedText) => {
    if (!scannedText) return;

    // Clean up and stop camera
    stopScanning();

    const pinFormatted = scannedText.trim().toUpperCase();

    // Verify correct XXXX-XXXX pattern
    const pinRegex = /^[A-Z2-9]{4}-[A-Z2-9]{4}$/;
    if (!pinRegex.test(pinFormatted)) {
      alert(`Invalid QR code PIN format: "${scannedText}". Expected a connection PIN like ABCD-EFGH.`);
      return;
    }

    if (pinFormatted === user.pin) {
      alert("You cannot connect with your own PIN.");
      return;
    }

    const alreadyConnected = (connections || []).find((c) => c.recipient.pin === pinFormatted && c.type === 'personal');
    if (alreadyConnected) {
      openConversation(alreadyConnected);
      return;
    }

    try {
      const response = await fetch(`${BACKEND_URL}/api/users/connect`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ senderPin: user.pin, recipientPin: pinFormatted })
      });
      const data = await response.json();

      if (response.ok) {
        const newConnection = {
          conversationId: data.conversationId,
          type: 'personal',
          recipient: data.recipient
        };

        const updated = [newConnection, ...(connections || [])];
        setConnections(updated);
        sessionStorage.setItem('ghostping_connections', JSON.stringify(updated));

        if (socketRef.current) {
          socketRef.current.emit('join_conversation', { conversationId: data.conversationId });
        }

        openConversation(newConnection);
      } else {
        alert(data.error || 'Connection failed');
      }
    } catch (err) {
      console.error(err);
      alert('Error establishing conversation with scanned PIN');
    }
  };

  // Terminate scan session and release camera
  const stopScanning = () => {
    if (scannerRef.current) {
      if (scannerRef.current.isScanning) {
        scannerRef.current.stop().then(() => {
          scannerRef.current = null;
          setShowScanner(false);
        }).catch(err => {
          console.error("Failed to stop scanner stream cleanly:", err);
          setShowScanner(false);
        });
      } else {
        setShowScanner(false);
      }
    } else {
      setShowScanner(false);
    }
  };

  // QR Camera Scanner lifecycle
  const handleScannedPinRef = useRef(null);
  handleScannedPinRef.current = handleScannedPin;

  useEffect(() => {
    let html5QrCode = null;

    if (showScanner) {
      const timer = setTimeout(() => {
        try {
          html5QrCode = new Html5Qrcode("qr-scanner-view");
          scannerRef.current = html5QrCode;

          html5QrCode.start(
            { facingMode: "environment" },
            {
              fps: 10,
              qrbox: { width: 220, height: 220 }
            },
            (qrCodeMessage) => {
              if (handleScannedPinRef.current) {
                handleScannedPinRef.current(qrCodeMessage);
              }
            },
            () => {
              // Fail silently on frame parse failures (very common during stream startup)
            }
          ).catch((err) => {
            console.error("Error starting camera QR scanner:", err);
            alert("Could not start camera scanner. Make sure camera permissions are granted.");
            setShowScanner(false);
          });
        } catch (e) {
          console.error("Failed to initialize scanner component:", e);
        }
      }, 300);

      return () => {
        clearTimeout(timer);
        if (html5QrCode) {
          if (html5QrCode.isScanning) {
            html5QrCode.stop().then(() => {
              console.log("Scanner stream terminated.");
            }).catch(err => {
              console.error("Error stopping scanner stream:", err);
            });
          }
        }
      };
    }
  }, [showScanner]);

  // Create new Group Chat and initialize E2EE group key
  const handleCreateGroup = async (e) => {
    e.preventDefault();
    if (!newGroupName.trim()) return;

    try {
      const response = await fetch(`${BACKEND_URL}/api/groups/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ groupName: newGroupName, creatorPin: user.pin })
      });
      const data = await response.json();

      if (response.ok) {
        const newConnection = {
          conversationId: data.conversationId,
          type: 'group',
          recipient: data.recipient
        };

        const updatedConnections = [newConnection, ...(connections || [])];
        setConnections(updatedConnections);
        sessionStorage.setItem('ghostping_connections', JSON.stringify(updatedConnections));

        if (socketRef.current) {
          socketRef.current.emit('join_conversation', { conversationId: data.conversationId });
        }

        // Generate group key and store it encrypted for self
        if (myPrivateKeyRef.current) {
          try {
            const myPubKeyResp = await fetch(`${BACKEND_URL}/api/users/${user.pin}/public-key`);
            const myPubKeyData = await myPubKeyResp.json();
            if (myPubKeyData.publicKey) {
              const myPublicKey = await importPublicKey(myPubKeyData.publicKey);
              const groupKey    = await generateGroupKey();
              const envelope    = await encryptGroupKeyForSelf(groupKey, myPublicKey);
              await fetch(`${BACKEND_URL}/api/groups/${data.conversationId}/set-member-key`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ memberPin: user.pin, keyEnvelope: envelope })
              });
              // Cache the key in memory so first messages encrypt immediately
              groupKeyCacheRef.current[data.conversationId] = groupKey;
              console.log('[GhostPing E2EE] Group key generated and stored for creator.');
            }
          } catch (e) {
            console.error('[GhostPing E2EE] Failed to initialize group key:', e);
          }
        }

        setShowCreateGroup(false);
        setNewGroupName('');
        openConversation(newConnection);
      } else {
        alert(data.error || 'Failed to create group');
      }
    } catch (err) {
      console.error(err);
      alert('Error creating group chat');
    }
  };

  // Join group chat by entering group PIN and request group key via socket
  const handleJoinGroup = async (e) => {
    e.preventDefault();
    if (!joinGroupPin.trim()) return;

    try {
      const response = await fetch(`${BACKEND_URL}/api/groups/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ groupPin: joinGroupPin, userPin: user.pin })
      });
      const data = await response.json();

      if (response.ok) {
        const newConnection = {
          conversationId: data.conversationId,
          type: 'group',
          recipient: data.recipient
        };

        setConnections((prev) => {
          if ((prev || []).some((c) => c.conversationId === data.conversationId)) return prev;
          const updated = [newConnection, ...(prev || [])];
          sessionStorage.setItem('ghostping_connections', JSON.stringify(updated));
          return updated;
        });

        if (socketRef.current) {
          socketRef.current.emit('join_conversation', { conversationId: data.conversationId });
        }

        // Request group key from existing online members
        if (myPrivateKeyRef.current && socketRef.current) {
          try {
            const myPubKeyResp = await fetch(`${BACKEND_URL}/api/users/${user.pin}/public-key`);
            const myPubKeyData = await myPubKeyResp.json();
            if (myPubKeyData.publicKey) {
              socketRef.current.emit('request_group_key', {
                conversationId: data.conversationId,
                requestorPin: user.pin,
                requestorPublicKey: myPubKeyData.publicKey
              });
              console.log('[GhostPing E2EE] Requested group key from existing members.');
            }
          } catch (e) {
            console.error('[GhostPing E2EE] Failed to request group key:', e);
          }
        }

        setShowJoinGroup(false);
        setJoinGroupPin('');
        openConversation(newConnection);
      } else {
        alert(data.error || 'Failed to join group. Check the PIN.');
      }
    } catch (err) {
      console.error(err);
      alert('Error joining group chat');
    }
  };

  // Open Chat and Fetch + decrypt message history from Database
  const openConversation = async (conn) => {
    setActiveChat(conn);

    setConnections((prev) => {
      const updated = (prev || []).map((c) => {
        if (c.conversationId === conn.conversationId) return { ...c, unreadCount: 0 };
        return c;
      });
      sessionStorage.setItem('ghostping_connections', JSON.stringify(updated));
      return updated;
    });

    try {
      const response = await fetch(`${BACKEND_URL}/api/messages/${conn.conversationId}`);
      if (response.ok) {
        const history = await response.json();

        if (conn.type === 'personal' && myPrivateKeyRef.current) {
          // Decrypt personal 1-on-1 messages
          const otherPin = conn.recipient.pin;
          const decrypted = await Promise.all(
            history.map((msg) => {
              const theirPin = msg.senderPin === user.pin ? otherPin : msg.senderPin;
              return tryDecryptMsg(msg, theirPin);
            })
          );
          setMessages(decrypted);
        } else if (conn.type === 'group') {
          // Decrypt group messages using the group symmetric key
          const groupKey = await getGroupKey(conn.conversationId);
          if (groupKey) {
            const decrypted = await Promise.all(
              history.map(async (msg) => {
                if (!msg.encrypted || !msg.iv) return msg; // legacy plaintext
                try {
                  const pt = await decryptWithGroupKey(msg.text, msg.iv, groupKey);
                  return { ...msg, text: pt };
                } catch { return { ...msg, text: '🔒 [Cannot decrypt]' }; }
              })
            );
            setMessages(decrypted);
          } else {
            // No key yet — show as-is; will re-decrypt when group_key_provided fires
            setMessages(history);
          }
        } else {
          setMessages(history);
        }
      }
    } catch (err) {
      console.error('Error loading message history:', err);
    }
  };

  // Transmit and encrypt socket message (personal = ECDH, group = group key)
  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!messageText.trim() || !activeChat) return;

    const plaintext = messageText.trim();
    setMessageText('');

    if (myPrivateKeyRef.current) {
      try {
        if (activeChat.type === 'personal') {
          // ECDH-based 1-on-1 encryption
          const theirPubKey = await getOrFetchPublicKey(activeChat.recipient.pin);
          if (theirPubKey) {
            const sharedKey = await deriveSharedKey(myPrivateKeyRef.current, theirPubKey);
            const { encryptedText, iv } = await encryptMessage(plaintext, sharedKey);
            socketRef.current.emit('send_message', {
              conversationId: activeChat.conversationId,
              senderPin: user.pin,
              text: encryptedText, iv, encrypted: true
            });
            return;
          }
        } else if (activeChat.type === 'group') {
          // Group symmetric key encryption
          const groupKey = await getGroupKey(activeChat.conversationId);
          if (groupKey) {
            const { encryptedText, iv } = await encryptWithGroupKey(plaintext, groupKey);
            socketRef.current.emit('send_message', {
              conversationId: activeChat.conversationId,
              senderPin: user.pin,
              text: encryptedText, iv, encrypted: true
            });
            return;
          }
        }
      } catch (e) {
        console.error('[GhostPing E2EE] Encryption failed, falling back to plaintext:', e);
      }
    }

    // Fallback: plaintext (no key available)
    socketRef.current.emit('send_message', {
      conversationId: activeChat.conversationId,
      senderPin: user.pin,
      text: plaintext
    });
  };

  // Copy PIN helper
  const copyToClipboard = () => {
    navigator.clipboard.writeText(user.pin);
    setCopyStatus('Copied!');
    setTimeout(() => setCopyStatus('Copy PIN'), 2000);
  };

  // Copy Passphrase helper
  const copyMnemonicToClipboard = () => {
    if (user && user.recoveryMnemonic) {
      navigator.clipboard.writeText(user.recoveryMnemonic);
      setMnemonicCopyStatus('Copied!');
      setTimeout(() => setMnemonicCopyStatus('Copy Phrase'), 2000);
    }
  };

  // Logging out resets state locally (session only — data stays in DB)
  const handleLogout = () => {
    if (window.confirm('Logging out will clear this session. Ensure you have backed up your 12-word recovery passphrase to log back in.')) {
      sessionStorage.clear();
      setUser(null);
      setConnections([]);
      setActiveChat(null);
      setMessages([]);
      setCurrentTab('chats');
    }
  };

  // Open the delete account modal
  const handleDeleteAccount = () => {
    setDeleteConfirmText('');
    setShowDeleteModal(true);
  };

  // Permanently delete account and ALL data from MongoDB (called from modal)
  const handleConfirmDeleteAccount = async () => {
    if (deleteConfirmText !== 'DELETE') return;

    setDeleteLoading(true);
    try {
      const response = await fetch(`${BACKEND_URL}/api/users/${user.pin}/delete-account`, {
        method: 'DELETE'
      });
      const data = await response.json();

      if (response.ok) {
        setShowDeleteModal(false);
        sessionStorage.clear();
        localStorage.removeItem('ghostping_theme');
        if (user?.pin) removePrivateKey(user.pin);
        setUser(null);
        setConnections([]);
        setActiveChat(null);
        setMessages([]);
        setCurrentTab('chats');
        myPrivateKeyRef.current = null;
        publicKeyCacheRef.current = {};
        groupKeyCacheRef.current = {};
      } else {
        setDeleteLoading(false);
        setShowDeleteModal(false);
        // Show error inline — no alert needed since modal is visible
        console.error('Deletion failed:', data.error);
      }
    } catch (err) {
      console.error('Account deletion error:', err);
      setDeleteLoading(false);
    }
  };

  /* Helper to format relative time snippet */
  const formatTime = (isoString) => {
    if (!isoString) return '';
    const date = new Date(isoString);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  /* Helper to slice last message texts */
  const formatLastMsg = (lastMsg) => {
    if (!lastMsg) return 'No messages yet';
    if (lastMsg.encrypted && !lastMsg.decrypted) return '🔒 Encrypted message';
    
    const text = lastMsg.text;
    const isMe = lastMsg.senderPin === user.pin;
    
    if (lastMsg.senderPin === 'system') return text;
    
    const prefix = isMe ? 'You: ' : (lastMsg.senderName ? `${lastMsg.senderName}: ` : '');
    const full = `${prefix}${text}`;
    return full.length > 30 ? full.slice(0, 27) + '...' : full;
  };

  /* Tab View Rendering Router (Renders inside Left Sidebar List) */
  const renderTabContent = () => {
    switch (currentTab) {
      case 'chats':
        const personalChats = (connections || []).filter((c) => c.type === 'personal');
        return (
          <div className="tab-view-container">
            <div className="tab-view-header">
              <h3>Direct Chats</h3>
              <p>End-to-end direct anonymous conversations</p>
            </div>
            <div className="conversations-list">
              {personalChats.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-icon">💬</div>
                  <h4>No Active Chats</h4>
                  <p>Exchange identity PINs in the Connections tab to start a secure 1-on-1 chat.</p>
                </div>
              ) : (
                personalChats.map((conn) => {
                  const isActive = activeChat && activeChat.conversationId === conn.conversationId;
                  return (
                    <div
                      key={conn.conversationId}
                      className={`conversation-card ${isActive ? 'active' : ''}`}
                      onClick={() => openConversation(conn)}
                    >
                      <span className="avatar-circle">{conn.recipient.displayName[0].toUpperCase()}</span>
                      <div className="card-info">
                        <div className="card-top-row">
                          <span className="card-name">{conn.recipient.displayName}</span>
                          <span className="card-time">{formatTime(conn.lastMessage?.timestamp)}</span>
                        </div>
                        <div className="card-bottom-row">
                          <span className="card-snippet">{formatLastMsg(conn.lastMessage)}</span>
                          {conn.unreadCount > 0 && (
                            <span className="unread-badge-card">{conn.unreadCount}</span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        );

      case 'groups':
        const groupChats = (connections || []).filter((c) => c.type === 'group');
        return (
          <div className="tab-view-container">
            <div className="tab-view-header">
              <h3>Group Chats</h3>
              <p>Rooms for collaboration via shareable Group PINs</p>
              <div className="groups-action-bar">
                <button className="btn-group-action" onClick={() => setShowCreateGroup(true)}>
                  Create Group
                </button>
                <button className="btn-group-action outline" onClick={() => setShowJoinGroup(true)}>
                  Join Group
                </button>
              </div>
            </div>

            <div className="conversations-list">
              {groupChats.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-icon">👥</div>
                  <h4>No Active Groups</h4>
                  <p>Create a group to generate a new PIN, or join a group by entering a shared PIN.</p>
                </div>
              ) : (
                groupChats.map((conn) => {
                  const isActive = activeChat && activeChat.conversationId === conn.conversationId;
                  return (
                    <div
                      key={conn.conversationId}
                      className={`conversation-card ${isActive ? 'active' : ''}`}
                      onClick={() => openConversation(conn)}
                    >
                      <span className="avatar-circle group">#</span>
                      <div className="card-info">
                        <div className="card-top-row">
                          <span className="card-name">{conn.recipient.displayName}</span>
                          <span className="card-time">{formatTime(conn.lastMessage?.timestamp)}</span>
                        </div>
                        <div className="card-bottom-row">
                          <span className="card-snippet">{formatLastMsg(conn.lastMessage)}</span>
                          {conn.unreadCount > 0 && (
                            <span className="unread-badge-card">{conn.unreadCount}</span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        );

      case 'connections':
        return (
          <div className="tab-view-container">
            <div className="tab-view-header">
              <h3>Connections</h3>
              <p>Identify yourself and connect to others securely</p>
            </div>

            {/* Current User PIN Display Card */}
            <div className="profile-identity-card">
              <span className="card-label">Your Unique Identity PIN</span>
              <div className="identity-pin-display">
                <h2>{user.pin}</h2>
                <button onClick={copyToClipboard} className="btn-action-pin">
                  {copyStatus}
                </button>
              </div>

              {/* Vector-based QR Code Generator */}
              {qrDataUrl && (
                <div className="qr-code-section">
                  <div className="qr-container">
                    <img src={qrDataUrl} alt="Your Connection QR Code" />
                  </div>
                  <p>Let other users scan this QR code to get your PIN instantly.</p>
                </div>
              )}
            </div>

            {/* Start New Connection Form */}
            <div className="form-panel-card">
              <h4>Connect to Friend</h4>
              <p>Input your opponent's PIN below to establish a new chat route.</p>
              <form onSubmit={handleConnect} className="connect-tab-form">
                <input
                  type="text"
                  placeholder="Enter PIN (e.g. ABCD-EFGH)"
                  value={recipientPinInput}
                  onChange={(e) => setRecipientPinInput(e.target.value)}
                  required
                />
                <button type="submit" className="btn-tab-submit">
                  Establish Route
                </button>
              </form>
              <div className="or-divider"><span>OR</span></div>
              <button type="button" className="btn-scan-qr" onClick={() => setShowScanner(true)}>
                <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" style={{ marginRight: '8px', verticalAlign: 'middle' }}>
                  <path d="M4 4h6v6H4V4zm2 2v2h2V6H6zm0 12h2v2H6v-2zM4 14h6v6H4v-6zm2 2v2h2v-2H6zm14-12v6h-6V4h6zm-2 2h-2v2h2V6zm-2 10h2v2h-2v-2zm2 2h2v2h-2v-2zm-2-4h2v2h-2v-2zm4 0h2v2h-2v-2zm-2 2h2v2h-2v-2zM14 14h6v2h-6v-2zm0 6h2v2h-2v-2zm4 0h2v2h-2v-2z"/>
                </svg>
                Scan Partner QR Code
              </button>
            </div>
          </div>
        );

      case 'settings':
        return (
          <div className="tab-view-container">
            <div className="tab-view-header">
              <h3>Settings</h3>
              <p>Manage display identity, themes and credentials</p>
            </div>

            {/* Profile configuration */}
            <div className="form-panel-card">
              <h4>Profile Settings</h4>
              <form onSubmit={handleUpdateProfile} className="settings-form">
                <div className="input-with-button">
                  <input
                    type="text"
                    placeholder="Display Name"
                    value={tempDisplayName}
                    onChange={(e) => setTempDisplayName(e.target.value)}
                    required
                  />
                  <button type="submit" className="btn-settings-save" disabled={loading}>
                    Update
                  </button>
                </div>
                {profileMsg && <p className="settings-status-msg">{profileMsg}</p>}
              </form>
            </div>

            {/* Theme selector */}
            <div className="form-panel-card">
              <h4>Theme Customization</h4>
              <div className="theme-grid">
                <button
                  className={`theme-btn theme-emerald ${activeTheme === 'emerald' ? 'active' : ''}`}
                  onClick={() => handleThemeChange('emerald')}
                >
                  <span className="dot" style={{ backgroundColor: '#10b981' }}></span>
                  Emerald
                </button>
                <button
                  className={`theme-btn theme-cyberpunk ${activeTheme === 'cyberpunk' ? 'active' : ''}`}
                  onClick={() => handleThemeChange('cyberpunk')}
                >
                  <span className="dot" style={{ backgroundColor: '#ff007f' }}></span>
                  Cyberpunk
                </button>
                <button
                  className={`theme-btn theme-midnight ${activeTheme === 'midnight' ? 'active' : ''}`}
                  onClick={() => handleThemeChange('midnight')}
                >
                  <span className="dot" style={{ backgroundColor: '#00f0ff' }}></span>
                  Midnight
                </button>
                <button
                  className={`theme-btn theme-ocean ${activeTheme === 'ocean' ? 'active' : ''}`}
                  onClick={() => handleThemeChange('ocean')}
                >
                  <span className="dot" style={{ backgroundColor: '#00d2ff' }}></span>
                  Slate Ocean
                </button>
              </div>
            </div>

            {/* Account Backup Section */}
            <div className="form-panel-card warning">
              <h4>Backup Passphrase</h4>
              <div className="mnemonic-box">
                <p className="mnemonic-words">{user.recoveryMnemonic}</p>
                <button onClick={copyMnemonicToClipboard} className="btn-copy-mnemonic">
                  {mnemonicCopyStatus}
                </button>
              </div>
            </div>

            {/* Reset session only — data stays in DB */}
            <div className="form-panel-card danger">
              <h4>Reset Local Client</h4>
              <p>Clears your login session from this browser only. Your account and all messages remain safely stored in the cloud. Use your recovery passphrase to sign back in.</p>
              <button onClick={handleLogout} className="btn-logout-tab">
                Wipe Session
              </button>
            </div>

            {/* Full permanent account + data deletion */}
            <div className="form-panel-card delete-account-card">
              <div className="delete-account-header">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
                  <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z"/>
                </svg>
                <h4>Delete Account &amp; All Data</h4>
              </div>
              <p>Permanently removes your account, identity PIN, all messages, and all conversations from the database. <strong>This cannot be undone.</strong> You will not be able to recover this account.</p>
              <button onClick={handleDeleteAccount} className="btn-delete-account">
                🗑️ Permanently Delete Everything
              </button>
            </div>
          </div>
        );

      case 'calls':
        return (
          <div className="tab-view-container">
            <div className="tab-view-header">
              <h3>Calls</h3>
              <p>Voice & video call history with your contacts</p>
            </div>
            <div className="calls-list">
              {callLog.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-icon">
                    <svg viewBox="0 0 24 24" width="40" height="40" fill="currentColor" opacity="0.4">
                      <path d="M20.01 15.38c-1.23 0-2.42-.2-3.53-.56-.35-.12-.74-.03-1.01.24l-2.2 2.2c-2.83-1.44-5.15-3.75-6.59-6.59l2.2-2.21c.28-.26.36-.65.25-1C8.7 6.45 8.5 5.25 8.5 4c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1 0 9.39 7.61 17 17 17 .55 0 1-.45 1-1v-3.58c0-.56-.45-1.04-1-.99z"/>
                    </svg>
                  </div>
                  <h4>No Call History</h4>
                  <p>Start a voice or video call from any direct chat to see it here.</p>
                </div>
              ) : (
                callLog.slice().reverse().map((call) => (
                  <div key={call.id} className="call-log-card">
                    <div className="call-log-avatar">
                      <span className="avatar-circle">{call.partnerName[0].toUpperCase()}</span>
                      <span className={`call-direction-icon ${call.direction}`}>
                        {call.direction === 'incoming' ? (
                          <svg viewBox="0 0 24 24" width="11" height="11" fill="currentColor">
                            <path d="M20 5.41L18.59 4 7 15.59V9H5v10h10v-2H8.41z"/>
                          </svg>
                        ) : (
                          <svg viewBox="0 0 24 24" width="11" height="11" fill="currentColor">
                            <path d="M4 18.59L5.41 20 17 8.41V15h2V5H9v2h6.59z"/>
                          </svg>
                        )}
                      </span>
                    </div>
                    <div className="call-log-info">
                      <div className="call-log-top">
                        <span className="call-log-name">{call.partnerName}</span>
                        <span className="call-log-time">{new Date(call.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      </div>
                      <div className="call-log-bottom">
                        <span className={`call-log-status ${call.status}`}>
                          {call.type === 'video' ? '📹' : '📞'} {call.status === 'missed' ? 'Missed' : call.status === 'declined' ? 'Declined' : call.direction === 'incoming' ? 'Incoming' : 'Outgoing'}
                          {call.duration ? ` · ${call.duration}` : ''}
                        </span>
                        <span className="call-log-date">{new Date(call.startedAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}</span>
                      </div>
                    </div>
                    <button
                      className="call-log-callback"
                      title={`Call ${call.partnerName} back`}
                      onClick={() => {
                        const conn = connections.find(c => c.recipient?.pin === call.partnerPin);
                        if (conn) {
                          openConversation(conn);
                          setTimeout(() => handleStartCall(call.type), 400);
                        }
                      }}
                    >
                      {call.type === 'video' ? (
                        <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
                          <path d="M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4z"/>
                        </svg>
                      ) : (
                        <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
                          <path d="M20.01 15.38c-1.23 0-2.42-.2-3.53-.56-.35-.12-.74-.03-1.01.24l-2.2 2.2c-2.83-1.44-5.15-3.75-6.59-6.59l2.2-2.21c.28-.26.36-.65.25-1C8.7 6.45 8.5 5.25 8.5 4c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1 0 9.39 7.61 17 17 17 .55 0 1-.45 1-1v-3.58c0-.56-.45-1.04-1-.99z"/>
                        </svg>
                      )}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  /* Screen 1: User Login / Registration & Recovery (Desktop Centered Wrapper) */
  if (!user) {
    return (
      <div className={`auth-wrapper theme-${activeTheme}`}>
        <div className="auth-card">
          <div className="auth-logo-container">
            <svg viewBox="0 0 100 100" className="auth-logo-svg">
              <defs>
                <linearGradient id="auth-logo-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="var(--color-accent)" />
                  <stop offset="100%" stopColor="var(--color-accent-hover)" />
                </linearGradient>
                <filter id="auth-logo-glow" x="-30%" y="-30%" width="160%" height="160%">
                  <feGaussianBlur stdDeviation="5" result="blur" />
                  <feComposite in="SourceGraphic" in2="blur" operator="over" />
                </filter>
                <filter id="auth-bubble-glow" x="-40%" y="-40%" width="180%" height="180%">
                  <feGaussianBlur stdDeviation="4" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>
              
              {/* Solid background ring */}
              <circle cx="50" cy="50" r="44" stroke="url(#auth-logo-grad)" strokeWidth="1.5" fill="none" opacity="0.4" />
              {/* Outer rotating dash ring */}
              <circle cx="50" cy="50" r="44" stroke="url(#auth-logo-grad)" strokeWidth="3" strokeDasharray="15 8" fill="none" className="rotating-ring" filter="url(#auth-logo-glow)" />

              <g transform="translate(18, 22)">
                {/* Secondary bubble — accent colored */}
                <path d="M48 20c0-6.6-5.8-12-13-12s-13 5.4-13 12c0 2.8 1.1 5.3 3 7.3L23 33l6.5-3.3c1.7.8 3.5 1.3 5.5 1.3 7.2 0 13-5.4 13-12z" 
                      fill="none" stroke="var(--color-accent)" strokeWidth="2.5" opacity="0.85" strokeLinecap="round" strokeLinejoin="round" />
                
                {/* Primary bubble — bright gradient fill with glow */}
                <path d="M38 12C38 5.4 32.2 0 25 0S12 5.4 12 12c0 2.8 1.1 5.3 3 7.3L13 25l6.5-3.3c1.7.8 3.5 1.3 5.5 1.3 7.2 0 13-5.4 13-12z" 
                      fill="url(#auth-logo-grad)" filter="url(#auth-bubble-glow)" stroke="rgba(255,255,255,0.3)" strokeWidth="1" />
                
                {/* Message dots */}
                <circle cx="20" cy="12" r="2.2" fill="white" opacity="0.95" />
                <circle cx="25" cy="12" r="2.2" fill="white" opacity="0.95" />
                <circle cx="30" cy="12" r="2.2" fill="white" opacity="0.95" />
              </g>
            </svg>
          </div>
          <div className="auth-header">
            <h2>GhostPing</h2>
            <p>Ghost-mode chat. Zero tracking, no phone/email verification.</p>
          </div>

          {!isRecovering ? (
            /* Register Form */
            <form onSubmit={handleRegister}>
              <div className="form-group">
                <label>Enter a Display Name</label>
                <input
                  type="text"
                  placeholder="E.g., DarkKnight"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  maxLength={25}
                  required
                />
              </div>
              <button type="submit" className="btn-primary" disabled={loading}>
                {loading ? 'Creating Secure Account...' : 'Generate Secure ID & Join'}
              </button>
              <div className="auth-switch-link">
                <button type="button" className="btn-link" onClick={() => setIsRecovering(true)}>
                  Or recover account with passphrase
                </button>
              </div>
            </form>
          ) : (
            /* Recovery Form */
            <form onSubmit={handleRecover}>
              <div className="form-group">
                <label>Enter your 12-word recovery phrase</label>
                <textarea
                  placeholder="E.g. apple banana cherry danger..."
                  value={recoveryInput}
                  onChange={(e) => setRecoveryInput(e.target.value)}
                  rows={3}
                  required
                />
              </div>
              <button type="submit" className="btn-primary" disabled={loading}>
                {loading ? 'Recovering User...' : 'Verify & Recover Account'}
              </button>
              <div className="auth-switch-link">
                <button type="button" className="btn-link" onClick={() => setIsRecovering(false)}>
                  Back to Registration
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    );
  }

  /* Screen 2: Laptop Workspace Split-Pane Dashboard View */
  return (
    <div className={`app-container theme-${activeTheme}`}>
      <div className="desktop-layout">
        
        {/* 1. Left Vertical Navigation Dock */}
        <nav className="left-nav-dock">
          <div className="dock-logo">
            <div className="dock-gp-logo-wrapper">
              <svg viewBox="0 0 100 100" className="logo-svg">
                <defs>
                  <linearGradient id="logo-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="var(--color-accent)" />
                    <stop offset="100%" stopColor="var(--color-accent-hover)" />
                  </linearGradient>
                  <filter id="logo-glow" x="-30%" y="-30%" width="160%" height="160%">
                    <feGaussianBlur stdDeviation="5" result="blur" />
                    <feComposite in="SourceGraphic" in2="blur" operator="over" />
                  </filter>
                  <filter id="logo-bubble-glow" x="-40%" y="-40%" width="180%" height="180%">
                    <feGaussianBlur stdDeviation="4" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>
                
                {/* Background ring */}
                <circle cx="50" cy="50" r="44" stroke="url(#logo-grad)" strokeWidth="1.5" fill="none" opacity="0.4" />
                
                {/* Outer rotating dash ring */}
                <circle cx="50" cy="50" r="44" stroke="url(#logo-grad)" strokeWidth="3" strokeDasharray="15 8" fill="none" className="rotating-ring" filter="url(#logo-glow)" />

                {/* Stylized double chat bubbles */}
                <g transform="translate(18, 22)">
                  {/* Secondary bubble — accent colored */}
                  <path d="M48 20c0-6.6-5.8-12-13-12s-13 5.4-13 12c0 2.8 1.1 5.3 3 7.3L23 33l6.5-3.3c1.7.8 3.5 1.3 5.5 1.3 7.2 0 13-5.4 13-12z" 
                        fill="none" stroke="var(--color-accent)" strokeWidth="2.5" opacity="0.85" strokeLinecap="round" strokeLinejoin="round" />
                  
                  {/* Primary bubble — bright with glow */}
                  <path d="M38 12C38 5.4 32.2 0 25 0S12 5.4 12 12c0 2.8 1.1 5.3 3 7.3L13 25l6.5-3.3c1.7.8 3.5 1.3 5.5 1.3 7.2 0 13-5.4 13-12z" 
                        fill="url(#logo-grad)" filter="url(#logo-bubble-glow)" stroke="rgba(255,255,255,0.3)" strokeWidth="1" />
                  
                  {/* Message dots — white */}
                  <circle cx="20" cy="12" r="2.2" fill="white" opacity="0.95" />
                  <circle cx="25" cy="12" r="2.2" fill="white" opacity="0.95" />
                  <circle cx="30" cy="12" r="2.2" fill="white" opacity="0.95" />
                </g>
              </svg>
            </div>
          </div>

          <div className="dock-menu">
            {/* Chats button with separate unread count */}
            <button
              className={`dock-btn ${currentTab === 'chats' ? 'active' : ''}`}
              onClick={() => setCurrentTab('chats')}
              title="Direct Chats"
            >
              <div className="dock-icon-wrapper">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                  <path d="M20 2H4c-1.1 0-1.99.9-1.99 2L2 22l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z" />
                </svg>
              </div>
              <div className="dock-btn-label-row">
                <span className="dock-btn-label">Chats</span>
                {totalUnreadChats > 0 && (
                  <span className="dock-count-pill">{totalUnreadChats > 99 ? '99+' : totalUnreadChats}</span>
                )}
              </div>
            </button>

            {/* Groups button with separate unread count */}
            <button
              className={`dock-btn ${currentTab === 'groups' ? 'active' : ''}`}
              onClick={() => setCurrentTab('groups')}
              title="Group Rooms"
            >
              <div className="dock-icon-wrapper">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                  <path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z" />
                </svg>
              </div>
              <div className="dock-btn-label-row">
                <span className="dock-btn-label">Groups</span>
                {totalUnreadGroups > 0 && (
                  <span className="dock-count-pill">{totalUnreadGroups > 99 ? '99+' : totalUnreadGroups}</span>
                )}
              </div>
            </button>

            {/* Calls button */}
            <button
              className={`dock-btn ${currentTab === 'calls' ? 'active' : ''}`}
              onClick={() => setCurrentTab('calls')}
              title="Call History"
            >
              <div className="dock-icon-wrapper">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                  <path d="M20.01 15.38c-1.23 0-2.42-.2-3.53-.56-.35-.12-.74-.03-1.01.24l-2.2 2.2c-2.83-1.44-5.15-3.75-6.59-6.59l2.2-2.21c.28-.26.36-.65.25-1C8.7 6.45 8.5 5.25 8.5 4c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1 0 9.39 7.61 17 17 17 .55 0 1-.45 1-1v-3.58c0-.56-.45-1.04-1-.99z"/>
                </svg>
              </div>
              <div className="dock-btn-label-row">
                <span className="dock-btn-label">Calls</span>
                {callLog.filter(c => c.status === 'missed').length > 0 && (
                  <span className="dock-count-pill missed">{callLog.filter(c => c.status === 'missed').length}</span>
                )}
              </div>
            </button>

            {/* Connect button */}
            <button
              className={`dock-btn ${currentTab === 'connections' ? 'active' : ''}`}
              onClick={() => setCurrentTab('connections')}
              title="Connections Hub"
            >
              <div className="dock-icon-wrapper">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                  <path d="M19 3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-8 14H5v-2h6v2zm8-4H5v-2h14v2zm0-4H5V7h14v2z" />
                </svg>
              </div>
              <div className="dock-btn-label-row">
                <span className="dock-btn-label">Connect</span>
              </div>
            </button>

            {/* Settings button */}
            <button
              className={`dock-btn ${currentTab === 'settings' ? 'active' : ''}`}
              onClick={() => setCurrentTab('settings')}
              title="Settings Sheet"
            >
              <div className="dock-icon-wrapper">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                  <path d="M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z" />
                </svg>
              </div>
              <div className="dock-btn-label-row">
                <span className="dock-btn-label">Settings</span>
              </div>
            </button>
          </div>

          <div className="dock-footer">
            <span className="dock-user-avatar" title={`Screen Name: ${user.displayName}`}>
              {user.displayName[0].toUpperCase()}
            </span>
          </div>
        </nav>

        {/* 2. Middle Panel Sidebar (Displays active tab content list) */}
        <aside className="sidebar-panel">
          <div className="sidebar-header">
            <div className="sidebar-identity-card">
              <div className="sidebar-avatar-block">
                <span className="sidebar-avatar">{user.displayName[0].toUpperCase()}</span>
                <div className="sidebar-online-dot" />
              </div>
              <div className="sidebar-identity-info">
                <span className="sidebar-display-name">{user.displayName}</span>
                <span className="sidebar-pin-chip">
                  <svg viewBox="0 0 24 24" width="10" height="10" fill="currentColor" style={{ opacity: 0.6 }}>
                    <path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z"/>
                  </svg>
                  {user.pin}
                </span>
              </div>
            </div>
          </div>
          <div className="sidebar-content">
            {renderTabContent()}
          </div>
        </aside>

        {/* 3. Right Panel Conversation Workspace */}
        <main className="workspace-panel">
          {activeChat ? (
            <div className="chat-thread-container animate-fade-in">
              {/* Header */}
              <div className="chat-thread-header">
                <span className={`avatar-circle header ${activeChat.type === 'group' ? 'group' : ''}`}>
                  {activeChat.type === 'group' ? '#' : activeChat.recipient.displayName[0].toUpperCase()}
                </span>
                <div className="chat-header-info">
                  <h4>{activeChat.recipient.displayName}</h4>
                  <p className="status-sub">
                    {activeChat.type === 'group' ? `Group PIN: ${activeChat.recipient.pin}` : `Connection ID: ${activeChat.recipient.pin}`}
                  </p>
                </div>

                {/* Voice & Video Call Action Buttons (only for personal 1-on-1 chats) */}
                {activeChat.type !== 'group' && (
                  <div className="chat-header-actions">
                    <button className="btn-header-action btn-voice-call" onClick={() => handleStartCall('voice')} title="Start Voice Call">
                      <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                        <path d="M20.01 15.38c-1.23 0-2.42-.2-3.53-.56-.35-.12-.74-.03-1.01.24l-2.2 2.2c-2.83-1.44-5.15-3.75-6.59-6.59l2.2-2.21c.28-.26.36-.65.25-1C8.7 6.45 8.5 5.25 8.5 4c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1 0 9.39 7.61 17 17 17 .55 0 1-.45 1-1v-3.58c0-.56-.45-1.04-1-.99z"/>
                      </svg>
                    </button>
                    <button className="btn-header-action btn-video-call" onClick={() => handleStartCall('video')} title="Start Video Call">
                      <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                        <path d="M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4z"/>
                      </svg>
                    </button>
                  </div>
                )}

                {/* Close conversation button */}
                <button className="btn-close-conversation" onClick={() => setActiveChat(null)} title="Close Conversation">
                  <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                    <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" />
                  </svg>
                </button>
              </div>

              {/* Messages viewport */}
              <div className="chat-thread-messages">
                <div className="messages-safety-warning">
                  👻 GhostPing secure channel active. Message metadata is stored ephemerally.
                </div>
                <div className="message-list-scroller">
                  {messages.map((msg) => {
                    const isMe = msg.senderPin === user.pin;
                    const isSystem = msg.senderPin === 'system';

                    if (isSystem) {
                      return (
                        <div key={msg._id} className="system-msg-row">
                          <span className="system-bubble">{msg.text}</span>
                        </div>
                      );
                    }

                    return (
                      <div key={msg._id} className={`message-row ${isMe ? 'outgoing' : 'incoming'}`}>
                        <div className="message-bubble">
                          {!isMe && activeChat.type === 'group' && (
                            <span className="message-sender-name">{msg.senderName || msg.senderPin}</span>
                          )}
                          <p className="message-text">{msg.text}</p>
                          <span className="message-time">
                            {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={messagesEndRef} />
                </div>
              </div>

              {/* Input Footer tray */}
              <div className="chat-thread-input-bar">
                <form onSubmit={handleSendMessage} className="message-form">
                  <input
                    type="text"
                    placeholder="Write a message..."
                    value={messageText}
                    onChange={(e) => setMessageText(e.target.value)}
                    maxLength={1000}
                    required
                  />
                  <button type="submit" className="btn-send">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                      <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
                    </svg>
                  </button>
                </form>
              </div>
            </div>
          ) : (
            /* Fallback Welcome Dashboard */
            <div className="desktop-fallback-panel">
              <svg viewBox="0 0 24 24" width="96" height="96" fill="currentColor" style={{ opacity: 0.25, marginBottom: '24px' }}>
                <path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.89 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z" />
              </svg>
              <h3>GhostPing — Secure Ghost Chat</h3>
              <p>Establish secure, credential-free chat connections using PIN handles. Select a chat card from the left panel or visit the Connections hub to start chatting.</p>
            </div>
          )}
        </main>
      </div>

      {/* Modern overlays for group action panels */}
      {showCreateGroup && (
        <div className="modal-overlay" onClick={() => setShowCreateGroup(false)}>
          <div className="modal-content animate-fade-in" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Create Group Chat</h3>
              <button className="btn-close-modal" onClick={() => setShowCreateGroup(false)}>×</button>
            </div>
            <form onSubmit={handleCreateGroup}>
              <div className="form-group">
                <label>Group Name</label>
                <input
                  type="text"
                  placeholder="E.g., Tech Talk, Project Alpha"
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  maxLength={30}
                  required
                />
              </div>
              <p className="modal-note">Creating a group will generate a unique shareable Group PIN.</p>
              <div className="modal-actions">
                <button type="button" className="btn-secondary" onClick={() => setShowCreateGroup(false)}>Cancel</button>
                <button type="submit" className="btn-primary-action">Create</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showJoinGroup && (
        <div className="modal-overlay" onClick={() => setShowJoinGroup(false)}>
          <div className="modal-content animate-fade-in" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Join Group Chat</h3>
              <button className="btn-close-modal" onClick={() => setShowJoinGroup(false)}>×</button>
            </div>
            <form onSubmit={handleJoinGroup}>
              <div className="form-group">
                <label>Group PIN</label>
                <input
                  type="text"
                  placeholder="E.g., GRUP-ABCD"
                  value={joinGroupPin}
                  onChange={(e) => setJoinGroupPin(e.target.value)}
                  maxLength={9}
                  required
                />
              </div>
              <p className="modal-note">Input the unique 9-character Group PIN (format: GRUP-XXXX) to join.</p>
              <div className="modal-actions">
                <button type="button" className="btn-secondary" onClick={() => setShowJoinGroup(false)}>Cancel</button>
                <button type="submit" className="btn-primary-action">Join Group</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showScanner && (
        <div className="modal-overlay" onClick={stopScanning}>
          <div className="modal-content scanner-modal animate-fade-in" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Scan PIN QR Code</h3>
              <button className="btn-close-modal" onClick={stopScanning}>×</button>
            </div>
            <div className="scanner-view-wrapper">
              <div id="qr-scanner-view"></div>
              <div className="scanner-focus-box">
                <div className="scanner-laser-line"></div>
              </div>
            </div>
            <p className="modal-note" style={{ textAlign: 'center', marginTop: '12px' }}>
              Center your partner's connection QR code inside the frame to scan.
            </p>
          </div>
        </div>
      )}

      {/* ── Delete Account Confirmation Modal ── */}
      {showDeleteModal && (
        <div className="modal-overlay" onClick={() => !deleteLoading && setShowDeleteModal(false)}>
          <div className="modal-content delete-modal animate-fade-in" onClick={(e) => e.stopPropagation()}>
            
            {/* Header */}
            <div className="delete-modal-header">
              <span className="delete-modal-icon">⚠️</span>
              <h3>Permanently Delete Account</h3>
              <button
                className="btn-close-modal"
                onClick={() => setShowDeleteModal(false)}
                disabled={deleteLoading}
              >×</button>
            </div>

            {/* Warning body */}
            <div className="delete-modal-body">
              <p className="delete-modal-warning">
                This will <strong>permanently erase</strong> all your data from our servers. This action <strong>cannot be undone</strong>.
              </p>

              <ul className="delete-modal-list">
                <li>🔑 Your identity PIN and user account</li>
                <li>💬 All messages you have ever sent</li>
                <li>📁 All your personal 1-on-1 conversations</li>
                <li>👥 You will be removed from all group chats</li>
              </ul>

              <div className="delete-confirm-input-group">
                <label>Type <strong>DELETE</strong> to confirm:</label>
                <input
                  type="text"
                  className="delete-confirm-input"
                  placeholder="Type DELETE here"
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value)}
                  disabled={deleteLoading}
                  autoFocus
                />
              </div>
            </div>

            {/* Actions */}
            <div className="delete-modal-actions">
              <button
                className="btn-secondary"
                onClick={() => setShowDeleteModal(false)}
                disabled={deleteLoading}
              >
                Cancel
              </button>
              <button
                className={`btn-confirm-delete ${deleteConfirmText === 'DELETE' ? 'active' : ''}`}
                onClick={handleConfirmDeleteAccount}
                disabled={deleteConfirmText !== 'DELETE' || deleteLoading}
              >
                {deleteLoading ? (
                  <span className="delete-spinner">Deleting...</span>
                ) : (
                  '🗑️ Delete Everything'
                )}
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ── Call Overlays ── */}
      {callState !== 'idle' && (
        <div className={`call-overlay-container theme-${activeTheme} call-state-${callState}`}>
          <div className="call-overlay-content">
            
            {/* Outgoing Call View */}
            {callState === 'calling' && (
              <div className="call-ringing-view animate-fade-in">
                <div className="call-user-avatar pulse-glow">
                  {callPartner?.displayName[0].toUpperCase()}
                </div>
                <h3>Calling {callPartner?.displayName}...</h3>
                <p className="call-status-subtitle">Outgoing secure {callType} call</p>
                
                <button className="btn-call-action hangup" onClick={handleHangup} title="Cancel Call">
                  <svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor">
                    <path d="M12 9c-2.2 0-4.3.4-6.2 1.1-.6.2-1 .7-1 1.3V14c0 .6.4 1.1.9 1.2 1.6.4 3.3.7 5.1.7 1.8 0 3.5-.3 5.1-.7.5-.1.9-.6.9-1.2v-2.6c0-.6-.4-1.1-1-1.3C16.3 9.4 14.2 9 12 9z"/>
                  </svg>
                </button>
              </div>
            )}

            {/* Incoming Call View */}
            {callState === 'ringing' && (
              <div className="call-ringing-view animate-fade-in">
                <div className="call-user-avatar pulse-glow ringing">
                  {callPartner?.displayName[0].toUpperCase()}
                </div>
                <h3>Incoming {callType} Call</h3>
                <h4>from {callPartner?.displayName}</h4>
                <p className="call-status-subtitle">PIN: {callPartner?.pin}</p>

                <div className="call-actions-row">
                  <button className="btn-call-action accept" onClick={handleAcceptCall} title="Accept Call">
                    <svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor">
                      <path d="M20.01 15.38c-1.23 0-2.42-.2-3.53-.56-.35-.12-.74-.03-1.01.24l-2.2 2.2c-2.83-1.44-5.15-3.75-6.59-6.59l2.2-2.21c.28-.26.36-.65.25-1C8.7 6.45 8.5 5.25 8.5 4c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1 0 9.39 7.61 17 17 17 .55 0 1-.45 1-1v-3.58c0-.56-.45-1.04-1-.99z"/>
                    </svg>
                  </button>
                  <button className="btn-call-action hangup" onClick={handleDeclineCall} title="Decline Call">
                    <svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor">
                      <path d="M12 9c-2.2 0-4.3.4-6.2 1.1-.6.2-1 .7-1 1.3V14c0 .6.4 1.1.9 1.2 1.6.4 3.3.7 5.1.7 1.8 0 3.5-.3 5.1-.7.5-.1.9-.6.9-1.2v-2.6c0-.6-.4-1.1-1-1.3C16.3 9.4 14.2 9 12 9z"/>
                    </svg>
                  </button>
                </div>
              </div>
            )}

            {/* Active Call View */}
            {callState === 'active' && (
              <div className="call-active-view animate-fade-in">
                {callType === 'video' ? (
                  <div className="video-streams-container">
                    {/* Remote Video */}
                    <div className="remote-video-wrapper">
                      {remoteStream ? (
                        <video ref={remoteVideoRef} autoPlay playsInline className="remote-video-element" />
                      ) : (
                        <div className="remote-video-placeholder">
                          <div className="spinner-glow"></div>
                          <p>Establishing peer link...</p>
                        </div>
                      )}
                    </div>

                    {/* Local Video Inset */}
                    <div className="local-video-wrapper">
                      {!isCamOff ? (
                        <video ref={localVideoRef} autoPlay playsInline muted className="local-video-element" />
                      ) : (
                        <div className="local-video-placeholder-cam-off">
                          <span>Camera Off</span>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  /* Voice Call View */
                  <div className="voice-call-active-view">
                    <div className="voice-call-avatar active-pulse">
                      {callPartner?.displayName[0].toUpperCase()}
                    </div>
                    <h3>Connected to {callPartner?.displayName}</h3>
                    <p className="call-status-subtitle-active">Secure Voice Connection</p>
                    <div className="audio-visualizer-sim">
                      <div className="bar bar-1"></div>
                      <div className="bar bar-2"></div>
                      <div className="bar bar-3"></div>
                      <div className="bar bar-4"></div>
                      <div className="bar bar-5"></div>
                    </div>
                    <video ref={remoteVideoRef} autoPlay playsInline style={{ display: 'none' }} />
                  </div>
                )}

                {/* Floating Call Info */}
                <div className="call-partner-badge">
                  <span className="partner-name">{callPartner?.displayName}</span>
                  <span className="call-duration"><CallDurationTimer /></span>
                </div>

                {/* Controls Bar */}
                <div className="call-controls-bar">
                  <button className={`btn-call-control ${isMicMuted ? 'muted' : ''}`} onClick={handleToggleMic} title={isMicMuted ? 'Unmute Mic' : 'Mute Mic'}>
                    {isMicMuted ? (
                      <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor">
                        <path d="M19 11h-1.7c0 .74-.16 1.43-.43 2.05l1.23 1.23c.56-.98.9-2.09.9-3.28zm-4.02.17c0-.06.02-.11.02-.17V5c0-1.66-1.34-3-3-3S9 3.34 9 5v.18l6 5.99zM4.27 3L3 4.27l6.01 6.01V11c0 1.66 1.34 3 3 3 .3 0 .57-.04.84-.13l1.88 1.88c-.81.54-1.78.89-2.84.97v3h-2v2h6v-3c.58-.05 1.13-.16 1.66-.34L19.73 21 21 19.73 4.27 3z"/>
                      </svg>
                    ) : (
                      <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor">
                        <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm5.3-3c0 3-2.54 5.1-5.3 5.1S6.7 14 6.7 11H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c3.28-.48 6-3.3 6-6.72h-1.7z"/>
                      </svg>
                    )}
                  </button>

                  {callType === 'video' && (
                    <button className={`btn-call-control ${isCamOff ? 'cam-off' : ''}`} onClick={handleToggleCam} title={isCamOff ? 'Turn Cam On' : 'Turn Cam Off'}>
                      {isCamOff ? (
                        <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor">
                          <path d="M18 10.5V6c0-.55-.45-1-1-1H9.83L19 14.17l-1-3.67zM4.27 3L3 4.27 7.73 9H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.21 0 .39-.08.55-.18L19.73 24 21 22.73 4.27 3zM14 15.27l1.73 1.73H4v-7h3.73l4.54 4.54L14 15.27z"/>
                        </svg>
                      ) : (
                        <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor">
                          <path d="M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4z"/>
                        </svg>
                      )}
                    </button>
                  )}

                  <button className="btn-call-control hangup" onClick={handleHangup} title="End Call">
                    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor">
                      <path d="M12 9c-2.2 0-4.3.4-6.2 1.1-.6.2-1 .7-1 1.3V14c0 .6.4 1.1.9 1.2 1.6.4 3.3.7 5.1.7 1.8 0 3.5-.3 5.1-.7.5-.1.9-.6.9-1.2v-2.6c0-.6-.4-1.1-1-1.3C16.3 9.4 14.2 9 12 9z"/>
                    </svg>
                  </button>
                </div>
              </div>
            )}
            
          </div>
        </div>
      )}
    </div>
  );
}

function CallDurationTimer() {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setSeconds(prev => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const formatTime = (totalSec) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  return <span>{formatTime(seconds)}</span>;
}

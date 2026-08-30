import React, { useState, useEffect, useRef } from 'react';
import io from 'socket.io-client';
import QRCode from 'qrcode';
import { Html5Qrcode } from 'html5-qrcode';
import { motion, AnimatePresence } from 'framer-motion';
import {
  MessageSquare, CircleDashed, Users, Settings, Plus, MoreVertical, Smile, Star,
  Search, Phone, Bell, Contact, Lock, ScanLine, Camera, AlertCircle,
  Trash2, Ghost, Video, Mic, MicOff, VideoOff, X,
  CheckCircle2, Info, AlertTriangle, UserCheck
} from 'lucide-react';
import {
  generateKeyPair, exportPublicKey, exportPrivateKey, getPublicKeyFromPrivateKey,
  loadPrivateKey, storePrivateKey, removePrivateKey,
  importPublicKey, importPrivateKey, deriveSharedKey,
  backupEncryptPrivateKey, backupDecryptPrivateKey,
  encryptMessage, decryptMessage,
  generateGroupKey, encryptGroupKeyForSelf, decryptGroupKeyForSelf,
  encryptGroupKeyFor, decryptGroupKeyFrom,
  encryptWithGroupKey, decryptWithGroupKey
} from '../crypto';

import { safeSessionStorage, safeLocalStorage } from '../storageUtils';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || 'http://localhost:5000';

/* ── Emoji Data ────────────────────────────────────────────────────────── */
const EMOJI_CATEGORIES = {
  smileys: { label: '😀', list: ['😀', '😃', '😄', '😁', '😆', '😅', '😂', '🤣', '😊', '😇', '🙂', '😉', '😌', '😍', '🥰', '😘', '😋', '😛', '😜', '🤪', '🤓', '😎', '🤩', '🥳', '😏', '😒', '😞', '😔', '😟', '😕', '🙁', '😣', '😖', '😫', '😩', '🥺', '😢', '😭', '😤', '😠', '😡', '🤬', '🤯', '😳', '🥵', '🥶', '😱', '😨', '🤗', '🤔', '🤭', '🤫', '😶', '😐', '😑', '😬', '🙄', '😯', '😲', '🥱', '😴', '😷', '😈', '👿', '👻', '💀', '👽', '🤖'] },
  gestures: { label: '👍', list: ['👋', '🤚', '🖐️', '✋', '👌', '🤌', '✌️', '🤞', '🤟', '🤘', '🤙', '👈', '👉', '👆', '👇', '👍', '👎', '✊', '👊', '🤛', '🤜', '👏', '🙌', '🤲', '🤝', '🙏', '💪', '❤️', '🩷', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '💔', '❤️‍🔥', '💕', '💞', '💓', '💗', '💖', '💘', '💝', '🔥', '✨'] },
  nature: { label: '🌿', list: ['🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼', '🐨', '🐯', '🦁', '🐸', '🐵', '🐔', '🐧', '🦄', '🐝', '🦋', '🐌', '🐢', '🐬', '🐳', '🦈', '🌳', '🌲', '🌴', '🌵', '🌿', '🍀', '🍁', '🌸', '🌹', '🌻', '🌼', '🌷', '🍄', '🌙', '⭐', '🌟', '☀️', '🌈', '⛅', '❄️', '🌊', '🔥'] },
  food: { label: '🍔', list: ['🍏', '🍎', '🍊', '🍋', '🍌', '🍉', '🍇', '🍓', '🍒', '🍑', '🥭', '🍍', '🥥', '🥝', '🍅', '🍆', '🥑', '🥦', '🥕', '🍕', '🍔', '🍟', '🌭', '🌮', '🌯', '🍳', '🍜', '🍣', '🍱', '🍦', '🍧', '🍨', '🍩', '🍪', '🎂', '🍰', '🧁', '🍫', '🍬', '🍭', '☕', '🍵', '🥤', '🍺', '🍻', '🥂', '🍷'] }
};

const SEARCHABLE_EMOJIS = [
  { emoji: '😀', keywords: 'smile happy grin' }, { emoji: '😂', keywords: 'laugh lol funny' },
  { emoji: '😍', keywords: 'love heart eyes' }, { emoji: '😢', keywords: 'cry sad tear' },
  { emoji: '😠', keywords: 'angry mad' }, { emoji: '👍', keywords: 'thumbs like good' },
  { emoji: '👎', keywords: 'thumbs down dislike' }, { emoji: '❤️', keywords: 'love heart red' },
  { emoji: '🔥', keywords: 'fire hot lit' }, { emoji: '✨', keywords: 'sparkle star shine' },
  { emoji: '🎉', keywords: 'party celebrate' }, { emoji: '👀', keywords: 'eyes look see' },
  { emoji: '💯', keywords: 'hundred perfect' }, { emoji: '🙏', keywords: 'pray please thank' },
  { emoji: '😎', keywords: 'cool sunglasses shade' }, { emoji: '🤔', keywords: 'think ponder' },
  { emoji: '😭', keywords: 'cry sob loud' }, { emoji: '🥳', keywords: 'party celebrate' },
  { emoji: '💀', keywords: 'skull dead' }, { emoji: '🤣', keywords: 'laugh roll' }
];

/* ── Call Duration Timer sub-component ─────────────────────────────── */
function CallDurationTimer() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const interval = setInterval(() => setSeconds(prev => prev + 1), 1000);
    return () => clearInterval(interval);
  }, []);
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return <span>{String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}</span>;
}

/* ══════════════════════════════════════════════════════════════════════
   MAIN LAYOUT COMPONENT
   ══════════════════════════════════════════════════════════════════════ */
const GhostPingLayout = ({ user, onLogout, onUpdateUser }) => {

  /* ── Navigation ────────────────────────────────────────────────────── */
  const [activeTab, setActiveTab] = useState('chats'); // chats | communities | connections | calls | notifications | profile | settings

  /* ── Connections & Messages ─────────────────────────────────────────── */
  const [connections, setConnections] = useState([]);
  const [activeChat, setActiveChat] = useState(null);
  const [messages, setMessages] = useState([]);
  const [messageText, setMessageText] = useState('');
  const [connectionRequests, setConnectionRequests] = useState([]);
  const [rejectedRequests, setRejectedRequests] = useState([]);

  /* ── Groups ─────────────────────────────────────────────────────────── */
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [showJoinGroup, setShowJoinGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [joinGroupPin, setJoinGroupPin] = useState('');

  /* ── Connections tab ────────────────────────────────────────────────── */
  const [recipientPinInput, setRecipientPinInput] = useState('');
  const [showScanner, setShowScanner] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copyPinStatus, setCopyPinStatus] = useState('Copy PIN');
  const [groupCopyStatus, setGroupCopyStatus] = useState('Copy PIN');

  /* ── Profile ─────────────────────────────────────────────────────────── */
  const [tempDisplayName, setTempDisplayName] = useState(user.displayName || '');
  const [profileMsg, setProfileMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [mnemonicCopyStatus, setMnemonicCopyStatus] = useState('Copy Phrase');
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteLoading, setDeleteLoading] = useState(false);

  /* ── Settings ────────────────────────────────────────────────────────── */
  const [activeTheme, setActiveTheme] = useState(() => safeLocalStorage.getItem('ghostping_theme') || 'emerald');
  const [isDarkMode, setIsDarkMode] = useState(() => safeLocalStorage.getItem('ghostping_mode') !== 'false');

  /* ── Online Presence ─────────────────────────────────────────────────── */
  const [onlineStatus, setOnlineStatus] = useState({});

  /* ── Chat Filters ─────────────────────────────────────────────────────── */
  const [chatSearch, setChatSearch] = useState('');
  const [chatFilter, setChatFilter] = useState('all');

  /* ── Chat Interactions ────────────────────────────────────────────────── */
  const [replyingTo, setReplyingTo] = useState(null);
  const [draggedMessageId, setDraggedMessageId] = useState(null);
  const [dragDeltaX, setDragDeltaX] = useState(0);
  const [activeMessageMenu, setActiveMessageMenu] = useState(null);
  const [showForwardModal, setShowForwardModal] = useState(false);
  const [messageToForward, setMessageToForward] = useState(null);
  const [selectedMessages, setSelectedMessages] = useState([]);
  const [isBulkSelectMode, setIsBulkSelectMode] = useState(false);
  const [reactionsOpenMessageId, setReactionsOpenMessageId] = useState(null);
  const [forwardSearchQuery, setForwardSearchQuery] = useState('');
  const [forwardSelectedConns, setForwardSelectedConns] = useState([]);
  const [contextMenuChat, setContextMenuChat] = useState(null);
  const [showContactPanel, setShowContactPanel] = useState(false);
  const [renameInput, setRenameInput] = useState('');
  const [relationshipInput, setRelationshipInput] = useState('');
  const [relationshipNoteInput, setRelationshipNoteInput] = useState('');
  const [contactSaving, setContactSaving] = useState(false);

  /* ── Group Info Side Panel ────────────────────────────────────────────── */
  const [showGroupPanel, setShowGroupPanel] = useState(false);
  const [groupInfoData, setGroupInfoData] = useState(null);
  const [groupInfoLoading, setGroupInfoLoading] = useState(false);
  const [editGroupNameInput, setEditGroupNameInput] = useState('');
  const [groupRenaming, setGroupRenaming] = useState(false);

  /* ── Emoji Picker ─────────────────────────────────────────────────────── */
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [emojiSearch, setEmojiSearch] = useState('');
  const [emojiCategory, setEmojiCategory] = useState('smileys');

  /* ── Status / Stories ─────────────────────────────────────────────────── */
  const [myStatuses, setMyStatuses] = useState([]);
  const [recentUpdates, setRecentUpdates] = useState([]);
  const [viewedStatusIds, setViewedStatusIds] = useState(() => {
    try {
      const saved = safeLocalStorage.getItem(`ghostping_viewed_status_ids_${user?.pin}`);
      return saved ? new Set(JSON.parse(saved)) : new Set();
    } catch (e) {
      return new Set();
    }
  });

  // Sync viewed status IDs if user changes
  useEffect(() => {
    if (!user?.pin) return;
    try {
      const saved = safeLocalStorage.getItem(`ghostping_viewed_status_ids_${user.pin}`);
      if (saved) {
        setViewedStatusIds(new Set(JSON.parse(saved)));
      } else {
        setViewedStatusIds(new Set());
      }
    } catch (e) {
      setViewedStatusIds(new Set());
    }
  }, [user?.pin]);

  const markStatusAsViewed = (statusId) => {
    if (!statusId) return;
    setViewedStatusIds(prev => {
      if (prev.has(statusId)) return prev;
      const next = new Set(prev);
      next.add(statusId);
      if (user?.pin) {
        try {
          safeLocalStorage.setItem(`ghostping_viewed_status_ids_${user.pin}`, JSON.stringify(Array.from(next)));
        } catch (e) {
          console.warn('Could not save viewed status ID:', e);
        }
      }
      return next;
    });
  };

  const getUnviewedCount = (group) => {
    if (!group || !group.statuses || group.statuses.length === 0) return 0;
    return group.statuses.filter(s => !viewedStatusIds.has(s._id)).length;
  };

  const hasUnviewedStatus = (group) => {
    return getUnviewedCount(group) > 0;
  };

  const [showCreateStatusModal, setShowCreateStatusModal] = useState(false);
  const [statusType, setStatusType] = useState('text'); // 'text' | 'photo'
  const [statusText, setStatusText] = useState('');
  const [statusBgColor, setStatusBgColor] = useState('#00a884');
  const [statusPhoto, setStatusPhoto] = useState(null);
  const [statusPosting, setStatusPosting] = useState(false);
  const [activeStory, setActiveStory] = useState(null); // { userPin, displayName, profilePhoto, statuses, currentIndex }
  const [storyProgress, setStoryProgress] = useState(0);

  /* ── Calls ────────────────────────────────────────────────────────────── */
  const [callState, setCallState] = useState('idle'); // idle | calling | ringing | active
  const [callType, setCallType] = useState('voice');
  const [callPartner, setCallPartner] = useState(null);
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isCamOff, setIsCamOff] = useState(false);
  const [callLog, setCallLog] = useState([]);

  /* ── In-App Notifications & Custom UI Alerts ────────────────────────── */
  const [toast, setToast] = useState(null); // { id, message, type, title }
  const toastTimeoutRef = useRef(null);
  const showToast = (message, type = 'info', title = null) => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    setToast({ id: Date.now(), message, type, title });
    toastTimeoutRef.current = setTimeout(() => {
      setToast(null);
    }, 4000);
  };

  /* ── Connection Request Sent Popup State ──────────────────────────────── */
  const [requestSentInfo, setRequestSentInfo] = useState(null); // { pin }

  /* ── Custom In-App Confirmation Dialog State ───────────────────────────── */
  const [confirmDialog, setConfirmDialog] = useState(null);
  const showConfirmDialog = ({ title, message, confirmText = 'Confirm', cancelText = 'Cancel', danger = true, onConfirm }) => {
    setConfirmDialog({ title, message, confirmText, cancelText, danger, onConfirm });
  };

  /* ── Refs ──────────────────────────────────────────────────────────────── */
  const socketRef = useRef(null);
  const messagesEndRef = useRef(null);
  const scannerRef = useRef(null);
  const emojiPickerRef = useRef(null);
  const messageInputRef = useRef(null);
  const dragStartXRef = useRef(0);
  const isDraggingRef = useRef(false);
  const dragMsgRef = useRef(null);
  const myPrivateKeyRef = useRef(null);
  const initE2EEPromiseRef = useRef(null);
  const publicKeyCacheRef = useRef({});
  const groupKeyCacheRef = useRef({});
  const activeChatRef = useRef(null);
  const connectionsRef = useRef([]);
  const callStateRef = useRef('idle');
  const callPartnerRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const peerConnectionRef = useRef(null);
  const targetPeerPinRef = useRef(null);
  const pendingIceCandidatesRef = useRef([]);
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const callStartTimeRef = useRef(null);
  const activeCallLogIdRef = useRef(null);
  const ringAudioContextRef = useRef(null);
  const ringOscillatorsRef = useRef([]);
  const longPressTimersRef = useRef({});
  const handleScannedPinRef = useRef(null);
  const onlineStatusRef = useRef({});

  /* ── Sync Refs ──────────────────────────────────────────────────────────── */
  useEffect(() => { callStateRef.current = callState; }, [callState]);
  useEffect(() => { callPartnerRef.current = callPartner; }, [callPartner]);
  useEffect(() => { connectionsRef.current = connections; }, [connections]);
  useEffect(() => { activeChatRef.current = activeChat; }, [activeChat]);
  useEffect(() => { onlineStatusRef.current = onlineStatus; }, [onlineStatus]);

  /* ── Unread Counts ──────────────────────────────────────────────────────── */
  const totalUnreadChats = (connections || []).filter(c => c.type === 'personal').reduce((s, c) => s + (c.unreadCount || 0), 0);
  const totalUnreadGroups = (connections || []).filter(c => c.type === 'group').reduce((s, c) => s + (c.unreadCount || 0), 0);

  /* ══════════════════════════════════════════════════════════════════════
     E2EE CRYPTO HELPERS
     ══════════════════════════════════════════════════════════════════════ */
  const getOrFetchPublicKey = async (pin, forceFresh = false) => {
    if (!pin) return null;
    const cleanPin = pin.trim().toUpperCase();
    if (!forceFresh && publicKeyCacheRef.current[cleanPin]) return publicKeyCacheRef.current[cleanPin];
    try {
      const resp = await fetch(`${BACKEND_URL}/api/users/${cleanPin}/public-key`);
      if (resp.ok) {
        const data = await resp.json();
        if (data.publicKey) {
          const cryptoKey = await importPublicKey(data.publicKey);
          publicKeyCacheRef.current[cleanPin] = cryptoKey;
          return cryptoKey;
        }
      }
    } catch (e) { console.error('[E2EE] Failed to fetch public key:', e); }
    return null;
  };

  const initE2EE = async (pin, mnemonic) => {
    if (!pin) return null;
    const cleanPin = pin.trim().toUpperCase();
    if (myPrivateKeyRef.current) return myPrivateKeyRef.current;
    if (initE2EEPromiseRef.current) return initE2EEPromiseRef.current;

    const p = (async () => {
      try {
        let privateKey = await loadPrivateKey(cleanPin);
        let publicKey;

        // If not in local storage, attempt to restore from server-side encrypted backup
        if (!privateKey) {
          try {
            const resp = await fetch(`${BACKEND_URL}/api/users/${cleanPin}/public-key`);
            if (resp.ok) {
              const data = await resp.json();
              if (data.encryptedPrivateKey) {
                const jwkString = await backupDecryptPrivateKey(data.encryptedPrivateKey, cleanPin, mnemonic || user?.recoveryMnemonic);
                if (jwkString) {
                  privateKey = await importPrivateKey(jwkString);
                  publicKey = await getPublicKeyFromPrivateKey(privateKey);
                  await storePrivateKey(cleanPin, privateKey);
                }
              }
            }
          } catch (bkErr) {
            console.warn('[E2EE] Failed to restore from server key backup:', bkErr);
          }
        }

        // Only generate new keypair if user has no key locally and no backup on server
        if (!privateKey) {
          const keyPair = await generateKeyPair();
          privateKey = keyPair.privateKey;
          publicKey = keyPair.publicKey;
          await storePrivateKey(cleanPin, privateKey);

          if (publicKey) {
            const pubKeyString = await exportPublicKey(publicKey);
            const privKeyString = await exportPrivateKey(privateKey);
            const encryptedBackup = await backupEncryptPrivateKey(privKeyString, cleanPin, mnemonic || user?.recoveryMnemonic);
            await fetch(`${BACKEND_URL}/api/users/${cleanPin}/public-key`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ publicKey: pubKeyString, encryptedPrivateKey: encryptedBackup })
            });
          }
        } else {
          publicKey = await getPublicKeyFromPrivateKey(privateKey);
          // If server backup is missing for existing user, back it up now
          try {
            const resp = await fetch(`${BACKEND_URL}/api/users/${cleanPin}/public-key`);
            if (resp.ok) {
              const data = await resp.json();
              if (!data.encryptedPrivateKey && publicKey) {
                const pubKeyString = await exportPublicKey(publicKey);
                const privKeyString = await exportPrivateKey(privateKey);
                const encryptedBackup = await backupEncryptPrivateKey(privKeyString, cleanPin, mnemonic || user?.recoveryMnemonic);
                await fetch(`${BACKEND_URL}/api/users/${cleanPin}/public-key`, {
                  method: 'PUT',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ publicKey: pubKeyString, encryptedPrivateKey: encryptedBackup })
                });
              }
            }
          } catch { }
        }

        myPrivateKeyRef.current = privateKey;
        return privateKey;
      } catch (e) {
        console.error('[E2EE] Key init failed:', e);
        return null;
      }
    })().finally(() => {
      initE2EEPromiseRef.current = null;
    });

    initE2EEPromiseRef.current = p;
    return p;
  };

  const tryDecryptMsg = async (msg, otherPin) => {
    if (!msg || !msg.encrypted || !msg.iv) return msg;
    if (msg.text === 'This message was deleted') return msg;

    const cleanOtherPin = otherPin ? otherPin.trim().toUpperCase() : '';
    if (!cleanOtherPin) return { ...msg, text: '🔒 [Cannot decrypt - unknown sender]', decrypted: true };

    if (!myPrivateKeyRef.current && user?.pin) {
      await initE2EE(user.pin, user.recoveryMnemonic);
    }
    if (!myPrivateKeyRef.current) {
      return { ...msg, text: '🔒 [Key unavailable]', decrypted: true };
    }

    try {
      const theirPubKey = await getOrFetchPublicKey(cleanOtherPin, false);
      if (theirPubKey) {
        const sharedKey = await deriveSharedKey(myPrivateKeyRef.current, theirPubKey);
        const plaintext = await decryptMessage(msg.text, msg.iv, sharedKey);
        return { ...msg, text: plaintext, decrypted: true };
      }
    } catch (e1) {
      console.warn('[E2EE] Initial decryption failed, attempting force key refetch:', e1.message);
    }

    try {
      const freshPubKey = await getOrFetchPublicKey(cleanOtherPin, true);
      if (freshPubKey) {
        const sharedKey = await deriveSharedKey(myPrivateKeyRef.current, freshPubKey);
        const plaintext = await decryptMessage(msg.text, msg.iv, sharedKey);
        return { ...msg, text: plaintext, decrypted: true };
      }
    } catch (e2) {
      console.error('[E2EE] Decryption retry failed:', e2);
    }
    return { ...msg, text: '🔒 [Cannot decrypt]', decrypted: true };
  };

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
        groupKey = await decryptGroupKeyForSelf(envelope, myPrivateKeyRef.current);
      } else if (envelope.encryptorPin) {
        const encryptorPubKey = await getOrFetchPublicKey(envelope.encryptorPin);
        if (!encryptorPubKey) return null;
        groupKey = await decryptGroupKeyFrom(envelope, myPrivateKeyRef.current, encryptorPubKey);
      } else return null;
      groupKeyCacheRef.current[conversationId] = groupKey;
      return groupKey;
    } catch (e) { console.error('[E2EE] Failed to get group key:', e); return null; }
  };

  const decryptLastMessage = async (conn) => {
    if (!conn.lastMessage || !conn.lastMessage.encrypted || !conn.lastMessage.iv) return conn;
    let decryptedMsg = conn.lastMessage;
    if (conn.type === 'personal') {
      decryptedMsg = await tryDecryptMsg(conn.lastMessage, conn.recipient.pin);
    } else if (conn.type === 'group') {
      const groupKey = await getGroupKey(conn.conversationId);
      if (groupKey) {
        try {
          const plaintext = await decryptWithGroupKey(conn.lastMessage.text, conn.lastMessage.iv, groupKey);
          decryptedMsg = { ...conn.lastMessage, text: plaintext, decrypted: true };
        } catch { decryptedMsg = { ...conn.lastMessage, text: '🔒 [Cannot decrypt]', decrypted: true }; }
      } else {
        decryptedMsg = { ...conn.lastMessage, text: '🔒 [Key unavailable]', decrypted: true };
      }
    }
    return { ...conn, lastMessage: decryptedMsg };
  };

  /* ── Status Decryption Helper ───────────────────────────────────────── */
  const decryptStatusItem = async (s) => {
    if (!s || !s.encrypted || !s.iv || s._decrypted) return s;
    if (!myPrivateKeyRef.current) return s;
    try {
      const myPin = user?.pin ? user.pin.trim().toUpperCase() : null;
      const authorPin = s.userPin ? s.userPin.trim().toUpperCase() : null;
      if (!myPin || !authorPin) return s;

      let statusKey = null;
      const myEnvelope = s.keyEnvelopes ? (s.keyEnvelopes[myPin] || s.keyEnvelopes[user?.pin]) : null;

      if (authorPin === myPin) {
        if (myEnvelope) {
          statusKey = await decryptGroupKeyForSelf(myEnvelope, myPrivateKeyRef.current);
        }
      } else {
        if (myEnvelope) {
          let authorPubKey = await getOrFetchPublicKey(authorPin, false);
          if (!authorPubKey) {
            authorPubKey = await getOrFetchPublicKey(authorPin, true);
          }
          if (authorPubKey) {
            statusKey = await decryptGroupKeyFrom(myEnvelope, myPrivateKeyRef.current, authorPubKey);
          }
        }
      }

      if (statusKey) {
        const decryptedJson = await decryptWithGroupKey(s.content, s.iv, statusKey);
        const parsed = JSON.parse(decryptedJson);
        return {
          ...s,
          content: parsed.content,
          caption: parsed.caption || '',
          _decrypted: true
        };
      }
      return {
        ...s,
        content: '🔒 [Encrypted status - key unavailable]',
        caption: '',
        _decrypted: false
      };
    } catch (e) {
      console.warn('[E2EE Status] Failed to decrypt status item:', e);
      return {
        ...s,
        content: '🔒 [Decryption error]',
        caption: '',
        _decrypted: false
      };
    }
  };

  /* ── Auto-Sync Missing Envelopes for Author's Active Statuses ─────────── */
  const syncMyStatusEnvelopes = async (myStatusList) => {
    if (!myPrivateKeyRef.current || !myStatusList || myStatusList.length === 0 || !user?.pin) return;
    const myPin = user.pin.trim().toUpperCase();

    try {
      const recResp = await fetch(`${BACKEND_URL}/api/users/${myPin}/status-recipients`);
      if (!recResp.ok) return;
      const recipients = await recResp.json();
      if (!recipients || recipients.length === 0) return;

      for (const status of myStatusList) {
        if (!status.encrypted || !status.keyEnvelopes) continue;
        const myEnv = status.keyEnvelopes[myPin];
        if (!myEnv) continue;

        // Check if any recipient is missing an envelope
        const missingRecipients = recipients.filter(r => r.pin && r.pin.toUpperCase() !== myPin && !status.keyEnvelopes[r.pin.toUpperCase()]);
        if (missingRecipients.length === 0) continue;

        try {
          const statusKey = await decryptGroupKeyForSelf(myEnv, myPrivateKeyRef.current);
          if (!statusKey) continue;

          for (const target of missingRecipients) {
            const targetPin = target.pin.toUpperCase();
            try {
              let targetPubKey = null;
              if (target.publicKey) {
                targetPubKey = await importPublicKey(target.publicKey);
              } else {
                targetPubKey = await getOrFetchPublicKey(targetPin, true);
              }
              if (targetPubKey) {
                const env = await encryptGroupKeyFor(statusKey, myPrivateKeyRef.current, targetPubKey, myPin);
                status.keyEnvelopes[targetPin] = env;
                await fetch(`${BACKEND_URL}/api/status/${status._id}/envelope`, {
                  method: 'PUT',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ pin: targetPin, envelope: env })
                });
              }
            } catch (err) {
              console.warn(`[E2EE Status] Failed adding envelope for ${targetPin}:`, err);
            }
          }
        } catch (unwErr) {
          console.warn('[E2EE Status] Could not unwrap status key for sync:', unwErr);
        }
      }
    } catch (err) {
      console.warn('[E2EE Status] Envelope sync failed:', err);
    }
  };

  /* ── Status Feed Fetcher ─────────────────────────────────────────────── */
  const fetchStatusFeed = async () => {
    if (!user || !user.pin) return;
    try {
      const resp = await fetch(`${BACKEND_URL}/api/status/feed/${user.pin}`);
      if (resp.ok) {
        const data = await resp.json();
        const rawMy = data.myStatuses || [];
        const rawRecent = data.recentUpdates || [];

        const decMy = await Promise.all(rawMy.map(decryptStatusItem));
        const decRecent = await Promise.all(rawRecent.map(async (group) => {
          const decStatuses = await Promise.all((group.statuses || []).map(decryptStatusItem));
          return { ...group, statuses: decStatuses };
        }));

        setMyStatuses(decMy);
        setRecentUpdates(decRecent);

        // Proactively wrap keys for any new connections who don't have envelopes yet
        if (rawMy.length > 0) {
          syncMyStatusEnvelopes(rawMy);
        }
      }
    } catch (err) {
      console.error('Error fetching status feed:', err);
    }
  };

  useEffect(() => {
    fetchStatusFeed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.pin]);

  /* ── Story Progress Timer ───────────────────────────────────────────── */
  useEffect(() => {
    if (!activeStory) return;
    setStoryProgress(0);
    const interval = setInterval(() => {
      setStoryProgress(prev => {
        if (prev >= 100) {
          if (activeStory.currentIndex < activeStory.statuses.length - 1) {
            setActiveStory(s => ({ ...s, currentIndex: s.currentIndex + 1 }));
            return 0;
          } else {
            setActiveStory(null);
            return 100;
          }
        }
        return prev + 2;
      });
    }, 100);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeStory?.userPin, activeStory?.currentIndex]);

  /* ── Mark Status Viewed on Slide View ────────────────────────────────── */
  useEffect(() => {
    if (!activeStory || !activeStory.statuses) return;
    const curr = activeStory.statuses[activeStory.currentIndex];
    if (curr && curr._id && activeStory.userPin !== user?.pin) {
      markStatusAsViewed(curr._id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeStory?.currentIndex, activeStory?.statuses, activeStory?.userPin, user?.pin]);

  /* ══════════════════════════════════════════════════════════════════════
     INIT: Load E2EE + Connections
     ══════════════════════════════════════════════════════════════════════ */
  useEffect(() => {
    initE2EE(user.pin, user.recoveryMnemonic);
    const savedConnections = safeSessionStorage.getItem('ghostping_connections');
    if (savedConnections) setConnections(JSON.parse(savedConnections));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ── Theme Application Effect ────────────────────────────────────────── */
  useEffect(() => {
    const cls = `theme-${activeTheme} mode-${isDarkMode ? 'dark' : 'light'}`;
    document.documentElement.className = cls;
    if (document.body) document.body.className = cls;
  }, [activeTheme, isDarkMode]);

  /* ── Theme Handlers ──────────────────────────────────────────────────── */
  const handleThemeChange = (themeName) => {
    setActiveTheme(themeName);
    safeLocalStorage.setItem('ghostping_theme', themeName);
  };
  const handleModeChange = (dark) => {
    setIsDarkMode(dark);
    safeLocalStorage.setItem('ghostping_mode', String(dark));
  };

  /* ── Browser Tab Title ──────────────────────────────────────────────── */
  useEffect(() => {
    const total = totalUnreadChats + totalUnreadGroups;
    document.title = total > 0 ? `(${total}) GhostPing — Secure Ghost Chat` : 'GhostPing — Secure Ghost Chat';
  }, [totalUnreadChats, totalUnreadGroups]);

  /* ── QR Code Generation ─────────────────────────────────────────────── */
  useEffect(() => {
    if (user && user.pin) {
      const darkColor =
        activeTheme === 'cyberpunk' ? '#ff007f' :
          activeTheme === 'midnight' ? '#0D9488' :
            activeTheme === 'ocean' ? '#00d2ff' :
              activeTheme === 'sunset' ? '#f97316' :
                activeTheme === 'amethyst' ? '#a855f7' :
                  activeTheme === 'sakura' ? '#ff75a0' : '#00a884';
      QRCode.toDataURL(user.pin, { margin: 2, scale: 6, color: { dark: darkColor, light: isDarkMode ? '#111b21' : '#ffffff' } })
        .then(url => setQrDataUrl(url))
        .catch(err => console.error('QR Error:', err));
    }
  }, [user, activeTheme, isDarkMode]);

  /* ── Emoji Picker Click Outside ─────────────────────────────────────── */
  useEffect(() => {
    const handler = (e) => {
      if (emojiPickerRef.current && !emojiPickerRef.current.contains(e.target)) setShowEmojiPicker(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  /* ── Reaction Picker Touch / Click Anywhere Outside to Close ───────── */
  useEffect(() => {
    if (!reactionsOpenMessageId) return;
    const handleOutsideInteraction = (e) => {
      if (e.target && e.target.closest && (e.target.closest('.reaction-picker-popup') || e.target.closest('.reaction-toggle-btn'))) {
        return;
      }
      setReactionsOpenMessageId(null);
    };
    document.addEventListener('mousedown', handleOutsideInteraction);
    document.addEventListener('touchstart', handleOutsideInteraction, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handleOutsideInteraction);
      document.removeEventListener('touchstart', handleOutsideInteraction);
    };
  }, [reactionsOpenMessageId]);

  /* ── Auto-Scroll Messages ──────────────────────────────────────────── */
  useEffect(() => { messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  /* ── Slide-to-Reply Drag Handlers ── */
  const handleTouchStart = (e, msg) => {
    if (isBulkSelectMode) return;
    if (e.touches && e.touches.length >= 2) {
      // 2-finger tap on message -> open 3-dots message options menu
      isDraggingRef.current = false;
      dragMsgRef.current = null;
      setDraggedMessageId(null);
      setDragDeltaX(0);
      try { e.preventDefault(); } catch { }
      handleMessageClick(e, msg);
      if (navigator.vibrate) {
        try { navigator.vibrate(20); } catch { }
      }
      return;
    }
    dragStartXRef.current = e.touches[0].clientX;
    isDraggingRef.current = true;
    dragMsgRef.current = msg;
    setDraggedMessageId(msg._id);
    setDragDeltaX(0);
  };

  const handleTouchMove = (e) => {
    if (!isDraggingRef.current || !draggedMessageId || !dragMsgRef.current) return;
    if (e.touches && e.touches.length >= 2) {
      // Second finger touched down -> open 3-dots message options menu
      const currentMsg = dragMsgRef.current;
      isDraggingRef.current = false;
      dragMsgRef.current = null;
      setDraggedMessageId(null);
      setDragDeltaX(0);
      try { e.preventDefault(); } catch { }
      handleMessageClick(e, currentMsg);
      if (navigator.vibrate) {
        try { navigator.vibrate(20); } catch { }
      }
      return;
    }
    const isMe = dragMsgRef.current.senderPin === user.pin;
    const currentX = e.touches[0].clientX;
    const deltaX = currentX - dragStartXRef.current;

    if (isMe) {
      // Sender's own message: drag LEFT towards center
      if (deltaX < 0) {
        setDragDeltaX(Math.max(deltaX, -85));
      } else {
        setDragDeltaX(0);
      }
    } else {
      // Receiver's message: drag RIGHT towards center
      if (deltaX > 0) {
        setDragDeltaX(Math.min(deltaX, 85));
      } else {
        setDragDeltaX(0);
      }
    }
  };

  const handleTouchEnd = (msg) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    if (Math.abs(dragDeltaX) >= 55) {
      setReplyingTo(msg);
      if (navigator.vibrate) {
        try { navigator.vibrate(15); } catch { }
      }
    }
    dragMsgRef.current = null;
    setDraggedMessageId(null);
    setDragDeltaX(0);
  };

  const handleMouseDown = (e, msg) => {
    if (isBulkSelectMode) return;
    if (e.button !== 0) return; // Only left click
    dragStartXRef.current = e.clientX;
    isDraggingRef.current = true;
    dragMsgRef.current = msg;
    setDraggedMessageId(msg._id);
    setDragDeltaX(0);
  };

  useEffect(() => {
    const handleGlobalMouseMove = (e) => {
      if (!isDraggingRef.current || !draggedMessageId || !dragMsgRef.current) return;
      const isMe = dragMsgRef.current.senderPin === user.pin;
      const deltaX = e.clientX - dragStartXRef.current;

      if (isMe) {
        // Sender's own message: drag LEFT towards center
        if (deltaX < 0) {
          setDragDeltaX(Math.max(deltaX, -85));
        } else {
          setDragDeltaX(0);
        }
      } else {
        // Receiver's message: drag RIGHT towards center
        if (deltaX > 0) {
          setDragDeltaX(Math.min(deltaX, 85));
        } else {
          setDragDeltaX(0);
        }
      }
    };

    const handleGlobalMouseUp = () => {
      if (!isDraggingRef.current) return;
      isDraggingRef.current = false;
      const finalMsg = messages.find(m => m._id === draggedMessageId) || dragMsgRef.current;
      if (finalMsg && Math.abs(dragDeltaX) >= 55) {
        setReplyingTo(finalMsg);
        if (navigator.vibrate) {
          try { navigator.vibrate(15); } catch { }
        }
      }
      dragMsgRef.current = null;
      setDraggedMessageId(null);
      setDragDeltaX(0);
    };

    if (draggedMessageId) {
      window.addEventListener('mousemove', handleGlobalMouseMove);
      window.addEventListener('mouseup', handleGlobalMouseUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleGlobalMouseMove);
      window.removeEventListener('mouseup', handleGlobalMouseUp);
    };
  }, [draggedMessageId, dragDeltaX, messages, user?.pin]);

  /* ── Message Status Checkmarks Ticks Renderer ── */
  const renderMessageTicks = (status) => {
    if (status === 'read') {
      return (
        <svg viewBox="0 0 24 24" width="15" height="15" stroke="#34b7f1" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" className="flex-shrink-0" style={{ display: 'inline-block', verticalAlign: 'middle' }}>
          <path d="M18 6L7 17l-5-5" />
          <path d="M22 10l-7.5 7.5-3.5-3.5" />
        </svg>
      );
    } else if (status === 'delivered') {
      return (
        <svg viewBox="0 0 24 24" width="15" height="15" stroke="#8696a0" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" className="flex-shrink-0" style={{ display: 'inline-block', verticalAlign: 'middle' }}>
          <path d="M18 6L7 17l-5-5" />
          <path d="M22 10l-7.5 7.5-3.5-3.5" />
        </svg>
      );
    } else {
      return (
        <svg viewBox="0 0 24 24" width="15" height="15" stroke="#8696a0" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" className="flex-shrink-0" style={{ display: 'inline-block', verticalAlign: 'middle' }}>
          <path d="M20 6L9 17l-5-5" />
        </svg>
      );
    }
  };

  /* ── Video Ref Binding ─────────────────────────────────────────────── */
  useEffect(() => { if (localVideoRef.current && localStream) localVideoRef.current.srcObject = localStream; }, [localStream, callState]);
  useEffect(() => { if (remoteVideoRef.current && remoteStream) remoteVideoRef.current.srcObject = remoteStream; }, [remoteStream, callState]);

  /* ── Call Timeout ──────────────────────────────────────────────────── */
  useEffect(() => {
    let id = null;
    if (callState === 'calling' || callState === 'ringing') {
      id = setTimeout(() => {
        if (callState === 'calling') { handleHangup(); }
        else { handleDeclineCall(); }
      }, 30000);
    }
    return () => { if (id) clearTimeout(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [callState]);

  /* ══════════════════════════════════════════════════════════════════════
     FETCH CONNECTIONS FROM BACKEND (polling)
     ══════════════════════════════════════════════════════════════════════ */
  useEffect(() => {
    if (!user) return;
    const fetchConnections = async () => {
      try {
        const response = await fetch(`${BACKEND_URL}/api/users/${user.pin}/conversations`);
        if (response.ok) {
          const data = await response.json();
          const decrypted = await Promise.all(data.map(conn => decryptLastMessage(conn)));
          setConnections(prev => {
            const merged = decrypted.map(newConn => {
              const existing = (prev || []).find(c => c.conversationId === newConn.conversationId);
              return { ...newConn, unreadCount: existing ? (existing.unreadCount || 0) : (newConn.unreadCount || 0) };
            });
            safeSessionStorage.setItem('ghostping_connections', JSON.stringify(merged));
            return merged;
          });
          setActiveChat(prevActive => {
            if (!prevActive) return null;
            const fresh = decrypted.find(c => c.conversationId === prevActive.conversationId);
            if (fresh) return { ...prevActive, recipient: fresh.recipient, pausedBy: fresh.pausedBy || [] };
            return prevActive;
          });
          if (socketRef.current) data.forEach(conn => socketRef.current.emit('join_conversation', { conversationId: conn.conversationId }));
        }
        const reqResponse = await fetch(`${BACKEND_URL}/api/users/${user.pin}/connection-requests`);
        if (reqResponse.ok) setConnectionRequests(await reqResponse.json());
        const rejResponse = await fetch(`${BACKEND_URL}/api/users/${user.pin}/connection-requests/rejected`);
        if (rejResponse.ok) setRejectedRequests(await rejResponse.json());
      } catch (err) { console.error('Error syncing conversations:', err); }
    };
    fetchConnections();
    const interval = setInterval(fetchConnections, 8000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  /* ══════════════════════════════════════════════════════════════════════
     SOCKET.IO SETUP
     ══════════════════════════════════════════════════════════════════════ */
  useEffect(() => {
    if (!user) return;
    socketRef.current = io(BACKEND_URL);
    socketRef.current.emit('register_session', { pin: user.pin });

    /* ── Incoming Call ── */
    socketRef.current.on('incoming_call', ({ callerPin, callerName, type, groupName }) => {
      const targetConn = (connectionsRef.current || []).find(c => c.recipient && c.recipient.pin === callerPin);
      if (targetConn && targetConn.pausedBy && targetConn.pausedBy.length > 0) return;
      if (callStateRef.current !== 'idle') {
        socketRef.current.emit('call_response', { callerPin, calleePin: user.pin, accept: false, reason: 'busy' });
        return;
      }
      const displayName = groupName ? `${callerName} (Group Call: ${groupName})` : callerName;
      const callId = `call-${Date.now()}`;
      setCallLog(prev => [...prev, { id: callId, partnerName: displayName, partnerPin: callerPin, type, direction: 'incoming', status: 'ringing', startedAt: new Date().toISOString(), duration: null }]);
      activeCallLogIdRef.current = callId;
      setCallState('ringing'); setCallType(type);
      setCallPartner({ pin: callerPin, displayName });
      playIncomingRing();
    });

    /* ── Call Response Received ── */
    socketRef.current.on('call_response_received', async ({ calleePin, accept, reason }) => {
      if (callStateRef.current !== 'calling') return;
      if (accept) {
        stopRingSound();
        setCallState('active');
        callStartTimeRef.current = Date.now();
        setCallLog(prev => prev.map(c => c.id === activeCallLogIdRef.current ? { ...c, status: 'active' } : c));
        await setupPeerConnection(true, calleePin);
      } else {
        stopRingSound();
        const status = reason === 'busy' ? 'missed' : (reason === 'paused' ? 'failed' : 'declined');
        setCallLog(prev => prev.map(c => c.id === activeCallLogIdRef.current ? { ...c, status } : c));
        activeCallLogIdRef.current = null;
        cleanupCall();
      }
    });

    /* ── WebRTC Signal ── */
    socketRef.current.on('webrtc_signal_received', async ({ senderPin, signal }) => {
      if (callStateRef.current !== 'active' && callStateRef.current !== 'calling') return;
      try {
        const pc = peerConnectionRef.current;
        if (!pc) return;

        if (signal.sdp) {
          await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));

          while (pendingIceCandidatesRef.current.length > 0) {
            const cand = pendingIceCandidatesRef.current.shift();
            try { await pc.addIceCandidate(new RTCIceCandidate(cand)); } catch (err) { }
          }

          if (signal.sdp.type === 'offer') {
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            targetPeerPinRef.current = senderPin;
            socketRef.current.emit('webrtc_signal', {
              targetPin: senderPin,
              senderPin: user.pin,
              signal: { sdp: pc.localDescription }
            });
          }
        } else if (signal.candidate) {
          if (pc.remoteDescription && pc.remoteDescription.type) {
            await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
          } else {
            pendingIceCandidatesRef.current.push(signal.candidate);
          }
        }
      } catch (e) {
        console.error('[WebRTC] Signal error:', e);
      }
    });

    socketRef.current.on('hangup_received', () => cleanupCall());

    /* ── Messages ── */
    socketRef.current.on('receive_message', async (msg) => {
      if (!myPrivateKeyRef.current && user?.pin) {
        await initE2EE(user.pin, user.recoveryMnemonic);
      }
      const currentActive = activeChatRef.current;
      let decryptedMsg = msg;
      if (msg.encrypted && msg.iv) {
        const targetConn = (connectionsRef.current || []).find(c => c.conversationId === msg.conversationId);
        const isGroup = (targetConn && targetConn.type === 'group') || (currentActive && currentActive.conversationId === msg.conversationId && currentActive.type === 'group');

        if (isGroup) {
          let gKey = await getGroupKey(msg.conversationId);
          if (gKey) {
            try {
              const pt = await decryptWithGroupKey(msg.text, msg.iv, gKey);
              decryptedMsg = { ...msg, text: pt, decrypted: true };
            } catch (err) {
              decryptedMsg = { ...msg, text: '🔒 [Cannot decrypt]', decrypted: true };
            }
          } else {
            if (socketRef.current && myPrivateKeyRef.current) {
              try {
                const myPubKeyResp = await fetch(`${BACKEND_URL}/api/users/${user.pin}/public-key`);
                const myPubKeyData = await myPubKeyResp.json();
                if (myPubKeyData.publicKey) {
                  socketRef.current.emit('request_group_key', { conversationId: msg.conversationId, requestorPin: user.pin, requestorPublicKey: myPubKeyData.publicKey });
                }
              } catch { }
            }
            decryptedMsg = { ...msg, text: '🔒 [Key unavailable]', decrypted: true };
          }
        } else {
          const otherPin = msg.senderPin === user.pin ? (targetConn ? targetConn.recipient.pin : null) : msg.senderPin;
          if (otherPin) {
            decryptedMsg = await tryDecryptMsg(msg, otherPin);
          }
        }
      }

      const isActive = currentActive && msg.conversationId === currentActive.conversationId;
      // Use spread (not mutation) so the socket payload object is never modified
      if (isActive && msg.senderPin !== user.pin) {
        decryptedMsg = { ...decryptedMsg, status: 'read' };
      }

      if (isActive) {
        setMessages(prev => {
          if (msg.clientMsgId) {
            const idx = prev.findIndex(m => m.clientMsgId === msg.clientMsgId);
            if (idx > -1) { const u = [...prev]; u[idx] = { ...decryptedMsg, sending: false }; return u; }
          }
          if (msg.senderPin === user.pin) {
            const idx = prev.findIndex(m => m.sending && m.text === decryptedMsg.text);
            if (idx > -1) { const u = [...prev]; u[idx] = { ...decryptedMsg, sending: false }; return u; }
          }
          return [...prev, decryptedMsg];
        });
        // Emit mark_read AFTER state update to avoid colliding with the setMessages call above
        if (msg.senderPin !== user.pin) {
          socketRef.current.emit('mark_read', { conversationId: currentActive.conversationId, readerPin: user.pin });
        }
      }
      setConnections(prev => {
        const updated = (prev || []).map(conn => {
          if (conn.conversationId === msg.conversationId) {
            return { ...conn, unreadCount: isActive ? 0 : (conn.unreadCount || 0) + 1, lastMessage: decryptedMsg };
          }
          return conn;
        });
        safeSessionStorage.setItem('ghostping_connections', JSON.stringify(updated));
        return updated;
      });
    });

    socketRef.current.on('message_reacted', ({ messageId, reactions }) => {
      setMessages(prev => prev.map(m => m._id === messageId ? { ...m, reactions } : m));
    });

    socketRef.current.on('message_deleted_everyone', ({ messageId }) => {
      setMessages(prev => prev.map(m => m._id === messageId ? { ...m, text: 'This message was deleted', encrypted: false, iv: null, deletedForEveryone: true } : m));
    });

    socketRef.current.on('group_renamed', ({ conversationId, newName }) => {
      setConnections(prev => (prev || []).map(c => c.conversationId === conversationId ? { ...c, recipient: { ...c.recipient, displayName: newName } } : c));
      setActiveChat(prev => (prev && prev.conversationId === conversationId ? { ...prev, recipient: { ...prev.recipient, displayName: newName } } : prev));
    });

    socketRef.current.on('group_photo_updated', ({ conversationId, profilePhoto }) => {
      setConnections(prev => (prev || []).map(c => c.conversationId === conversationId ? { ...c, recipient: { ...c.recipient, profilePhoto } } : c));
      setActiveChat(prev => (prev && prev.conversationId === conversationId ? { ...prev, recipient: { ...prev.recipient, profilePhoto } } : prev));
      setGroupInfoData(prev => (prev && prev.group && prev.group._id === conversationId ? { ...prev, group: { ...prev.group, profilePhoto } } : prev));
    });

    socketRef.current.on('member_removed', ({ conversationId, removedPin }) => {
      if (removedPin === user.pin) {
        showToast('You were removed from the group by the admin.', 'warning');
        setConnections(prev => (prev || []).filter(c => c.conversationId !== conversationId));
        setActiveChat(prev => (prev && prev.conversationId === conversationId ? null : prev));
        setShowGroupPanel(false);
      } else {
        if (activeChatRef.current && activeChatRef.current.conversationId === conversationId) {
          fetchGroupInfo(conversationId);
        }
      }
    });

    socketRef.current.on('new_connection', async (conn) => {
      const decryptedConn = await decryptLastMessage(conn);
      setConnections(prev => {
        if ((prev || []).some(c => c.conversationId === decryptedConn.conversationId)) return prev;
        socketRef.current.emit('join_conversation', { conversationId: decryptedConn.conversationId });
        const updated = [decryptedConn, ...(prev || [])];
        safeSessionStorage.setItem('ghostping_connections', JSON.stringify(updated));
        return updated;
      });
    });

    socketRef.current.on('connection_request_received', (req) => {
      setConnectionRequests(prev => prev.some(r => r._id === req._id) ? prev : [req, ...prev]);
    });

    socketRef.current.on('connection_request_rejected', ({ recipientPin, recipientName }) => {
      setRejectedRequests(prev => [
        {
          _id: `rejected-${Date.now()}`,
          recipient: { displayName: recipientName, pin: recipientPin },
          createdAt: new Date().toISOString()
        },
        ...prev
      ]);
    });

    socketRef.current.on('connection_removed', ({ conversationId }) => {
      setConnections(prev => { const u = (prev || []).filter(c => c.conversationId !== conversationId); safeSessionStorage.setItem('ghostping_connections', JSON.stringify(u)); return u; });
      setActiveChat(prev => prev && prev.conversationId === conversationId ? null : prev);
    });

    socketRef.current.on('conversation_pause_changed', ({ conversationId, pausedBy }) => {
      setConnections(prev => { const u = (prev || []).map(c => c.conversationId === conversationId ? { ...c, pausedBy } : c); safeSessionStorage.setItem('ghostping_connections', JSON.stringify(u)); return u; });
      setActiveChat(prev => prev && prev.conversationId === conversationId ? { ...prev, pausedBy } : prev);
    });

    socketRef.current.on('contact_info_updated', ({ conversationId, relationship, relationshipNote }) => {
      setActiveChat(prev => (prev && prev.conversationId === conversationId ? {
        ...prev,
        relationship,
        relationshipNote
      } : prev));
      setConnections(prev => {
        const u = (prev || []).map(c => c.conversationId === conversationId ? {
          ...c,
          relationship,
          relationshipNote
        } : c);
        safeSessionStorage.setItem('ghostping_connections', JSON.stringify(u));
        return u;
      });
    });

    socketRef.current.on('messages_read', ({ conversationId, readerPin }) => {
      const currentActive = activeChatRef.current;
      if (currentActive && currentActive.conversationId === conversationId) {
        setMessages(prev => prev.map(m => m.senderPin !== readerPin ? { ...m, status: 'read' } : m));
      }
      setConnections(prev => {
        const updated = (prev || []).map(c => {
          if (c.conversationId === conversationId && c.lastMessage && c.lastMessage.senderPin !== readerPin) {
            return { ...c, lastMessage: { ...c.lastMessage, status: 'read' } };
          }
          return c;
        });
        safeSessionStorage.setItem('ghostping_connections', JSON.stringify(updated));
        return updated;
      });
    });

    socketRef.current.on('messages_delivered', ({ conversationId }) => {
      const currentActive = activeChatRef.current;
      if (currentActive && currentActive.conversationId === conversationId) {
        setMessages(prev => prev.map(m => m.status === 'sent' ? { ...m, status: 'delivered' } : m));
      }
      setConnections(prev => {
        const updated = (prev || []).map(c => {
          if (c.conversationId === conversationId && c.lastMessage && c.lastMessage.status === 'sent') {
            return { ...c, lastMessage: { ...c.lastMessage, status: 'delivered' } };
          }
          return c;
        });
        safeSessionStorage.setItem('ghostping_connections', JSON.stringify(updated));
        return updated;
      });
    });

    socketRef.current.on('user_online', ({ pin }) => setOnlineStatus(prev => ({ ...prev, [pin]: { isOnline: true, lastSeen: null } })));
    socketRef.current.on('user_offline', ({ pin, lastSeen }) => setOnlineStatus(prev => ({ ...prev, [pin]: { isOnline: false, lastSeen } })));
    socketRef.current.on('status_updated', () => fetchStatusFeed());

    /* ── Group E2EE ── */
    socketRef.current.on('group_key_needed', async ({ conversationId, requestorPin, requestorPublicKey }) => {
      const myGroupKey = await getGroupKey(conversationId);
      if (!myGroupKey || !myPrivateKeyRef.current) return;
      try {
        const reqPubKey = await importPublicKey(requestorPublicKey);
        const envelope = await encryptGroupKeyFor(myGroupKey, myPrivateKeyRef.current, reqPubKey, user.pin);
        await fetch(`${BACKEND_URL}/api/groups/${conversationId}/set-member-key`, {
          method: 'PUT', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ memberPin: requestorPin, keyEnvelope: envelope })
        });
        socketRef.current.emit('broadcast_group_key_provided', { conversationId });
      } catch (e) { console.error('[E2EE] Failed to provide group key:', e); }
    });

    socketRef.current.on('group_key_provided', async ({ conversationId }) => {
      delete groupKeyCacheRef.current[conversationId];
      const currentActive = activeChatRef.current;
      if (currentActive && currentActive.conversationId === conversationId && currentActive.type === 'group') {
        try {
          const resp = await fetch(`${BACKEND_URL}/api/messages/${conversationId}`);
          if (resp.ok) {
            const history = await resp.json();
            const gKey = await getGroupKey(conversationId);
            if (gKey) {
              const decrypted = await Promise.all(history.map(async (msg) => {
                if (!msg.encrypted || !msg.iv) return msg;
                try { const pt = await decryptWithGroupKey(msg.text, msg.iv, gKey); return { ...msg, text: pt }; }
                catch { return { ...msg, text: '🔒 [Cannot decrypt]' }; }
              }));
              setMessages(decrypted);
            }
          }
        } catch (e) { console.error('[E2EE] Error re-decrypting after group key received:', e); }
      }
    });

    return () => { if (socketRef.current) socketRef.current.disconnect(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  /* ══════════════════════════════════════════════════════════════════════
     AUDIO RINGTONE
     ══════════════════════════════════════════════════════════════════════ */
  const playOutgoingRing = () => {
    try {
      stopRingSound();
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      ringAudioContextRef.current = ctx;
      const osc1 = ctx.createOscillator(), osc2 = ctx.createOscillator(), gain = ctx.createGain();
      osc1.frequency.value = 440; osc2.frequency.value = 480;
      gain.gain.setValueAtTime(0, ctx.currentTime);
      osc1.connect(gain); osc2.connect(gain); gain.connect(ctx.destination);
      osc1.start(); osc2.start();
      ringOscillatorsRef.current = [osc1, osc2, gain];
      let t = ctx.currentTime;
      for (let i = 0; i < 20; i++) { gain.gain.setValueAtTime(0.08, t); gain.gain.setValueAtTime(0, t + 1.2); t += 3; }
    } catch (e) { console.warn('Audio error:', e); }
  };

  const playIncomingRing = () => {
    try {
      stopRingSound();
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      ringAudioContextRef.current = ctx;
      const osc1 = ctx.createOscillator(), osc2 = ctx.createOscillator(), gain = ctx.createGain();
      osc1.frequency.value = 550; osc2.frequency.value = 650;
      gain.gain.setValueAtTime(0, ctx.currentTime);
      osc1.connect(gain); osc2.connect(gain); gain.connect(ctx.destination);
      osc1.start(); osc2.start();
      ringOscillatorsRef.current = [osc1, osc2, gain];
      let t = ctx.currentTime;
      for (let i = 0; i < 20; i++) { gain.gain.setValueAtTime(0.12, t); gain.gain.setValueAtTime(0, t + 1.5); t += 3.5; }
    } catch (e) { console.warn('Audio error:', e); }
  };

  const stopRingSound = () => {
    ringOscillatorsRef.current.forEach(node => { try { node.disconnect(); node.stop(); } catch { } });
    ringOscillatorsRef.current = [];
    if (ringAudioContextRef.current) { try { ringAudioContextRef.current.close(); } catch { } ringAudioContextRef.current = null; }
  };

  /* ══════════════════════════════════════════════════════════════════════
     WEBRTC CALLS
     ══════════════════════════════════════════════════════════════════════ */
  const setupPeerConnection = async (isCaller, targetPin) => {
    const finalTargetPin = targetPin || (callPartnerRef.current ? callPartnerRef.current.pin : null);
    if (!finalTargetPin) {
      console.error('[WebRTC] Cannot setup peer connection without targetPin');
      return;
    }
    targetPeerPinRef.current = finalTargetPin;
    pendingIceCandidatesRef.current = [];

    try {
      if (peerConnectionRef.current) {
        try { peerConnectionRef.current.close(); } catch { }
        peerConnectionRef.current = null;
      }

      const pc = new RTCPeerConnection({
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
          { urls: 'stun:stun2.l.google.com:19302' },
          { urls: 'stun:stun3.l.google.com:19302' },
          { urls: 'stun:stun4.l.google.com:19302' }
        ]
      });
      peerConnectionRef.current = pc;

      pc.onicecandidate = (event) => {
        if (event.candidate && socketRef.current && targetPeerPinRef.current) {
          socketRef.current.emit('webrtc_signal', {
            targetPin: targetPeerPinRef.current,
            senderPin: user.pin,
            signal: { candidate: event.candidate }
          });
        }
      };

      pc.ontrack = (event) => {
        if (event.streams && event.streams[0]) {
          setRemoteStream(event.streams[0]);
          remoteStreamRef.current = event.streams[0];
        }
      };

      pc.oniceconnectionstatechange = () => {
        console.log('[WebRTC ICE State]:', pc.iceConnectionState);
        if (pc.iceConnectionState === 'failed') {
          pc.restartIce();
        }
      };

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach(track => pc.addTrack(track, localStreamRef.current));
      }

      if (isCaller) {
        const offer = await pc.createOffer({
          offerToReceiveAudio: true,
          offerToReceiveVideo: true
        });
        await pc.setLocalDescription(offer);
        socketRef.current.emit('webrtc_signal', {
          targetPin: targetPeerPinRef.current,
          senderPin: user.pin,
          signal: { sdp: pc.localDescription }
        });
      }
    } catch (e) {
      console.error('[WebRTC] Peer connection setup error:', e);
    }
  };

  const formatCallDuration = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

  const getMediaStream = async (type) => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(t => { try { t.stop(); } catch { } });
      localStreamRef.current = null;
    }
    try {
      return await navigator.mediaDevices.getUserMedia({ audio: true, video: type === 'video' });
    } catch (primaryErr) {
      console.warn('[WebRTC] Primary getUserMedia failed:', primaryErr);
      if (type === 'video') {
        try {
          console.log('[WebRTC] Video access failed, falling back to audio-only stream');
          return await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        } catch (fallbackErr) {
          throw fallbackErr;
        }
      }
      throw primaryErr;
    }
  };

  const cleanupCall = (logStatus = null) => {
    stopRingSound();
    if (activeCallLogIdRef.current && callStartTimeRef.current) {
      const secs = Math.round((Date.now() - callStartTimeRef.current) / 1000);
      setCallLog(prev => prev.map(c => c.id === activeCallLogIdRef.current ? { ...c, status: logStatus || 'completed', duration: secs > 0 ? formatCallDuration(secs) : null } : c));
    } else if (activeCallLogIdRef.current && logStatus) {
      setCallLog(prev => prev.map(c => c.id === activeCallLogIdRef.current ? { ...c, status: logStatus } : c));
    }
    callStartTimeRef.current = null; activeCallLogIdRef.current = null;
    targetPeerPinRef.current = null; pendingIceCandidatesRef.current = [];
    if (localStreamRef.current) { localStreamRef.current.getTracks().forEach(t => { try { t.stop(); } catch { } }); localStreamRef.current = null; }
    setLocalStream(null); remoteStreamRef.current = null; setRemoteStream(null);
    if (peerConnectionRef.current) { try { peerConnectionRef.current.close(); } catch { } peerConnectionRef.current = null; }
    setCallState('idle'); setCallType('voice'); setCallPartner(null); setIsMicMuted(false); setIsCamOff(false);
  };

  const handleStartCall = async (type) => {
    if (!activeChat) return;
    if (activeChat.type !== 'group' && activeChat.pausedBy && activeChat.pausedBy.length > 0) {
      showToast('Cannot place a call while this connection is temporarily paused.', 'warning');
      return;
    }
    const partner = activeChat.recipient;
    const callId = `call-${Date.now()}`;
    setCallLog(prev => [...prev, { id: callId, partnerName: partner.displayName, partnerPin: partner.pin, type, direction: 'outgoing', status: 'calling', startedAt: new Date().toISOString(), duration: null }]);
    activeCallLogIdRef.current = callId;
    try {
      const stream = await getMediaStream(type);
      setLocalStream(stream); localStreamRef.current = stream;
      setCallState('calling'); setCallType(type); setCallPartner(partner); playOutgoingRing();

      if (activeChat.type === 'group') {
        let targetPins = [];
        if (activeChat.participants && activeChat.participants.length > 0) {
          targetPins = activeChat.participants.filter(p => p !== user.pin);
        } else {
          try {
            const resp = await fetch(`${BACKEND_URL}/api/groups/${activeChat.conversationId}/info`);
            if (resp.ok) {
              const data = await resp.json();
              targetPins = (data.members || []).map(m => m.pin).filter(p => p !== user.pin);
            }
          } catch (e) {
            console.error('Error fetching group members for call:', e);
          }
        }

        if (targetPins.length === 0) {
          showToast('No other members in this group to call.', 'info');
          cleanupCall();
          return;
        }

        targetPins.forEach(pin => {
          socketRef.current.emit('call_user', {
            targetPin: pin,
            callerPin: user.pin,
            callerName: user.displayName,
            type,
            groupId: activeChat.conversationId,
            groupName: activeChat.recipient.displayName
          });
        });
      } else {
        socketRef.current.emit('call_user', { targetPin: partner.pin, callerPin: user.pin, callerName: user.displayName, type });
      }
    } catch (err) {
      console.error('[WebRTC] Cannot access media devices:', err);
      showToast('Could not access microphone/camera. Please check browser permissions.', 'error');
      setCallLog(prev => prev.map(c => c.id === callId ? { ...c, status: 'missed' } : c));
      activeCallLogIdRef.current = null;
      cleanupCall();
    }
  };

  const handleAcceptCall = async () => {
    stopRingSound(); if (!callPartner) return;
    callStartTimeRef.current = Date.now();
    if (activeCallLogIdRef.current) setCallLog(prev => prev.map(c => c.id === activeCallLogIdRef.current ? { ...c, status: 'active' } : c));
    try {
      const stream = await getMediaStream(callType);
      setLocalStream(stream); localStreamRef.current = stream;
      setCallState('active');
      const targetUserPin = callPartner.pin;
      socketRef.current.emit('call_response', { callerPin: targetUserPin, calleePin: user.pin, accept: true });
      await setupPeerConnection(false, targetUserPin);
    } catch (err) {
      console.error('[WebRTC] Cannot access media devices on accept:', err);
      showToast('Could not access microphone/camera. Call declined.', 'error');
      socketRef.current.emit('call_response', { callerPin: callPartner.pin, calleePin: user.pin, accept: false, reason: 'declined' });
      cleanupCall('declined');
    }
  };

  const handleDeclineCall = () => {
    stopRingSound();
    if (callPartner && socketRef.current) socketRef.current.emit('call_response', { callerPin: callPartner.pin, calleePin: user.pin, accept: false, reason: 'declined' });
    cleanupCall('declined');
  };

  const handleHangup = () => {
    stopRingSound();
    const targetPin = targetPeerPinRef.current || (callPartner ? callPartner.pin : null);
    if (targetPin && socketRef.current) socketRef.current.emit('hangup', { targetPin, senderPin: user.pin });
    cleanupCall('completed');
  };

  const handleToggleMic = () => {
    if (localStreamRef.current) {
      const tracks = localStreamRef.current.getAudioTracks();
      if (tracks.length > 0) { const next = !isMicMuted; tracks[0].enabled = !next; setIsMicMuted(next); }
    }
  };

  const handleToggleCam = () => {
    if (localStreamRef.current) {
      const tracks = localStreamRef.current.getVideoTracks();
      if (tracks.length > 0) { const next = !isCamOff; tracks[0].enabled = !next; setIsCamOff(next); }
    }
  };

  /* ══════════════════════════════════════════════════════════════════════
     API ACTION HANDLERS
     ══════════════════════════════════════════════════════════════════════ */

  /* ── Open Conversation ── */
  const openConversation = async (conn) => {
    setActiveChat(conn);
    setConnections(prev => { const u = (prev || []).map(c => c.conversationId === conn.conversationId ? { ...c, unreadCount: 0 } : c); safeSessionStorage.setItem('ghostping_connections', JSON.stringify(u)); return u; });
    // Note: mark_read is handled server-side by the ?pin= param below — no duplicate socket emit needed here

    try {
      if (!myPrivateKeyRef.current && user?.pin) {
        await initE2EE(user.pin, user.recoveryMnemonic);
      }
      const resp = await fetch(`${BACKEND_URL}/api/messages/${conn.conversationId}?pin=${user.pin}`);
      if (resp.ok) {
        const history = await resp.json();
        if (conn.type === 'personal' && myPrivateKeyRef.current) {
          const otherPin = conn.recipient.pin;
          const dec = await Promise.all(history.map(msg => tryDecryptMsg(msg, msg.senderPin === user.pin ? otherPin : msg.senderPin)));
          setMessages(dec);
        } else if (conn.type === 'group') {
          const gKey = await getGroupKey(conn.conversationId);
          if (gKey) {
            const dec = await Promise.all(history.map(async msg => {
              if (!msg.encrypted || !msg.iv) return msg;
              try { return { ...msg, text: await decryptWithGroupKey(msg.text, msg.iv, gKey) }; }
              catch { return { ...msg, text: '🔒 [Cannot decrypt]' }; }
            }));
            setMessages(dec);
          } else setMessages(history);
        } else setMessages(history);
      }
    } catch (err) { console.error('Error loading messages:', err); }
  };

  /* ── Send Message ── */
  const handleSendMessage = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!messageText.trim() || !activeChat) return;
    const plaintext = messageText.trim();
    const replyId = replyingTo ? replyingTo._id : null;
    setMessageText('');
    setReplyingTo(null);
    if (messageInputRef.current) {
      messageInputRef.current.style.height = 'auto';
    }
    const tempId = `temp-${Date.now()}-${Math.random()}`;
    const tempMsg = { _id: tempId, clientMsgId: tempId, conversationId: activeChat.conversationId, senderPin: user.pin, senderName: user.displayName || user.pin, text: plaintext, timestamp: new Date().toISOString(), sending: true, replyTo: replyId, reactions: [] };
    setMessages(prev => [...prev, tempMsg]);
    if (!myPrivateKeyRef.current && user?.pin) {
      await initE2EE(user.pin, user.recoveryMnemonic);
    }
    if (myPrivateKeyRef.current) {
      try {
        if (activeChat.type === 'personal') {
          let theirPubKey = await getOrFetchPublicKey(activeChat.recipient.pin, false);
          if (!theirPubKey) {
            theirPubKey = await getOrFetchPublicKey(activeChat.recipient.pin, true);
          }
          if (theirPubKey) {
            const sharedKey = await deriveSharedKey(myPrivateKeyRef.current, theirPubKey);
            const { encryptedText, iv } = await encryptMessage(plaintext, sharedKey);
            socketRef.current.emit('send_message', { conversationId: activeChat.conversationId, senderPin: user.pin, text: encryptedText, iv, encrypted: true, replyTo: replyId, clientMsgId: tempId });
            return;
          }
        } else if (activeChat.type === 'group') {
          let gKey = await getGroupKey(activeChat.conversationId);
          if (gKey) {
            const { encryptedText, iv } = await encryptWithGroupKey(plaintext, gKey);
            socketRef.current.emit('send_message', { conversationId: activeChat.conversationId, senderPin: user.pin, text: encryptedText, iv, encrypted: true, replyTo: replyId, clientMsgId: tempId });
            return;
          }
        }
      } catch (e) { console.error('[E2EE] Encryption failed, falling back:', e); }
    }
    socketRef.current.emit('send_message', { conversationId: activeChat.conversationId, senderPin: user.pin, text: plaintext, replyTo: replyId, clientMsgId: tempId });
  };

  /* ── Connect to User ── */
  const handleConnect = async (e) => {
    e.preventDefault();
    if (!recipientPinInput.trim()) return;
    const pinFormatted = recipientPinInput.trim().toUpperCase();
    const alreadyConnected = (connections || []).find(c => c.recipient.pin === pinFormatted && c.type === 'personal');
    if (alreadyConnected) { openConversation(alreadyConnected); setRecipientPinInput(''); setActiveTab('chats'); return; }
    try {
      const resp = await fetch(`${BACKEND_URL}/api/users/connect`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ senderPin: user.pin, recipientPin: pinFormatted }) });
      const data = await resp.json();
      if (resp.ok) {
        if (data.status === 'pending') {
          setRequestSentInfo({ pin: pinFormatted });
          setRecipientPinInput('');
          return;
        }
        const newConn = { conversationId: data.conversationId, type: 'personal', recipient: data.recipient };
        const updated = [newConn, ...(connections || [])];
        setConnections(updated); safeSessionStorage.setItem('ghostping_connections', JSON.stringify(updated));
        if (socketRef.current) socketRef.current.emit('join_conversation', { conversationId: data.conversationId });
        openConversation(newConn); setRecipientPinInput(''); setActiveTab('chats');
        showToast(`Connected with ${data.recipient.displayName || pinFormatted}!`, 'success');
      } else {
        showToast(data.error || 'Connection failed', 'error');
      }
    } catch (err) {
      showToast('Error establishing conversation', 'error');
    }
  };

  /* ── Scanned PIN ── */
  const handleScannedPin = async (scannedText) => {
    if (!scannedText) return;
    stopScanning();
    const pinFormatted = scannedText.trim().toUpperCase();
    const pinRegex = /^[A-Z2-9]{4}-[A-Z2-9]{4}$/;
    if (!pinRegex.test(pinFormatted)) {
      showToast(`Invalid QR code PIN format: "${scannedText}"`, 'warning');
      return;
    }
    if (pinFormatted === user.pin) {
      showToast('You cannot connect with your own PIN.', 'warning');
      return;
    }
    const alreadyConnected = (connections || []).find(c => c.recipient.pin === pinFormatted && c.type === 'personal');
    if (alreadyConnected) { openConversation(alreadyConnected); return; }
    try {
      const resp = await fetch(`${BACKEND_URL}/api/users/connect`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ senderPin: user.pin, recipientPin: pinFormatted }) });
      const data = await resp.json();
      if (resp.ok) {
        if (data.status === 'pending') {
          setRequestSentInfo({ pin: pinFormatted });
          return;
        }
        const newConn = { conversationId: data.conversationId, type: 'personal', recipient: data.recipient };
        const updated = [newConn, ...(connections || [])];
        setConnections(updated); safeSessionStorage.setItem('ghostping_connections', JSON.stringify(updated));
        if (socketRef.current) socketRef.current.emit('join_conversation', { conversationId: data.conversationId });
        openConversation(newConn); setActiveTab('chats');
        showToast(`Connected with ${data.recipient.displayName || pinFormatted}!`, 'success');
      } else {
        showToast(data.error || 'Connection failed', 'error');
      }
    } catch (err) {
      showToast('Error establishing conversation with scanned PIN', 'error');
    }
  };
  handleScannedPinRef.current = handleScannedPin;

  /* ── QR Scanner lifecycle ── */
  useEffect(() => {
    let html5QrCode = null;
    if (showScanner) {
      const timer = setTimeout(() => {
        try {
          html5QrCode = new Html5Qrcode('qr-scanner-view');
          scannerRef.current = html5QrCode;
          html5QrCode.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 220, height: 220 } },
            (msg) => { if (handleScannedPinRef.current) handleScannedPinRef.current(msg); },
            () => { }
          ).catch(() => { showToast('Could not start camera scanner. Please grant camera permission.', 'error'); setShowScanner(false); });
        } catch (e) { console.error('Scanner init error:', e); }
      }, 300);
      return () => { clearTimeout(timer); if (html5QrCode && html5QrCode.isScanning) html5QrCode.stop().catch(() => { }); };
    }
  }, [showScanner]);

  const stopScanning = () => {
    if (scannerRef.current) {
      if (scannerRef.current.isScanning) scannerRef.current.stop().then(() => { scannerRef.current = null; setShowScanner(false); }).catch(() => setShowScanner(false));
      else setShowScanner(false);
    } else setShowScanner(false);
  };

  /* ── Request Respond ── */
  const handleRequestRespond = async (requestId, action) => {
    try {
      const resp = await fetch(`${BACKEND_URL}/api/users/connection-requests/${requestId}/respond`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) });
      if (resp.ok) {
        setConnectionRequests(prev => prev.filter(r => r._id !== requestId));
        showToast(action === 'accept' ? 'Connection request accepted!' : 'Connection request declined.', 'success');
      } else {
        showToast('Failed to respond to request.', 'error');
      }
    } catch (err) {
      showToast('Error responding to connection request.', 'error');
    }
  };

  /* ── Dismiss Rejected Request ── */
  const handleDismissRejectedRequest = async (requestId) => {
    try {
      const resp = await fetch(`${BACKEND_URL}/api/users/connection-requests/${requestId}`, { method: 'DELETE' });
      if (resp.ok) {
        setRejectedRequests(prev => prev.filter(r => r._id !== requestId));
      }
    } catch (err) {
      console.error('Error dismissing rejected request:', err);
    }
  };

  /* ── Disconnect ── */
  const handleDisconnect = (conversationId, bypassConfirm = false) => {
    if (!bypassConfirm) {
      const conn = (connections || []).find(c => c.conversationId === conversationId) || activeChat;
      const isGroup = conn?.type === 'group';
      showConfirmDialog({
        title: isGroup ? 'Leave Group?' : 'Delete Conversation?',
        message: isGroup
          ? 'Are you sure you want to leave this group? You will stop receiving messages.'
          : 'Are you sure? This will permanently delete this conversation and all its messages for you.',
        confirmText: isGroup ? 'Leave Group' : 'Delete',
        cancelText: 'Cancel',
        danger: true,
        onConfirm: () => performDisconnect(conversationId)
      });
      return;
    }
    performDisconnect(conversationId);
  };

  const performDisconnect = async (conversationId) => {
    try {
      const resp = await fetch(`${BACKEND_URL}/api/users/${user.pin}/conversations/${conversationId}`, { method: 'DELETE' });
      if (resp.ok) {
        setConnections(prev => { const u = (prev || []).filter(c => c.conversationId !== conversationId); safeSessionStorage.setItem('ghostping_connections', JSON.stringify(u)); return u; });
        setActiveChat(null);
        showToast('Conversation deleted.', 'info');
      } else {
        showToast('Failed to disconnect from conversation.', 'error');
      }
    } catch (err) {
      showToast('Error disconnecting from conversation.', 'error');
    }
  };

  /* ── Pause Connection ── */
  const togglePauseConnection = async () => {
    if (!activeChat) return;
    const isCurrentlyPaused = activeChat.pausedBy?.includes(user.pin);
    try {
      const resp = await fetch(`${BACKEND_URL}/api/conversations/${activeChat.conversationId}/pause`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: user.pin, pause: !isCurrentlyPaused }) });
      if (resp.ok) {
        const data = await resp.json();
        setActiveChat(prev => ({ ...prev, pausedBy: data.pausedBy }));
        setConnections(prev => { const u = (prev || []).map(c => c.conversationId === activeChat.conversationId ? { ...c, pausedBy: data.pausedBy } : c); safeSessionStorage.setItem('ghostping_connections', JSON.stringify(u)); return u; });
        showToast(!isCurrentlyPaused ? 'Connection paused.' : 'Connection resumed.', 'info');
      }
    } catch (err) {
      showToast('Error updating connection state.', 'error');
    }
  };

  const togglePauseConnectionFor = async (conversationId, pausedByList) => {
    const isCurrentlyPaused = pausedByList?.includes(user.pin);
    try {
      const resp = await fetch(`${BACKEND_URL}/api/conversations/${conversationId}/pause`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: user.pin, pause: !isCurrentlyPaused }) });
      if (resp.ok) {
        const data = await resp.json();
        if (activeChat && activeChat.conversationId === conversationId) setActiveChat(prev => ({ ...prev, pausedBy: data.pausedBy }));
        setConnections(prev => { const u = (prev || []).map(c => c.conversationId === conversationId ? { ...c, pausedBy: data.pausedBy } : c); safeSessionStorage.setItem('ghostping_connections', JSON.stringify(u)); return u; });
        showToast(!isCurrentlyPaused ? 'Connection paused.' : 'Connection resumed.', 'info');
      }
    } catch (err) {
      showToast('Error updating connection state.', 'error');
    }
  };

  /* ── Presence ── */
  const fetchUserStatus = async (pin) => {
    try {
      const resp = await fetch(`${BACKEND_URL}/api/users/${pin}/status`);
      if (resp.ok) { const data = await resp.json(); setOnlineStatus(prev => ({ ...prev, [pin]: data })); }
    } catch { }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (activeChat && activeChat.type === 'personal' && activeChat.recipient) fetchUserStatus(activeChat.recipient.pin); }, [activeChat?.conversationId]);

  /* ── Contact Panel ── */
  const handleOpenContactPanel = () => {
    if (!activeChat || activeChat.type !== 'personal') return;
    setRenameInput(activeChat.nickname || '');
    setRelationshipInput(activeChat.relationship || '');
    setRelationshipNoteInput(activeChat.relationshipNote || '');
    setShowContactPanel(true);
  };

  const handleSaveContactInfo = async (overrides = {}) => {
    if (!activeChat || contactSaving) return;
    setContactSaving(true);
    const nicknameVal = 'nickname' in overrides ? overrides.nickname : renameInput;
    const relVal = 'relationship' in overrides ? overrides.relationship : relationshipInput;
    const noteVal = 'relationshipNote' in overrides ? overrides.relationshipNote : relationshipNoteInput;
    try {
      const resp = await fetch(`${BACKEND_URL}/api/conversations/${activeChat.conversationId}/contact-info`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pin: user.pin,
          nickname: nicknameVal,
          relationship: relVal,
          relationshipNote: noteVal
        })
      });
      if (resp.ok) {
        const data = await resp.json();
        setActiveChat(prev => prev ? {
          ...prev,
          nickname: data.nickname,
          relationship: data.relationship,
          relationshipNote: data.relationshipNote
        } : prev);
        setConnections(prev => {
          const u = (prev || []).map(c => c.conversationId === activeChat.conversationId ? {
            ...c,
            nickname: data.nickname,
            relationship: data.relationship,
            relationshipNote: data.relationshipNote
          } : c);
          safeSessionStorage.setItem('ghostping_connections', JSON.stringify(u));
          return u;
        });
        showToast('Contact info saved!', 'success');
      }
    } catch { } finally { setContactSaving(false); }
  };

  /* ── Create Group ── */
  const handleCreateGroup = async (e) => {
    e.preventDefault();
    if (!newGroupName.trim()) return;
    try {
      const resp = await fetch(`${BACKEND_URL}/api/groups/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ groupName: newGroupName.trim(), creatorPin: user.pin })
      });
      const data = await resp.json();
      if (resp.ok) {
        const newConn = { conversationId: data.conversationId, type: 'group', recipient: data.recipient };
        const updated = [newConn, ...(connections || [])];
        setConnections(updated);
        safeSessionStorage.setItem('ghostping_connections', JSON.stringify(updated));
        if (socketRef.current) socketRef.current.emit('join_conversation', { conversationId: data.conversationId });

        if (!myPrivateKeyRef.current && user?.pin) {
          await initE2EE(user.pin, user.recoveryMnemonic);
        }

        if (myPrivateKeyRef.current) {
          try {
            const myPubKeyResp = await fetch(`${BACKEND_URL}/api/users/${user.pin}/public-key`);
            const myPubKeyData = await myPubKeyResp.json();
            let myPubKey = myPubKeyData.publicKey ? await importPublicKey(myPubKeyData.publicKey) : null;
            if (!myPubKey && myPrivateKeyRef.current) {
              myPubKey = await getPublicKeyFromPrivateKey(myPrivateKeyRef.current);
            }
            if (myPubKey) {
              const gKey = await generateGroupKey();
              const envelope = await encryptGroupKeyForSelf(gKey, myPubKey);
              await fetch(`${BACKEND_URL}/api/groups/${data.conversationId}/set-member-key`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ memberPin: user.pin, keyEnvelope: envelope })
              });
              groupKeyCacheRef.current[data.conversationId] = gKey;
            }
          } catch (e) { console.error('[E2EE] Failed to init group key:', e); }
        }
        setShowCreateGroup(false);
        setNewGroupName('');
        openConversation(newConn);
        setActiveTab('communities');
        showToast(`Group "${newConn.recipient.displayName}" created!`, 'success');
      } else {
        showToast(data.error || 'Failed to create group', 'error');
      }
    } catch (err) {
      console.error('Group creation error:', err);
      showToast('Error creating group chat. Server might be restarting.', 'error');
    }
  };

  /* ── Join Group ── */
  const handleJoinGroup = async (e) => {
    e.preventDefault();
    if (!joinGroupPin.trim()) return;
    try {
      const resp = await fetch(`${BACKEND_URL}/api/groups/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ groupPin: joinGroupPin.trim().toUpperCase(), userPin: user.pin })
      });
      const data = await resp.json();
      if (resp.ok) {
        const newConn = { conversationId: data.conversationId, type: 'group', recipient: data.recipient };
        setConnections(prev => {
          if ((prev || []).some(c => c.conversationId === data.conversationId)) return prev;
          const u = [newConn, ...(prev || [])];
          safeSessionStorage.setItem('ghostping_connections', JSON.stringify(u));
          return u;
        });
        if (socketRef.current) {
          socketRef.current.emit('join_conversation', { conversationId: data.conversationId });
          if (!myPrivateKeyRef.current && user?.pin) {
            await initE2EE(user.pin, user.recoveryMnemonic);
          }
          if (myPrivateKeyRef.current) {
            try {
              const myPubKeyResp = await fetch(`${BACKEND_URL}/api/users/${user.pin}/public-key`);
              const myPubKeyData = await myPubKeyResp.json();
              if (myPubKeyData.publicKey) socketRef.current.emit('request_group_key', { conversationId: data.conversationId, requestorPin: user.pin, requestorPublicKey: myPubKeyData.publicKey });
            } catch { }
          }
        }
        setShowJoinGroup(false);
        setJoinGroupPin('');
        openConversation(newConn);
        setActiveTab('communities');
        showToast(`Joined group "${data.recipient?.displayName || joinGroupPin}"!`, 'success');
      } else {
        showToast(data.error || 'Failed to join group. Check the PIN.', 'error');
      }
    } catch (err) {
      showToast('Error joining group chat', 'error');
    }
  };

  /* ── Profile Update ── */
  const handleUpdateProfile = async (e) => {
    e.preventDefault(); if (!tempDisplayName.trim()) return;
    setLoading(true); setProfileMsg('');
    try {
      const resp = await fetch(`${BACKEND_URL}/api/users/${user.pin}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ displayName: tempDisplayName }) });
      const data = await resp.json();
      if (resp.ok) {
        safeSessionStorage.setItem('ghostping_user', JSON.stringify(data.user));
        if (onUpdateUser) onUpdateUser(data.user);
        setProfileMsg('✅ Profile updated!');
        showToast('Profile display name updated!', 'success');
        setTimeout(() => setProfileMsg(''), 3000);
      }
      else setProfileMsg(`❌ ${data.error || 'Failed to update'}`);
    } catch { setProfileMsg('❌ Server error'); } finally { setLoading(false); }
  };

  /* ── Photo Upload ── */
  const handlePhotoUpload = (e) => {
    const file = e.target.files[0]; if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      showToast('Please select an image smaller than 2MB.', 'warning');
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxDim = 150; let { width, height } = img;
        if (width > height) { if (width > maxDim) { height = Math.round(height * maxDim / width); width = maxDim; } }
        else { if (height > maxDim) { width = Math.round(width * maxDim / height); height = maxDim; } }
        canvas.width = width; canvas.height = height;
        canvas.getContext('2d').drawImage(img, 0, 0, width, height);
        saveProfilePhoto(canvas.toDataURL('image/jpeg', 0.75));
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  };

  const handleRemovePhoto = () => {
    showConfirmDialog({
      title: 'Remove Profile Photo?',
      message: 'Are you sure you want to remove your profile picture? Default avatar initials will be shown instead.',
      confirmText: 'Remove',
      cancelText: 'Cancel',
      danger: true,
      onConfirm: () => saveProfilePhoto(null)
    });
  };

  const saveProfilePhoto = async (base64Data) => {
    setLoading(true); setProfileMsg('');
    try {
      const resp = await fetch(`${BACKEND_URL}/api/users/${user.pin}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ displayName: tempDisplayName, profilePhoto: base64Data }) });
      const data = await resp.json();
      if (resp.ok) {
        safeSessionStorage.setItem('ghostping_user', JSON.stringify(data.user));
        if (onUpdateUser) onUpdateUser(data.user);
        setProfileMsg('✅ Profile photo updated!');
        showToast(base64Data ? 'Profile photo updated!' : 'Profile photo removed.', 'success');
        setTimeout(() => setProfileMsg(''), 3000);
      }
      else setProfileMsg(`❌ ${data.error || 'Failed to update photo'}`);
    } catch { setProfileMsg('❌ Server error'); } finally { setLoading(false); }
  };

  /* ── Privacy Toggle ── */
  const handleTogglePrivacy = async () => {
    const originalIsPrivate = user.isPrivate;
    const targetIsPrivate = !originalIsPrivate;

    // 1. Optimistic Update (Immediate UI reaction)
    const updated = { ...user, isPrivate: targetIsPrivate };
    safeSessionStorage.setItem('ghostping_user', JSON.stringify(updated));
    if (onUpdateUser) onUpdateUser(updated);

    try {
      const resp = await fetch(`${BACKEND_URL}/api/users/${user.pin}/privacy`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isPrivate: targetIsPrivate })
      });

      if (!resp.ok) {
        // Revert on failure
        const reverted = { ...user, isPrivate: originalIsPrivate };
        safeSessionStorage.setItem('ghostping_user', JSON.stringify(reverted));
        if (onUpdateUser) onUpdateUser(reverted);
        showToast('Failed to update privacy settings.', 'error');
      } else {
        showToast(targetIsPrivate ? 'Account set to Private.' : 'Account set to Public.', 'info');
      }
    } catch {
      // Revert on error
      const reverted = { ...user, isPrivate: originalIsPrivate };
      safeSessionStorage.setItem('ghostping_user', JSON.stringify(reverted));
      if (onUpdateUser) onUpdateUser(reverted);
      showToast('Error updating privacy settings.', 'error');
    }
  };

  /* ── Delete Account ── */
  const handleConfirmDeleteAccount = async () => {
    if (deleteConfirmText !== 'DELETE') return;
    setDeleteLoading(true);
    try {
      const resp = await fetch(`${BACKEND_URL}/api/users/${user.pin}/delete-account`, { method: 'DELETE' });
      if (resp.ok) {
        safeSessionStorage.clear(); safeLocalStorage.removeItem('ghostping_theme');
        if (user?.pin) removePrivateKey(user.pin);
        onLogout();
      }
    } catch { setDeleteLoading(false); }
  };

  /* ── Clipboard Helpers ── */
  const copyToClipboard = () => { navigator.clipboard.writeText(user.pin); setCopyPinStatus('Copied!'); setTimeout(() => setCopyPinStatus('Copy PIN'), 2000); };
  const copyMnemonicToClipboard = () => { if (user.recoveryMnemonic) { navigator.clipboard.writeText(user.recoveryMnemonic); setMnemonicCopyStatus('Copied!'); setTimeout(() => setMnemonicCopyStatus('Copy Phrase'), 2000); } };
  const copyGroupPinToClipboard = (pin) => { if (pin) { navigator.clipboard.writeText(pin); setGroupCopyStatus('Copied!'); setTimeout(() => setGroupCopyStatus('Copy PIN'), 2000); } };

  /* ── Post New Status ── */
  const handlePostStatus = async (e) => {
    e.preventDefault();
    const rawContent = statusType === 'photo' ? statusPhoto : statusText.trim();
    if (!rawContent) return;
    setStatusPosting(true);
    try {
      let finalContent = rawContent;
      let finalCaption = statusType === 'photo' ? statusText.trim() : '';
      let iv = null;
      let encrypted = false;
      let keyEnvelopes = {};

      if (myPrivateKeyRef.current) {
        try {
          // 1. Generate a fresh, random AES-GCM 256-bit Status Key
          const statusKey = await generateGroupKey();

          // 2. Encrypt status payload (content + caption)
          const payload = JSON.stringify({
            content: rawContent,
            caption: finalCaption
          });
          const encRes = await encryptWithGroupKey(payload, statusKey);
          finalContent = encRes.encryptedText;
          iv = encRes.iv;
          encrypted = true;

          // 3. Encrypt the Status Key for myself (the author)
          const myPin = user.pin.trim().toUpperCase();
          const myPubKey = await getPublicKeyFromPrivateKey(myPrivateKeyRef.current);
          keyEnvelopes[myPin] = await encryptGroupKeyForSelf(statusKey, myPubKey);

          // 4. Encrypt the Status Key for ALL connections (personal & group members)
          let recipientUsers = [];
          try {
            const recResp = await fetch(`${BACKEND_URL}/api/users/${myPin}/status-recipients`);
            if (recResp.ok) {
              recipientUsers = await recResp.json();
            }
          } catch (rErr) {
            console.warn('[E2EE Status] Error fetching backend recipients:', rErr);
          }

          const targetMap = new Map();
          (recipientUsers || []).forEach(r => {
            if (r.pin && r.pin.toUpperCase() !== myPin) {
              targetMap.set(r.pin.toUpperCase(), r.publicKey);
            }
          });

          // Also check all local connections to guarantee nobody is missed
          (connections || []).forEach(c => {
            if (c.type === 'personal' && c.recipient && c.recipient.pin) {
              const p = c.recipient.pin.toUpperCase();
              if (p !== myPin && !targetMap.has(p)) targetMap.set(p, null);
            } else if (c.type === 'group' && Array.isArray(c.participants)) {
              c.participants.forEach(p => {
                const cleanP = p.toUpperCase();
                if (cleanP !== myPin && !targetMap.has(cleanP)) targetMap.set(cleanP, null);
              });
            }
          });

          await Promise.all(Array.from(targetMap.entries()).map(async ([targetPin, pubKeyStr]) => {
            try {
              let targetPubKey = null;
              if (pubKeyStr) {
                targetPubKey = await importPublicKey(pubKeyStr);
              } else {
                targetPubKey = await getOrFetchPublicKey(targetPin, true);
              }
              if (targetPubKey) {
                const env = await encryptGroupKeyFor(statusKey, myPrivateKeyRef.current, targetPubKey, myPin);
                keyEnvelopes[targetPin] = env;
              }
            } catch (wrapErr) {
              console.warn(`[E2EE Status] Failed wrapping key for ${targetPin}:`, wrapErr);
            }
          }));
        } catch (encErr) {
          console.error('[E2EE Status] Encryption failure, sending fallback:', encErr);
        }
      }

      const resp = await fetch(`${BACKEND_URL}/api/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userPin: user.pin,
          type: statusType,
          content: finalContent,
          caption: encrypted ? '' : finalCaption,
          bgColor: statusBgColor,
          iv,
          encrypted,
          keyEnvelopes
        })
      });
      if (resp.ok) {
        if (socketRef.current) {
          socketRef.current.emit('notify_status_update', { userPin: user.pin });
        }
        await fetchStatusFeed();
        setShowCreateStatusModal(false);
        setStatusText('');
        setStatusPhoto(null);
        showToast('Status update posted!', 'success');
      } else {
        showToast('Failed to post status update.', 'error');
      }
    } catch (err) {
      showToast('Error posting status update.', 'error');
    } finally {
      setStatusPosting(false);
    }
  };

  /* ── Delete Status ── */
  const handleDeleteStatus = (statusId) => {
    showConfirmDialog({
      title: 'Delete Status Update?',
      message: 'Are you sure you want to delete this status update? It will be removed for all your contacts.',
      confirmText: 'Delete',
      cancelText: 'Cancel',
      danger: true,
      onConfirm: async () => {
        try {
          const resp = await fetch(`${BACKEND_URL}/api/status/${statusId}`, {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ pin: user.pin })
          });
          if (resp.ok) {
            await fetchStatusFeed();
            if (activeStory) {
              const updatedMy = myStatuses.filter(s => s._id !== statusId);
              if (updatedMy.length === 0) setActiveStory(null);
              else setActiveStory(prev => ({ ...prev, statuses: updatedMy, currentIndex: 0 }));
            }
            showToast('Status update deleted.', 'info');
          }
        } catch (err) {
          console.error('Delete status error:', err);
          showToast('Failed to delete status.', 'error');
        }
      }
    });
  };

  /* ── Status Photo Upload ── */
  const handleStatusPhotoSelect = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      showToast('Please select an image smaller than 3MB.', 'warning');
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxDim = 800;
        let { width, height } = img;
        if (width > height) {
          if (width > maxDim) { height = Math.round((height * maxDim) / width); width = maxDim; }
        } else {
          if (height > maxDim) { width = Math.round((width * maxDim) / height); height = maxDim; }
        }
        canvas.width = width;
        canvas.height = height;
        canvas.getContext('2d').drawImage(img, 0, 0, width, height);
        setStatusPhoto(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  };

  /* ── Open Story Viewer ── */
  const openStoryViewer = (authorGroup) => {
    if (!authorGroup || !authorGroup.statuses || authorGroup.statuses.length === 0) return;

    // Find the first unviewed status index so user immediately sees new updates
    let startIdx = 0;
    if (authorGroup.userPin !== user?.pin) {
      const firstUnviewedIdx = authorGroup.statuses.findIndex(s => !viewedStatusIds.has(s._id));
      startIdx = firstUnviewedIdx !== -1 ? firstUnviewedIdx : 0;
      const current = authorGroup.statuses[startIdx];
      if (current && current._id) {
        markStatusAsViewed(current._id);
      }
    }

    setActiveStory({
      userPin: authorGroup.userPin,
      displayName: authorGroup.displayName,
      profilePhoto: authorGroup.profilePhoto,
      statuses: authorGroup.statuses,
      currentIndex: startIdx
    });
  };

  /* ── Group Info Side Panel Handlers ── */
  const fetchGroupInfo = async (conversationId) => {
    if (!conversationId) return;
    setGroupInfoLoading(true);
    try {
      const resp = await fetch(`${BACKEND_URL}/api/groups/${conversationId}/info`);
      if (resp.ok) {
        const data = await resp.json();
        setGroupInfoData(data);
        setEditGroupNameInput(data.group.name);
      }
    } catch (err) {
      console.error('Error fetching group info:', err);
    } finally {
      setGroupInfoLoading(false);
    }
  };

  const handleOpenGroupPanel = () => {
    if (activeChat && activeChat.type === 'group') {
      setShowGroupPanel(true);
      fetchGroupInfo(activeChat.conversationId);
    }
  };

  const handleRenameGroup = async (e) => {
    if (e) e.preventDefault();
    if (!editGroupNameInput.trim() || !activeChat) return;
    setGroupRenaming(true);
    try {
      const resp = await fetch(`${BACKEND_URL}/api/groups/${activeChat.conversationId}/rename`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ groupName: editGroupNameInput.trim(), pin: user.pin })
      });
      if (resp.ok) {
        const newName = editGroupNameInput.trim();
        fetchGroupInfo(activeChat.conversationId);
        setActiveChat(prev => prev ? { ...prev, recipient: { ...prev.recipient, displayName: newName } } : prev);
        setConnections(prev => (prev || []).map(c => c.conversationId === activeChat.conversationId ? { ...c, recipient: { ...c.recipient, displayName: newName } } : c));
        showToast('Group renamed successfully!', 'success');
      } else {
        showToast('Failed to rename group', 'error');
      }
    } catch (err) {
      showToast('Error renaming group', 'error');
    } finally {
      setGroupRenaming(false);
    }
  };

  /* ── Group Photo Upload Handlers ── */
  const handleGroupPhotoUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      showToast('Please select an image smaller than 2MB.', 'warning');
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxDim = 200;
        let { width, height } = img;
        if (width > height) {
          if (width > maxDim) { height = Math.round((height * maxDim) / width); width = maxDim; }
        } else {
          if (height > maxDim) { width = Math.round((width * maxDim) / height); height = maxDim; }
        }
        canvas.width = width;
        canvas.height = height;
        canvas.getContext('2d').drawImage(img, 0, 0, width, height);
        saveGroupPhoto(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  };

  const saveGroupPhoto = async (base64Data) => {
    if (!activeChat || activeChat.type !== 'group') return;
    try {
      const resp = await fetch(`${BACKEND_URL}/api/groups/${activeChat.conversationId}/photo`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profilePhoto: base64Data, pin: user.pin })
      });
      const data = await resp.json();
      if (resp.ok) {
        setGroupInfoData(prev => prev ? {
          ...prev,
          group: { ...prev.group, profilePhoto: data.profilePhoto }
        } : prev);
        setActiveChat(prev => prev ? {
          ...prev,
          recipient: { ...prev.recipient, profilePhoto: data.profilePhoto }
        } : prev);
        setConnections(prev => (prev || []).map(c => c.conversationId === activeChat.conversationId ? {
          ...c,
          recipient: { ...c.recipient, profilePhoto: data.profilePhoto }
        } : c));
        showToast(base64Data ? 'Group photo updated!' : 'Group photo removed.', 'success');
      } else {
        showToast(data.error || 'Failed to update group photo', 'error');
      }
    } catch (err) {
      showToast('Error updating group photo', 'error');
    }
  };

  const handleRemoveGroupPhoto = () => {
    showConfirmDialog({
      title: 'Remove Group Photo?',
      message: 'Are you sure you want to remove the group picture? The default initial letter will be displayed.',
      confirmText: 'Remove',
      cancelText: 'Cancel',
      danger: true,
      onConfirm: () => saveGroupPhoto(null)
    });
  };

  const handleRemoveGroupMember = (memberPin, memberName) => {
    showConfirmDialog({
      title: 'Remove Group Member?',
      message: `Are you sure you want to remove ${memberName} (${memberPin}) from the group?`,
      confirmText: 'Remove',
      cancelText: 'Cancel',
      danger: true,
      onConfirm: async () => {
        try {
          const resp = await fetch(`${BACKEND_URL}/api/groups/${activeChat.conversationId}/members/${memberPin}`, {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ adminPin: user.pin })
          });
          if (resp.ok) {
            fetchGroupInfo(activeChat.conversationId);
            showToast(`Removed ${memberName} from group.`, 'info');
          } else {
            const data = await resp.json();
            showToast(data.error || 'Failed to remove member', 'error');
          }
        } catch (err) {
          showToast('Error removing group member', 'error');
        }
      }
    });
  };

  /* ── Logout ── */
  const handleLogout = () => {
    showConfirmDialog({
      title: 'Log Out & Switch Account?',
      message: 'Logging out will clear this session on your browser and return you to the Login / Account Creation page.',
      confirmText: 'Log Out & Switch Account',
      cancelText: 'Cancel',
      danger: true,
      onConfirm: () => {
        try {
          safeLocalStorage.removeItem('ghostping_user');
          safeSessionStorage.removeItem('ghostping_user');
          safeLocalStorage.removeItem('ghostping_connections');
          safeSessionStorage.removeItem('ghostping_connections');
          safeSessionStorage.clear();
        } catch { }
        if (onLogout) onLogout();
      }
    });
  };

  /* ── Message Helpers ── */
  const formatTime = (iso) => { if (!iso) return ''; return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); };
  const formatLastMsg = (lastMsg) => {
    if (!lastMsg) return 'No messages yet';
    if (lastMsg.encrypted && !lastMsg.decrypted) return '🔒 Encrypted message';
    if (lastMsg.senderPin === 'system') return lastMsg.text;
    const isMe = lastMsg.senderPin === user.pin;
    const prefix = isMe ? 'You: ' : (lastMsg.senderName ? `${lastMsg.senderName}: ` : '');
    const full = `${prefix}${lastMsg.text}`;
    return full.length > 30 ? full.slice(0, 27) + '...' : full;
  };
  const formatLastSeen = (iso) => {
    if (!iso) return 'Offline';
    const diff = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
    if (diff < 60) return 'Last seen just now';
    if (diff < 3600) return `Last seen ${Math.floor(diff / 60)} min ago`;
    if (diff < 86400) { const h = Math.floor(diff / 3600); return `Last seen ${h} hr${h > 1 ? 's' : ''} ago`; }
    const days = Math.floor(diff / 86400); if (days === 1) return 'Last seen yesterday'; return `Last seen ${days} days ago`;
  };

  /* ── Message Actions ── */
  const handleEmojiClick = (emoji) => {
    const input = messageInputRef.current; if (!input) return;
    const { selectionStart: s, selectionEnd: end } = input;
    setMessageText(prev => prev.substring(0, s) + emoji + prev.substring(end));
    setTimeout(() => { input.focus(); input.setSelectionRange(s + emoji.length, s + emoji.length); }, 10);
  };

  const handleMessageClick = (e, msg) => {
    if (!msg || msg.senderPin === 'system' || msg.deletedForEveryone) return;
    if (activeMessageMenu && activeMessageMenu.messageId === msg._id) { setActiveMessageMenu(null); return; }
    const dotsBtn = document.getElementById(`dots-btn-${msg._id}`);
    const targetEl = (e?.currentTarget && e.currentTarget.tagName === 'BUTTON') ? e.currentTarget : (dotsBtn || e?.currentTarget);
    const rect = targetEl?.getBoundingClientRect ? targetEl.getBoundingClientRect() : null;

    if (rect) {
      setActiveMessageMenu({
        messageId: msg._id,
        message: msg,
        x: rect.left,
        y: rect.bottom,
        width: rect.width,
        topPos: rect.top
      });
    } else {
      const fallbackX = e?.clientX || window.innerWidth / 2;
      const fallbackY = e?.clientY || window.innerHeight / 2;
      setActiveMessageMenu({
        messageId: msg._id,
        message: msg,
        x: fallbackX,
        y: fallbackY,
        width: 24,
        topPos: fallbackY
      });
    }
  };

  const handleReactToMessage = (msg, emoji) => {
    if (!socketRef.current) return;
    socketRef.current.emit('react_message', { messageId: msg._id, conversationId: activeChat.conversationId, pin: user.pin, emoji });
    setActiveMessageMenu(null);
  };

  const handleDeleteForMe = async (messageId) => {
    try {
      const resp = await fetch(`${BACKEND_URL}/api/messages/${messageId}/delete-for-me`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: user.pin }) });
      if (resp.ok) {
        setMessages(prev => prev.filter(m => m._id !== messageId));
        showToast('Message deleted for you.', 'info');
      } else {
        showToast('Failed to delete message.', 'error');
      }
    } catch {
      showToast('Error deleting message.', 'error');
    }
  };

  const handleBulkDelete = () => {
    if (selectedMessages.length === 0) return;
    const count = selectedMessages.length;
    showConfirmDialog({
      title: `Delete ${count} Message(s)?`,
      message: `Are you sure you want to delete ${count} selected message(s) for yourself?`,
      confirmText: 'Delete for Me',
      cancelText: 'Cancel',
      danger: true,
      onConfirm: async () => {
        for (const msgId of selectedMessages) {
          try {
            await fetch(`${BACKEND_URL}/api/messages/${msgId}/delete-for-me`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ pin: user.pin })
            });
          } catch { }
        }
        setMessages(prev => prev.filter(m => !selectedMessages.includes(m._id)));
        setIsBulkSelectMode(false);
        setSelectedMessages([]);
        showToast('Selected messages deleted.', 'info');
      }
    });
  };

  const handleToggleStar = async (msg) => {
    if (!msg || !user?.pin) return;
    const isCurrentlyStarred = (msg.starredBy || []).includes(user.pin);
    const newStarred = !isCurrentlyStarred;

    // Optimistic UI update
    setMessages(prev => prev.map(m => {
      if (m._id !== msg._id) return m;
      const currentStarredBy = m.starredBy || [];
      const updatedStarredBy = newStarred
        ? (currentStarredBy.includes(user.pin) ? currentStarredBy : [...currentStarredBy, user.pin])
        : currentStarredBy.filter(p => p !== user.pin);
      return { ...m, starredBy: updatedStarredBy };
    }));

    showToast(newStarred ? 'Message starred! ⭐' : 'Message unstarred.', 'success');

    try {
      await fetch(`${BACKEND_URL}/api/messages/${msg._id}/star`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: user.pin })
      });
    } catch (err) {
      console.error('Error starring message:', err);
    }
  };

  const handleBulkStar = async () => {
    if (selectedMessages.length === 0 || !user?.pin) return;
    const idsToStar = [...selectedMessages];

    // Optimistic update
    setMessages(prev => prev.map(m => {
      if (!idsToStar.includes(m._id)) return m;
      const currentStarredBy = m.starredBy || [];
      const updatedStarredBy = currentStarredBy.includes(user.pin) ? currentStarredBy : [...currentStarredBy, user.pin];
      return { ...m, starredBy: updatedStarredBy };
    }));

    showToast(`Starred ${idsToStar.length} message(s)! ⭐`, 'success');
    setIsBulkSelectMode(false);
    setSelectedMessages([]);

    try {
      await fetch(`${BACKEND_URL}/api/messages/bulk-star`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messageIds: idsToStar, pin: user.pin })
      });
    } catch (err) {
      console.error('Error bulk starring messages:', err);
    }
  };

  const handleForwardToMultiple = async () => {
    if (!messageToForward || forwardSelectedConns.length === 0) return;
    const plaintext = messageToForward.text;
    for (const conversationId of forwardSelectedConns) {
      const targetConn = connections.find(c => c.conversationId === conversationId);
      if (!targetConn) continue;
      try {
        if (myPrivateKeyRef.current && targetConn.type === 'personal') {
          const theirPubKey = await getOrFetchPublicKey(targetConn.recipient.pin);
          if (theirPubKey) { const sharedKey = await deriveSharedKey(myPrivateKeyRef.current, theirPubKey); const { encryptedText, iv } = await encryptMessage(plaintext, sharedKey); socketRef.current.emit('send_message', { conversationId: targetConn.conversationId, senderPin: user.pin, text: encryptedText, iv, encrypted: true }); }
        } else if (myPrivateKeyRef.current && targetConn.type === 'group') {
          const gKey = await getGroupKey(targetConn.conversationId);
          if (gKey) { const { encryptedText, iv } = await encryptWithGroupKey(plaintext, gKey); socketRef.current.emit('send_message', { conversationId: targetConn.conversationId, senderPin: user.pin, text: encryptedText, iv, encrypted: true }); }
        } else { socketRef.current.emit('send_message', { conversationId: targetConn.conversationId, senderPin: user.pin, text: plaintext }); }
      } catch { }
    }
    showToast(`Message forwarded to ${forwardSelectedConns.length} chat(s).`, 'success');
    setShowForwardModal(false); setMessageToForward(null); setForwardSelectedConns([]); setForwardSearchQuery('');
  };

  /* ── Long Press ── */
  const handleLongPressStart = (conn) => (e) => {
    const timer = setTimeout(() => { setContextMenuChat(conn); if (navigator.vibrate) navigator.vibrate(50); }, 600);
    longPressTimersRef.current[conn.conversationId] = timer;
  };
  const handleLongPressEnd = (conn) => () => { if (longPressTimersRef.current[conn.conversationId]) { clearTimeout(longPressTimersRef.current[conn.conversationId]); delete longPressTimersRef.current[conn.conversationId]; } };
  const bindLongPress = (conn) => ({ onMouseDown: handleLongPressStart(conn), onMouseUp: handleLongPressEnd(conn), onMouseLeave: handleLongPressEnd(conn), onTouchStart: handleLongPressStart(conn), onTouchEnd: handleLongPressEnd(conn), onTouchMove: handleLongPressEnd(conn) });

  const toggleSelectMessage = (id) => setSelectedMessages(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);

  /* ══════════════════════════════════════════════════════════════════════
     SIDEBAR CONTENT RENDERER
     ══════════════════════════════════════════════════════════════════════ */
  const renderSidebarContent = () => {
    switch (activeTab) {

      /* ── CHATS TAB ── */
      case 'chats': {
        const activeConversations = (connections || []).filter(c => c.type === 'personal' || c.type === 'group');
        const mappedRequests = connectionRequests.map(req => ({ conversationId: req._id, type: 'request', recipient: req.sender, lastMessage: { text: 'Connection Request', timestamp: req.createdAt }, unreadCount: 1, requestDetails: req }));
        const combined = [...mappedRequests, ...activeConversations].sort((a, b) => {
          const ta = a.lastMessage ? new Date(a.lastMessage.timestamp).getTime() : 0;
          const tb = b.lastMessage ? new Date(b.lastMessage.timestamp).getTime() : 0;
          return tb - ta;
        });
        const filtered = combined.filter(conn => {
          if (chatSearch.trim()) {
            const q = chatSearch.toLowerCase();
            const name = (conn.nickname || conn.recipient?.displayName || '').toLowerCase();
            const pin = (conn.recipient?.pin || '').toLowerCase();
            if (!name.includes(q) && !pin.includes(q)) return false;
          }
          if (chatFilter === 'unread') return conn.unreadCount > 0 || conn.type === 'request';
          if (chatFilter === 'groups') return conn.type === 'group';
          if (chatFilter === 'requests') return conn.type === 'request';
          return true;
        });

        return (
          <div className="flex flex-col h-full bg-[#111b21]">
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#313d45]">
              <h1 className="text-[22px] font-semibold text-[#e9edef]">Ghostping</h1>
              <div className="flex items-center space-x-3">
                <button className="p-2 hover:bg-[#202c33] rounded-full text-[#aebac1]" onClick={() => setActiveTab('communities')} title="New Group"><Plus size={20} /></button>
                <button className="p-2 hover:bg-[#202c33] rounded-full text-[#aebac1]" title="More"><MoreVertical size={20} /></button>
              </div>
            </div>

            {/* Search */}
            <div className="px-3 py-2 border-b border-[#313d45]">
              <div className="flex items-center bg-[#202c33] rounded-lg px-3 py-1.5">
                <Search size={18} className="text-[#8696a0] mr-3" />
                <input type="text" placeholder="Search or start a new chat" value={chatSearch} onChange={e => setChatSearch(e.target.value)} className="bg-transparent border-none outline-none w-full text-sm text-[#d1d7db] placeholder-[#8696a0]" />
                {chatSearch && <button onClick={() => setChatSearch('')} className="text-[#8696a0] hover:text-[#e9edef] bg-transparent border-none cursor-pointer ml-1">×</button>}
              </div>
            </div>

            {/* Filter Pills */}
            <div className="flex items-center gap-2 px-3 py-2 border-b border-[#313d45]">
              {['all', 'unread', 'groups', 'requests'].map(f => (
                <button key={f} onClick={() => setChatFilter(f)} className={`px-3 py-1 rounded-full text-xs font-medium transition-colors border-none cursor-pointer capitalize ${chatFilter === f ? 'bg-[#00a884] text-[#111b21]' : 'bg-[#202c33] text-[#8696a0] hover:bg-[#2a3942]'}`}>{f}</button>
              ))}
            </div>

            {/* Chat List */}
            <div className="flex-1 overflow-y-auto" style={{ scrollbarWidth: 'thin', scrollbarColor: '#313d45 transparent' }}>
              {filtered.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-center px-6">
                  <div className="w-16 h-16 bg-[#202c33] rounded-full flex items-center justify-center mb-4"><MessageSquare size={28} className="text-[#00a884]" /></div>
                  <h3 className="text-[#e9edef] text-lg font-medium mb-2">{chatSearch ? 'No Matching Chats' : 'No Active Chats'}</h3>
                  <p className="text-[#8696a0] text-sm leading-relaxed">{chatSearch ? `No chats match "${chatSearch}"` : 'Visit Connections or Group Chats to start messaging.'}</p>
                  {!chatSearch && <button onClick={() => setActiveTab('connections')} className="mt-4 text-[#00a884] font-medium text-sm hover:underline bg-transparent border-none cursor-pointer">Go to Connections</button>}
                </div>
              ) : filtered.map(conn => {
                const isActive = activeChat && activeChat.conversationId === conn.conversationId;
                const name = conn.nickname || conn.recipient?.displayName || '?';
                return (
                  <div key={conn.conversationId} className={`flex items-center px-3 py-3 cursor-pointer transition-colors group ${isActive ? 'bg-[#2a3942]' : 'hover:bg-[#202c33]'}`}
                    onClick={() => openConversation(conn)} onDoubleClick={() => setContextMenuChat(conn)} {...bindLongPress(conn)}>
                    <div className="w-12 h-12 rounded-full bg-[#313d45] flex-shrink-0 mr-3 flex items-center justify-center text-[#8696a0] font-medium text-lg overflow-hidden">
                      {conn.type === 'group' ? (
                        conn.recipient?.profilePhoto ? (
                          <img src={conn.recipient.profilePhoto} alt="" className="w-full h-full object-cover rounded-full" />
                        ) : (
                          <span className="text-[#00a884] font-bold text-xl">{(conn.recipient?.displayName || name || 'G')[0].toUpperCase()}</span>
                        )
                      ) : conn.recipient?.profilePhoto ? (
                        <img src={conn.recipient.profilePhoto} alt="" className="w-full h-full object-cover rounded-full" />
                      ) : (
                        name[0].toUpperCase()
                      )}
                    </div>
                    <div className="flex-1 min-w-0 border-b border-[#202c33] group-hover:border-transparent pb-3 pt-1">
                      <div className="flex justify-between items-center mb-0.5">
                        <span className="text-[#e9edef] text-[17px] truncate font-normal">{name}</span>
                        <span className="text-[#8696a0] text-xs flex-shrink-0 ml-2">{formatTime(conn.lastMessage?.timestamp)}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="truncate text-[#8696a0] text-[14px]" style={conn.type === 'request' ? { color: '#00a884' } : (conn.pausedBy?.length > 0 ? { color: '#f59e0b' } : {})}>
                          {conn.type === 'request'
                            ? '⏳ Pending Request'
                            : conn.pausedBy?.length > 0
                              ? '⏸️ Paused'
                              : conn.lastMessage
                                ? formatLastMsg(conn.lastMessage)
                                : conn.type === 'group'
                                  ? `Group PIN: ${conn.recipient?.pin || ''}`
                                  : 'No messages yet'}
                        </span>
                        {conn.unreadCount > 0 && conn.type !== 'request' && <span className="flex-shrink-0 ml-2 bg-[#00a884] text-[#111b21] text-[11px] font-bold px-1.5 py-0.5 rounded-full">{conn.unreadCount}</span>}
                        {conn.type === 'request' && <span className="flex-shrink-0 ml-2 bg-[#00a884] text-[#111b21] text-[11px] font-bold px-1.5 py-0.5 rounded-full">!</span>}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      }

      /* ── COMMUNITIES / GROUPS TAB ── */
      case 'communities': {
        const groupChats = (connections || []).filter(c => c.type === 'group');
        return (
          <div className="flex flex-col h-full bg-[#111b21] text-[#e9edef]">
            <div className="p-5 border-b border-[#313d45]">
              <h1 className="text-[22px] font-bold mb-1">Group Chats</h1>
              <p className="text-[#8696a0] text-[13px] mb-5">Rooms for collaboration via shareable Group PINs</p>
              <div className="flex space-x-3">
                <button onClick={() => setShowCreateGroup(true)} className="flex-1 bg-[#00a884] hover:bg-[#00bfa5] text-[#111b21] font-semibold py-2.5 rounded-lg transition-colors text-sm border-none cursor-pointer">Create Group</button>
                <button onClick={() => setShowJoinGroup(true)} className="flex-1 bg-transparent border border-[#00a884] hover:bg-[#00a884]/10 text-[#00a884] font-semibold py-2.5 rounded-lg transition-colors text-sm cursor-pointer">Join Group</button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto" style={{ scrollbarWidth: 'thin', scrollbarColor: '#313d45 transparent' }}>
              {groupChats.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-center px-6">
                  <Users size={56} className="text-[#313d45] mb-4" />
                  <h3 className="text-lg font-semibold mb-3">No Active Groups</h3>
                  <p className="text-[#8696a0] text-[14px] leading-relaxed max-w-[260px]">Create a group to generate a new PIN, or join a group by entering a shared PIN.</p>
                </div>
              ) : groupChats.map(conn => {
                const isActive = activeChat && activeChat.conversationId === conn.conversationId;
                return (
                  <div key={conn.conversationId} className={`flex items-center px-3 py-3 cursor-pointer transition-colors group ${isActive ? 'bg-[#2a3942]' : 'hover:bg-[#202c33]'}`}
                    onClick={() => openConversation(conn)} onDoubleClick={() => setContextMenuChat(conn)} {...bindLongPress(conn)}>
                    <div className="w-12 h-12 rounded-full bg-[#313d45] flex-shrink-0 mr-3 flex items-center justify-center text-[#00a884] font-bold text-lg overflow-hidden">
                      {conn.recipient?.profilePhoto ? (
                        <img src={conn.recipient.profilePhoto} alt="" className="w-full h-full object-cover rounded-full" />
                      ) : (
                        (conn.recipient?.displayName || 'G')[0].toUpperCase()
                      )}
                    </div>
                    <div className="flex-1 min-w-0 border-b border-[#202c33] group-hover:border-transparent pb-3 pt-1">
                      <div className="flex justify-between items-center mb-0.5">
                        <span className="text-[#e9edef] text-[17px] truncate">{conn.recipient.displayName}</span>
                        <span className="text-[#8696a0] text-xs">{formatTime(conn.lastMessage?.timestamp)}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="truncate text-[#8696a0] text-[14px]">Group PIN: {conn.recipient.pin}</span>
                        {conn.unreadCount > 0 && <span className="flex-shrink-0 ml-2 bg-[#00a884] text-[#111b21] text-[11px] font-bold px-1.5 py-0.5 rounded-full">{conn.unreadCount}</span>}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      }

      /* ── CONNECTIONS TAB ── */
      case 'connections': {
        return (
          <div className="flex flex-col h-full bg-[#111b21] text-[#e9edef]">
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#313d45]">
              <div className="flex items-center">
                <div className="w-10 h-10 rounded-full bg-[#00a884] flex items-center justify-center text-[#111b21] font-bold text-lg mr-3 overflow-hidden">
                  {user.profilePhoto ? <img src={user.profilePhoto} alt="" className="w-full h-full object-cover" /> : user.displayName[0].toUpperCase()}
                </div>
                <div className="flex flex-col">
                  <span className="font-semibold text-[16px]">{user.displayName}</span>
                  <div className="flex items-center text-[12px] font-medium text-[#00a884] mt-0.5"><Lock size={12} className="mr-1" />{user.pin}</div>
                </div>
              </div>
              <button onClick={handleLogout} className="text-xs bg-[#202c33] hover:bg-[#2a3942] text-[#00a884] font-semibold px-3 py-1.5 rounded-lg border border-[#00a884]/40 cursor-pointer transition-colors">
                Switch Account
              </button>
            </div>

            <div className="p-4 overflow-y-auto flex-1" style={{ scrollbarWidth: 'thin', scrollbarColor: '#313d45 transparent' }}>
              <h1 className="text-[22px] font-semibold mb-1">Connections</h1>
              <p className="text-[#8696a0] text-[14px] mb-5">Identify yourself and connect to others securely</p>

              {/* Your PIN Card */}
              <div className="bg-[#202c33] rounded-xl p-5 mb-4 border border-[#313d45]">
                <p className="text-center text-[11px] text-[#8696a0] font-semibold tracking-wider mb-3 uppercase">Your Unique Identity PIN</p>
                <div className="flex justify-center items-center space-x-3 mb-5">
                  <span className="text-[24px] font-bold text-[#00a884] tracking-wide">{user.pin}</span>
                  <button onClick={copyToClipboard} className="flex items-center text-[12px] font-medium bg-[#111b21] hover:bg-[#2a3942] text-[#e9edef] px-3 py-1.5 rounded-lg border border-[#313d45] transition-colors cursor-pointer">
                    {copyPinStatus}
                  </button>
                </div>
                {qrDataUrl && (
                  <div className="bg-[#111b21] rounded-xl p-4 flex justify-center items-center mb-4 border border-[#313d45] mx-2">
                    <img src={qrDataUrl} alt="Your Connection QR Code" style={{ width: 120, height: 120 }} />
                  </div>
                )}
                <p className="text-center text-[13px] text-[#8696a0] leading-relaxed px-2">Let other users scan this QR code to get your PIN instantly.</p>
              </div>

              {/* Connect to Friend */}
              <div className="bg-[#202c33] rounded-xl p-5 border border-[#313d45]">
                <h2 className="font-semibold text-[16px] mb-1.5">Connect to Friend</h2>
                <p className="text-[#8696a0] text-[13px] mb-4 leading-relaxed">Input your partner's PIN below to establish a new chat route.</p>
                <form onSubmit={handleConnect}>
                  <input type="text" value={recipientPinInput} onChange={e => setRecipientPinInput(e.target.value)} placeholder="Enter PIN (e.g. ABCD-EFGH)"
                    className="w-full bg-[#111b21] border border-[#313d45] rounded-lg px-3 py-2.5 text-sm text-[#e9edef] placeholder-[#8696a0] mb-4 outline-none focus:border-[#00a884] transition-colors" />
                  <button type="submit" disabled={!recipientPinInput.trim()} className="w-full bg-[#00a884] hover:bg-[#00bfa5] disabled:bg-[#00a884]/50 disabled:cursor-not-allowed text-[#111b21] font-semibold py-2.5 rounded-lg transition-colors text-sm mb-4 border-none cursor-pointer">
                    Establish Route
                  </button>
                </form>
                <div className="flex items-center justify-center mb-4">
                  <div className="flex-1 h-[1px] bg-[#313d45]"></div>
                  <span className="px-3 text-[11px] font-semibold text-[#8696a0]">OR</span>
                  <div className="flex-1 h-[1px] bg-[#313d45]"></div>
                </div>
                <button onClick={() => setShowScanner(true)} className="w-full bg-transparent border border-[#00a884] hover:bg-[#00a884]/10 text-[#00a884] font-semibold py-2.5 rounded-lg transition-colors text-sm flex justify-center items-center cursor-pointer">
                  <ScanLine size={18} className="mr-2" /> Scan Partner QR Code
                </button>
              </div>
            </div>
          </div>
        );
      }

      /* ── CALLS TAB ── */
      case 'calls': {
        return (
          <div className="flex flex-col h-full bg-[#111b21]">
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#313d45]">
              <h1 className="text-[22px] font-semibold text-[#e9edef]">Calls</h1>
            </div>
            <div className="flex-1 overflow-y-auto" style={{ scrollbarWidth: 'thin', scrollbarColor: '#313d45 transparent' }}>
              {callLog.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-center px-6">
                  <div className="w-16 h-16 bg-[#202c33] rounded-full flex items-center justify-center mb-4"><Phone size={28} className="text-[#00a884]" /></div>
                  <h3 className="text-[#e9edef] text-lg font-medium mb-2">No Recent Calls</h3>
                  <p className="text-[#8696a0] text-sm">Your call history will appear here</p>
                </div>
              ) : callLog.slice().reverse().map(call => (
                <div key={call.id} className="flex items-center px-4 py-3 hover:bg-[#202c33] transition-colors group">
                  <div className="w-12 h-12 rounded-full bg-[#313d45] flex-shrink-0 mr-3 flex items-center justify-center text-[#8696a0] font-medium text-lg relative">
                    {call.partnerName[0].toUpperCase()}
                    <span className={`absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full flex items-center justify-center text-[10px] ${call.direction === 'incoming' ? (call.status === 'missed' ? 'bg-red-500' : 'bg-[#00a884]') : 'bg-blue-500'}`}>
                      {call.direction === 'incoming' ? '↙' : '↗'}
                    </span>
                  </div>
                  <div className="flex-1 min-w-0 border-b border-[#202c33] group-hover:border-transparent pb-3 pt-1">
                    <div className="flex justify-between items-center mb-0.5">
                      <span className={`text-[17px] font-normal ${call.status === 'missed' ? 'text-red-400' : 'text-[#e9edef]'}`}>{call.partnerName}</span>
                      <span className="text-[#8696a0] text-xs">{new Date(call.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                    <span className="text-[#8696a0] text-[13px]">{call.type === 'video' ? '📹' : '📞'} {call.status === 'missed' ? 'Missed' : call.direction === 'incoming' ? 'Incoming' : 'Outgoing'}{call.duration ? ` · ${call.duration}` : ''}</span>
                  </div>
                  <button onClick={() => { const conn = connections.find(c => c.recipient?.pin === call.partnerPin); if (conn) { openConversation(conn); setTimeout(() => handleStartCall(call.type), 400); } }}
                    className="ml-2 p-2 hover:bg-[#313d45] rounded-full text-[#aebac1] bg-transparent border-none cursor-pointer" title={`Call back ${call.partnerName}`}>
                    {call.type === 'video' ? <Video size={18} /> : <Phone size={18} />}
                  </button>
                </div>
              ))}
            </div>
          </div>
        );
      }

      /* ── NOTIFICATIONS TAB ── */
      case 'notifications': {
        const messageNotifs = (connections || [])
          .filter(conn => conn.unreadCount > 0 && conn.lastMessage && conn.lastMessage.senderPin !== user.pin)
          .map(conn => ({
            _id: `msg-${conn.conversationId}-${conn.lastMessage.timestamp}`,
            notifType: 'new_message',
            title: `New Message from ${conn.recipient?.displayName || 'Unknown'}`,
            body: conn.lastMessage.text || 'Encrypted message',
            timestamp: new Date(conn.lastMessage.timestamp).getTime(),
            connection: conn
          }));

        const callNotifs = callLog
          .filter(c => c.status === 'missed' || c.status === 'completed' || c.status === 'declined' || c.status === 'busy')
          .map(c => ({
            ...c,
            notifType: 'call_history',
            timestamp: new Date(c.startedAt).getTime()
          }));

        const incomingRequestNotifs = connectionRequests.map(req => ({
          ...req,
          notifType: 'connection_request',
          timestamp: new Date(req.createdAt).getTime()
        }));

        const rejectedRequestNotifs = rejectedRequests.map(req => ({
          ...req,
          notifType: 'connection_rejected',
          timestamp: new Date(req.createdAt).getTime()
        }));

        const allNotifs = [
          ...messageNotifs,
          ...callNotifs,
          ...incomingRequestNotifs,
          ...rejectedRequestNotifs
        ].sort((a, b) => b.timestamp - a.timestamp);

        return (
          <div className="flex flex-col h-full bg-[#111b21]">
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#313d45]">
              <h1 className="text-[22px] font-semibold text-[#e9edef]">Notifications</h1>
            </div>
            <div className="flex-1 overflow-y-auto" style={{ scrollbarWidth: 'thin', scrollbarColor: '#313d45 transparent' }}>
              {allNotifs.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-center px-6">
                  <div className="w-16 h-16 bg-[#202c33] rounded-full flex items-center justify-center mb-4"><Bell size={28} className="text-[#00a884]" /></div>
                  <h3 className="text-[#e9edef] text-lg font-medium mb-2">No Notifications</h3>
                  <p className="text-[#8696a0] text-sm">You're all caught up</p>
                </div>
              ) : allNotifs.map((notif, idx) => (
                <div key={notif._id || `notif-${idx}`} className="flex items-center px-4 py-4 hover:bg-[#202c33] border-b border-[#202c33] transition-colors">
                  {notif.notifType === 'new_message' && (
                    <>
                      <div className="w-12 h-12 rounded-full bg-[#00a884]/15 flex items-center justify-center mr-3 flex-shrink-0"><MessageSquare size={20} className="text-[#00a884]" /></div>
                      <div className="flex-1 min-w-0">
                        <span className="block text-[#e9edef] font-medium text-[15px]">Message from {notif.connection.recipient?.displayName || 'Partner'}</span>
                        <p className="text-[#8696a0] text-[13px] truncate pr-2 mt-0.5">{notif.body}</p>
                        <span className="text-[#8696a0] text-[11px] block mt-1">{formatTime(new Date(notif.timestamp))}</span>
                      </div>
                      <button onClick={() => { openConversation(notif.connection); setActiveTab('chats'); }} className="px-3.5 py-1.5 bg-[#313d45] hover:bg-[#3a4750] text-[#e9edef] rounded-full text-[12px] font-semibold transition-colors border-none cursor-pointer">View</button>
                    </>
                  )}

                  {notif.notifType === 'call_history' && (
                    <>
                      <div className={`w-12 h-12 rounded-full flex items-center justify-center mr-3 flex-shrink-0 ${notif.status === 'missed' ? 'bg-red-500/15' : 'bg-green-500/15'}`}>
                        <Phone size={20} className={notif.status === 'missed' ? 'text-red-400' : 'text-green-400'} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <span className="block text-[#e9edef] font-medium text-[15px]">
                          {notif.status === 'missed' ? `Missed Call from ${notif.partnerName}` :
                            notif.direction === 'incoming' ? `Call from ${notif.partnerName}` : `Call to ${notif.partnerName}`}
                        </span>
                        <span className="text-[#8696a0] text-[13px] block mt-0.5">
                          {notif.type === 'video' ? '📹 Video' : '📞 Voice'} · {notif.status === 'missed' ? 'Missed' : 'Completed'}{notif.duration ? ` (${notif.duration})` : ''}
                        </span>
                        <span className="text-[#8696a0] text-[11px] block mt-1">{formatTime(new Date(notif.timestamp))}</span>
                      </div>
                      <button onClick={() => { const conn = connections.find(c => c.recipient?.pin === notif.partnerPin); if (conn) { openConversation(conn); setTimeout(() => handleStartCall(notif.type), 400); } }}
                        className="p-2 hover:bg-[#313d45] rounded-full text-[#aebac1] bg-transparent border-none cursor-pointer" title="Call back">
                        {notif.type === 'video' ? <Video size={18} /> : <Phone size={18} />}
                      </button>
                    </>
                  )}

                  {notif.notifType === 'connection_request' && (
                    <>
                      <div className="w-12 h-12 rounded-full bg-[#313d45] flex items-center justify-center mr-3 flex-shrink-0 overflow-hidden">
                        {notif.sender?.profilePhoto ? <img src={notif.sender.profilePhoto} alt="" className="w-full h-full object-cover" /> : <span className="text-[#8696a0] font-medium text-lg">{notif.sender?.displayName?.[0]?.toUpperCase()}</span>}
                      </div>
                      <div className="flex-1 min-w-0">
                        <span className="block text-[#e9edef] font-medium text-[15px]">Request from {notif.sender?.displayName}</span>
                        <span className="block text-[#8696a0] text-[13px] mb-2">{formatTime(notif.createdAt)}</span>
                        <div className="flex gap-2">
                          <button onClick={() => handleRequestRespond(notif._id, 'accept')} className="px-4 py-1.5 bg-[#00a884] hover:bg-[#00bfa5] text-[#111b21] rounded-full text-[12px] font-semibold transition-colors border-none cursor-pointer">Accept</button>
                          <button onClick={() => handleRequestRespond(notif._id, 'reject')} className="px-4 py-1.5 bg-[#202c33] hover:bg-[#2a3942] text-red-400 rounded-full text-[12px] font-semibold transition-colors border-none cursor-pointer">Reject</button>
                        </div>
                      </div>
                    </>
                  )}

                  {notif.notifType === 'connection_rejected' && (
                    <>
                      <div className="w-12 h-12 rounded-full bg-red-500/15 flex items-center justify-center mr-3 flex-shrink-0"><X size={20} className="text-red-400" /></div>
                      <div className="flex-1 min-w-0">
                        <span className="block text-[#e9edef] font-medium text-[15px]">Connection Rejected</span>
                        <p className="text-[#8696a0] text-[13px] mt-0.5">Your connection request to {notif.recipient?.displayName || notif.recipientPin} was rejected.</p>
                        <span className="text-[#8696a0] text-[11px] block mt-1">{formatTime(new Date(notif.timestamp))}</span>
                      </div>
                      <button onClick={() => handleDismissRejectedRequest(notif._id)} className="px-3.5 py-1.5 bg-[#313d45] hover:bg-[#3a4750] text-[#e9edef] rounded-full text-[12px] font-semibold transition-colors border-none cursor-pointer">Dismiss</button>
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>
        );
      }

      /* ── PROFILE TAB ── */
      case 'profile': {
        return (
          <div className="flex flex-col h-full bg-[#111b21] text-[#e9edef]">
            <div className="p-5 border-b border-[#313d45] flex-shrink-0">
              <h1 className="text-[22px] font-bold mb-1">Profile & Privacy</h1>
              <p className="text-[#8696a0] text-[13px]">Manage your account identity, profile photo, and privacy settings</p>
            </div>
            <div className="p-5 overflow-y-auto flex-1 space-y-4" style={{ scrollbarWidth: 'thin', scrollbarColor: '#313d45 transparent' }}>

              {/* Photo Card */}
              <div className="bg-[#202c33] rounded-xl p-5 flex flex-col items-center border border-[#313d45]">
                <h2 className="w-full text-left font-semibold text-[15px] mb-4">Profile Photo</h2>
                <div className="relative mb-2">
                  <div className="w-24 h-24 bg-[#313d45] rounded-full flex items-center justify-center text-4xl font-semibold text-[#8696a0] overflow-hidden shadow-inner">
                    {user.profilePhoto ? <img src={user.profilePhoto} alt="" className="w-full h-full object-cover" /> : user.displayName[0].toUpperCase()}
                  </div>
                  <label className="absolute bottom-0 right-0 bg-[#00a884] p-2 rounded-full border-2 border-[#202c33] hover:bg-[#00bfa5] transition-all hover:scale-110 cursor-pointer shadow-lg flex items-center justify-center z-10" title="Change profile photo">
                    <Camera size={16} className="text-[#111b21]" />
                    <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                  </label>
                </div>
                {user.profilePhoto && <button onClick={handleRemovePhoto} className="text-red-400 text-[12px] mt-2 bg-transparent border-none cursor-pointer hover:underline">Remove Photo</button>}
              </div>

              {/* Name Card */}
              <div className="bg-[#202c33] rounded-xl p-5 border border-[#313d45]">
                <h2 className="font-semibold text-[15px] mb-3">Profile Name</h2>
                <form onSubmit={handleUpdateProfile} className="flex space-x-3">
                  <input type="text" value={tempDisplayName} onChange={e => setTempDisplayName(e.target.value)} className="flex-1 bg-[#111b21] border border-[#313d45] rounded-lg px-3 py-2 text-sm text-[#e9edef] outline-none focus:border-[#00a884] transition-colors" />
                  <button type="submit" disabled={loading} className="bg-[#00a884] hover:bg-[#00bfa5] text-[#111b21] font-semibold px-4 py-2 rounded-lg transition-colors text-sm border-none cursor-pointer disabled:opacity-50">Update</button>
                </form>
                {profileMsg && <p className="text-[13px] mt-2">{profileMsg}</p>}
              </div>

              {/* Private Account */}
              <div className="bg-[#202c33] rounded-xl p-5 border border-[#313d45]">
                <div className="flex justify-between items-center mb-3">
                  <h2 className="font-semibold text-[15px]">Private Account</h2>
                  <div onClick={handleTogglePrivacy} className={`w-12 h-6 rounded-full flex items-center p-1 cursor-pointer transition-colors duration-300 ${user.isPrivate ? 'bg-[#00a884]' : 'bg-[#313d45]'}`}>
                    <div className={`w-4 h-4 bg-white rounded-full shadow-md transform transition-transform duration-300 ${user.isPrivate ? 'translate-x-6' : 'translate-x-0'}`} />
                  </div>
                </div>
                <p className="text-[#8696a0] text-[13px] leading-relaxed">When <strong className="text-[#e9edef]">ON</strong>, incoming connections need explicit approval. When <strong className="text-[#e9edef]">OFF</strong>, anyone can instantly establish a chat.</p>
              </div>

              {/* Delete Account */}
              <div className="bg-[#202c33] rounded-xl p-5 border border-red-500/20">
                <div className="flex items-center mb-2 text-red-400"><AlertCircle size={18} className="mr-2" /><h2 className="font-semibold text-[15px]">Delete Account & All Data</h2></div>
                <p className="text-[#8696a0] text-[13px] leading-relaxed mb-4">Permanently removes your account and all data. <strong className="text-red-400 font-semibold">This cannot be undone.</strong></p>
                <button onClick={() => { setDeleteConfirmText(''); setShowDeleteModal(true); }} className="w-full bg-[#ef4444]/10 hover:bg-[#ef4444]/20 border border-[#ef4444]/40 text-[#ef4444] font-semibold py-2.5 rounded-lg transition-colors text-sm flex justify-center items-center cursor-pointer">
                  <Trash2 size={16} className="mr-2" /> Permanently Delete Everything
                </button>
              </div>
            </div>
          </div>
        );
      }

      /* ── SETTINGS TAB ── */
      case 'settings': {
        const themes = [
          { name: 'emerald', label: 'Emerald', color: '#00a884' }, { name: 'cyberpunk', label: 'Cyberpunk', color: '#ec4899' },
          { name: 'midnight', label: 'Midnight', color: '#0d9488' }, { name: 'ocean', label: 'Slate Ocean', color: '#0ea5e9' },
          { name: 'sunset', label: 'Sunset Glow', color: '#f97316' }, { name: 'amethyst', label: 'Amethyst', color: '#8b5cf6' },
          { name: 'sakura', label: 'Sakura Blossom', color: '#f43f5e' }
        ];
        return (
          <div className="flex flex-col h-full bg-[#111b21] text-[#e9edef]">
            <div className="p-5 border-b border-[#313d45] flex-shrink-0">
              <h1 className="text-[22px] font-bold mb-1">Settings</h1>
              <p className="text-[#8696a0] text-[13px]">Manage display identity, themes, backup phrase, and preferences</p>
            </div>
            <div className="p-5 overflow-y-auto flex-1 space-y-4" style={{ scrollbarWidth: 'thin', scrollbarColor: '#313d45 transparent' }}>

              {/* Theme Card */}
              <div className="bg-[#202c33] rounded-xl p-5 border border-[#313d45]">
                <h2 className="font-semibold text-[15px] mb-4">Theme Customization</h2>
                <div className="flex justify-between items-center mb-5">
                  <span className="font-medium text-[15px]">Dark Mode</span>
                  <div
                    onClick={() => handleModeChange(!isDarkMode)}
                    className="w-12 h-6 rounded-full flex items-center p-1 cursor-pointer transition-colors duration-300"
                    style={{ backgroundColor: isDarkMode ? 'var(--color-accent)' : '#313d45' }}
                  >
                    <div className={`w-4 h-4 bg-white rounded-full shadow-md transform transition-transform duration-300 ${isDarkMode ? 'translate-x-6' : 'translate-x-0'}`} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {themes.map(theme => (
                    <button
                      key={theme.name}
                      onClick={() => handleThemeChange(theme.name)}
                      className={`flex items-center px-4 py-2.5 rounded-lg border transition-all cursor-pointer ${activeTheme === theme.name ? 'ring-2' : 'hover:opacity-90'
                        }`}
                      style={{
                        borderColor: activeTheme === theme.name ? theme.color : (isDarkMode ? '#313d45' : '#e2e8f0'),
                        backgroundColor: activeTheme === theme.name ? `${theme.color}25` : (isDarkMode ? '#111b21' : '#ffffff'),
                        boxShadow: activeTheme === theme.name ? `0 0 12px ${theme.color}35` : 'none'
                      }}
                    >
                      <div className="w-3.5 h-3.5 rounded-full mr-3 shadow-sm flex-shrink-0" style={{ backgroundColor: theme.color }}></div>
                      <span className="text-[13px] font-medium text-[#e9edef] flex-1 text-left">{theme.label}</span>
                      {activeTheme === theme.name && (
                        <span className="text-xs font-bold ml-1.5" style={{ color: theme.color }}>✓</span>
                      )}
                    </button>
                  ))}
                </div>
              </div>

              {/* Backup Passphrase */}
              <div className="bg-[#202c33] rounded-xl p-5 border border-[#313d45] border-l-4 border-l-[#ffb02e]">
                <h2 className="font-semibold text-[15px] mb-1">Backup Passphrase</h2>
                <p className="text-[#8696a0] text-[12px] mb-3">Save these 12 words in a safe place. You need them to restore your account on any device.</p>
                <div className="bg-[#111b21] rounded-lg p-4 mb-3 border border-[#313d45]">
                  <p className="text-[#8696a0] text-[13px] font-mono leading-loose text-center select-all">{user.recoveryMnemonic}</p>
                </div>
                <div className="flex justify-end">
                  <button onClick={copyMnemonicToClipboard} className="text-[#e9edef] text-[12px] font-semibold hover:text-[#00a884] transition-colors bg-transparent border-none cursor-pointer">{mnemonicCopyStatus}</button>
                </div>
              </div>

              {/* Reset Session Card */}
              <div className="bg-[#202c33] rounded-xl p-5 border border-[#313d45] border-l-4 border-l-[#ef4444]">
                <h2 className="font-semibold text-[15px] mb-2">Reset Local Client</h2>
                <p className="text-[#8696a0] text-[13px] leading-relaxed mb-4">Clears your login session from this browser only. Your account and messages remain in the cloud.</p>
                <button onClick={handleLogout} className="w-full bg-transparent border border-[#ef4444]/60 hover:bg-[#ef4444]/10 text-[#ef4444] font-semibold py-2.5 rounded-lg transition-colors text-sm cursor-pointer">Wipe Session</button>
              </div>
            </div>
          </div>
        );
      }

      /* ── STATUS TAB ── */
      case 'status': {
        const hasMyStatus = myStatuses.length > 0;
        const lastMyStatus = hasMyStatus ? myStatuses[myStatuses.length - 1] : null;

        return (
          <div className="flex flex-col h-full bg-[#111b21] text-[#e9edef]">
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#313d45]">
              <h1 className="text-[22px] font-semibold text-[#e9edef]">Status</h1>
              <button onClick={() => setShowCreateStatusModal(true)} className="p-2 bg-[#00a884] hover:bg-[#00bfa5] text-[#111b21] rounded-full font-bold border-none cursor-pointer flex items-center justify-center transition-transform hover:scale-105" title="Add Status Update">
                <Plus size={20} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-6" style={{ scrollbarWidth: 'thin', scrollbarColor: '#313d45 transparent' }}>
              {/* My Status */}
              <div>
                <h2 className="text-[#8696a0] text-xs font-semibold uppercase tracking-wider mb-2 px-1">My Status</h2>
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-[#202c33] hover:bg-[#2a3942] transition-colors cursor-pointer border border-[#313d45]">
                  <div className="flex items-center space-x-3.5 flex-1 min-w-0" onClick={() => { if (hasMyStatus) openStoryViewer({ userPin: user.pin, displayName: 'My Status', profilePhoto: user.profilePhoto, statuses: myStatuses }); else setShowCreateStatusModal(true); }}>
                    <div className="relative w-12 h-12 rounded-full p-0.5 flex-shrink-0 flex items-center justify-center bg-[#313d45]" style={hasMyStatus ? { border: '2px solid #00a884' } : {}}>
                      <div className="w-full h-full rounded-full overflow-hidden flex items-center justify-center bg-[#111b21] font-bold text-lg text-[#00a884]">
                        {user.profilePhoto ? <img src={user.profilePhoto} alt="" className="w-full h-full object-cover" /> : user.displayName[0].toUpperCase()}
                      </div>
                      {!hasMyStatus && (
                        <div className="absolute -bottom-1 -right-1 bg-[#00a884] text-[#111b21] rounded-full w-5 h-5 flex items-center justify-center font-bold text-xs border-2 border-[#111b21]">
                          +
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="text-[#e9edef] font-medium text-[15px] truncate">My Status</h3>
                      <p className="text-[#8696a0] text-xs truncate">
                        {hasMyStatus ? `Updated ${formatTime(lastMyStatus.createdAt)} • ${myStatuses.length} updates` : 'Tap to add status update'}
                      </p>
                    </div>
                  </div>
                  {hasMyStatus && (
                    <div className="flex items-center space-x-2 pl-2">
                      <button onClick={(e) => { e.stopPropagation(); openStoryViewer({ userPin: user.pin, displayName: 'My Status', profilePhoto: user.profilePhoto, statuses: myStatuses }); }} className="px-3 py-1.5 bg-[#313d45] hover:bg-[#3b4a54] text-[#e9edef] rounded-lg text-xs font-medium border-none cursor-pointer">
                        View
                      </button>
                      <button onClick={(e) => { e.stopPropagation(); handleDeleteStatus(lastMyStatus._id); }} className="p-1.5 text-red-400 hover:text-red-300 hover:bg-red-500/20 rounded-lg border-none cursor-pointer transition-colors" title="Delete status">
                        <Trash2 size={16} />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Status Feed */}
              {recentUpdates.length === 0 ? (
                <div>
                  <h2 className="text-[#8696a0] text-xs font-semibold uppercase tracking-wider mb-2 px-1">Recent Updates</h2>
                  <div className="text-center py-10 px-4 bg-[#202c33]/50 rounded-xl border border-[#313d45]/50">
                    <CircleDashed size={36} className="text-[#8696a0] mx-auto mb-3 opacity-60" />
                    <p className="text-[#e9edef] font-medium text-sm mb-1">No recent status updates</p>
                    <p className="text-[#8696a0] text-xs">Status updates from your connections will appear here.</p>
                  </div>
                </div>
              ) : (
                <>
                  {/* Unviewed Updates ("Recent Updates") */}
                  {recentUpdates.filter(g => hasUnviewedStatus(g)).length > 0 && (
                    <div>
                      <h2 className="text-[#8696a0] text-xs font-semibold uppercase tracking-wider mb-2 px-1">Recent Updates</h2>
                      <div className="space-y-2">
                        {recentUpdates.filter(g => hasUnviewedStatus(g)).map(group => {
                          const latest = group.statuses[group.statuses.length - 1];
                          const unviewedCount = getUnviewedCount(group);
                          return (
                            <div key={group.userPin} onClick={() => openStoryViewer(group)} className="flex items-center p-2.5 rounded-xl bg-[#202c33] hover:bg-[#2a3942] transition-colors cursor-pointer border border-[#00a884]/30 hover:border-[#00a884]/60">
                              <div className="relative w-12 h-12 rounded-full p-0.5 flex-shrink-0 mr-3 flex items-center justify-center bg-[#313d45]" style={{ border: '2px solid #00a884' }}>
                                <div className="w-full h-full rounded-full overflow-hidden flex items-center justify-center bg-[#111b21] font-bold text-lg text-[#00a884]">
                                  {group.profilePhoto ? <img src={group.profilePhoto} alt="" className="w-full h-full object-cover" /> : group.displayName[0].toUpperCase()}
                                </div>
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center justify-between">
                                  <h3 className="text-[#e9edef] font-medium text-[15px] truncate">{group.displayName}</h3>
                                  <span className="w-2.5 h-2.5 rounded-full bg-[#00a884] flex-shrink-0 ml-2" title="New status update" />
                                </div>
                                <p className="text-[#8696a0] text-xs truncate">
                                  {formatTime(latest.createdAt)} • {group.statuses.length} {group.statuses.length === 1 ? 'update' : 'updates'}
                                  {unviewedCount > 0 && (
                                    <span className="text-[#00a884] font-medium ml-1.5">• {unviewedCount} new</span>
                                  )}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Viewed Updates */}
                  {recentUpdates.filter(g => !hasUnviewedStatus(g)).length > 0 && (
                    <div>
                      <h2 className="text-[#8696a0] text-xs font-semibold uppercase tracking-wider mb-2 px-1">Viewed Updates</h2>
                      <div className="space-y-2">
                        {recentUpdates.filter(g => !hasUnviewedStatus(g)).map(group => {
                          const latest = group.statuses[group.statuses.length - 1];
                          return (
                            <div key={group.userPin} onClick={() => openStoryViewer(group)} className="flex items-center p-2.5 rounded-xl bg-[#202c33]/70 hover:bg-[#2a3942] transition-colors cursor-pointer border border-[#313d45] opacity-85 hover:opacity-100">
                              <div className="relative w-12 h-12 rounded-full p-0.5 flex-shrink-0 mr-3 flex items-center justify-center bg-[#313d45]" style={{ border: '2px solid #8696a0' }}>
                                <div className="w-full h-full rounded-full overflow-hidden flex items-center justify-center bg-[#111b21] font-bold text-lg text-[#8696a0]">
                                  {group.profilePhoto ? <img src={group.profilePhoto} alt="" className="w-full h-full object-cover" /> : group.displayName[0].toUpperCase()}
                                </div>
                              </div>
                              <div className="flex-1 min-w-0">
                                <h3 className="text-[#e9edef] font-medium text-[15px] truncate">{group.displayName}</h3>
                                <p className="text-[#8696a0] text-xs truncate">
                                  {formatTime(latest.createdAt)} • {group.statuses.length} {group.statuses.length === 1 ? 'update' : 'updates'}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        );
      }

      default: return null;
    }
  };

  /* ══════════════════════════════════════════════════════════════════════
     MAIN RENDER
     ══════════════════════════════════════════════════════════════════════ */
  return (
    <div className={`flex h-screen w-full bg-[#111b21] text-[#e9edef] overflow-hidden font-sans app-container theme-${activeTheme} mode-${isDarkMode ? 'dark' : 'light'}`}>

      {/* ── 1. FAR LEFT ACTIVITY BAR ── */}
      <div className="w-16 flex flex-col items-center py-4 bg-[#202c33] border-r border-[#313d45] justify-between z-10">
        <div className="flex flex-col space-y-2 w-full items-center">
          {/* Chats */}
          <div onClick={() => setActiveTab('chats')} className={`relative cursor-pointer p-2 rounded-lg transition-colors w-12 h-12 flex items-center justify-center ${activeTab === 'chats' ? 'bg-[#313d45] text-[#e9edef]' : 'hover:bg-[#313d45] text-[#aebac1]'}`}>
            <MessageSquare size={24} />
            {totalUnreadChats > 0 && <span className="absolute top-0 right-0 bg-[#00a884] text-[#111b21] text-[10px] font-bold px-1.5 py-0.5 rounded-full border-2 border-[#202c33]">{totalUnreadChats > 99 ? '99+' : totalUnreadChats}</span>}
          </div>
          {/* Calls */}
          <div onClick={() => setActiveTab('calls')} className={`relative cursor-pointer p-2 rounded-lg transition-colors w-12 h-12 flex items-center justify-center ${activeTab === 'calls' ? 'bg-[#313d45] text-[#e9edef]' : 'hover:bg-[#313d45] text-[#aebac1]'}`}>
            <Phone size={24} />
            {callLog.filter(c => c.status === 'missed').length > 0 && <span className="absolute top-0 right-0 bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full border-2 border-[#202c33]">{callLog.filter(c => c.status === 'missed').length}</span>}
          </div>
          {/* Notifications */}
          <div onClick={() => setActiveTab('notifications')} className={`relative cursor-pointer p-2 rounded-lg transition-colors w-12 h-12 flex items-center justify-center ${activeTab === 'notifications' ? 'bg-[#313d45] text-[#e9edef]' : 'hover:bg-[#313d45] text-[#aebac1]'}`}>
            <Bell size={24} />
            {connectionRequests.length > 0 && <span className="absolute top-0 right-0 bg-[#00a884] text-[#111b21] text-[10px] font-bold px-1.5 py-0.5 rounded-full border-2 border-[#202c33]">{connectionRequests.length}</span>}
          </div>
          {/* Status */}
          <div onClick={() => setActiveTab('status')} className={`relative cursor-pointer p-2 rounded-lg transition-colors w-12 h-12 flex items-center justify-center ${activeTab === 'status' ? 'bg-[#313d45] text-[#e9edef]' : 'hover:bg-[#313d45] text-[#aebac1]'}`}>
            <CircleDashed size={24} className={recentUpdates.some(u => hasUnviewedStatus(u)) ? 'text-[#00a884] animate-pulse' : ''} />
            {recentUpdates.some(u => hasUnviewedStatus(u)) && (
              <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-[#00a884] rounded-full ring-2 ring-[#202c33]" />
            )}
          </div>
          {/* Communities / Groups */}
          <div onClick={() => setActiveTab('communities')} className={`relative cursor-pointer p-2 rounded-lg transition-colors w-12 h-12 flex items-center justify-center ${activeTab === 'communities' ? 'bg-[#313d45] text-[#e9edef]' : 'hover:bg-[#313d45] text-[#aebac1]'}`}>
            <Users size={24} />
            {totalUnreadGroups > 0 && <span className="absolute top-0 right-0 bg-[#00a884] text-[#111b21] text-[10px] font-bold px-1.5 py-0.5 rounded-full border-2 border-[#202c33]">{totalUnreadGroups > 99 ? '99+' : totalUnreadGroups}</span>}
          </div>
        </div>

        <div className="flex flex-col space-y-2 w-full items-center mb-2">
          {/* Connections */}
          <div onClick={() => setActiveTab('connections')} className={`cursor-pointer p-2 rounded-lg transition-colors w-12 h-12 flex items-center justify-center ${activeTab === 'connections' ? 'bg-[#313d45] text-[#e9edef]' : 'hover:bg-[#313d45] text-[#aebac1]'}`}>
            <Contact size={24} />
          </div>
          {/* Settings */}
          <div onClick={() => setActiveTab('settings')} className={`cursor-pointer p-2 rounded-lg transition-colors w-12 h-12 flex items-center justify-center ${activeTab === 'settings' ? 'bg-[#313d45] text-[#e9edef]' : 'hover:bg-[#313d45] text-[#aebac1]'}`}>
            <Settings size={24} />
          </div>
          {/* Profile Avatar */}
          <div onClick={() => setActiveTab('profile')} className={`cursor-pointer mt-1 p-1 rounded-full transition-colors ${activeTab === 'profile' ? 'ring-2 ring-[#00a884]' : 'hover:ring-2 hover:ring-[#313d45]'}`}>
            <div className="w-8 h-8 bg-[#00a884] text-[#111b21] rounded-full overflow-hidden flex items-center justify-center text-sm font-bold">
              {user.profilePhoto ? <img src={user.profilePhoto} alt="" className="w-full h-full object-cover" /> : user.displayName[0].toUpperCase()}
            </div>
          </div>
        </div>
      </div>

      {/* ── 2. DYNAMIC LEFT SIDEBAR ── */}
      <div className="w-[400px] flex flex-col bg-[#111b21] border-r border-[#313d45] z-0">
        {renderSidebarContent()}
      </div>

      {/* ── 3. MAIN CONTENT AREA ── */}
      <main className="flex-1 bg-[#0b141a] chat-thread-container flex flex-col relative overflow-hidden">
        {activeChat ? (
          activeChat.type === 'request' ? (
            /* ── Connection Request View ── */
            <div className="flex flex-col items-center justify-center h-full text-center p-8">
              <div className="w-20 h-20 rounded-full bg-[#313d45] flex items-center justify-center text-3xl font-bold text-[#8696a0] mb-4 overflow-hidden">
                {activeChat.recipient.profilePhoto ? <img src={activeChat.recipient.profilePhoto} alt="" className="w-full h-full object-cover" /> : activeChat.recipient.displayName[0].toUpperCase()}
              </div>
              <h2 className="text-2xl font-semibold text-[#e9edef] mb-2">{activeChat.recipient.displayName}</h2>
              <p className="text-[#8696a0] text-[15px] leading-relaxed mb-6 max-w-md">PIN: {activeChat.recipient.pin} wants to connect. Accepting will establish an end-to-end encrypted connection.</p>
              <div className="flex gap-4">
                <button onClick={() => { handleRequestRespond(activeChat.requestDetails._id, 'accept'); setActiveChat(null); }} className="px-8 py-3 bg-[#00a884] hover:bg-[#00bfa5] text-[#111b21] font-bold rounded-xl transition-colors border-none cursor-pointer">✓ Accept</button>
                <button onClick={() => { handleRequestRespond(activeChat.requestDetails._id, 'reject'); setActiveChat(null); }} className="px-8 py-3 bg-[#202c33] hover:bg-[#2a3942] text-red-400 font-bold rounded-xl transition-colors border border-red-500/30 cursor-pointer">✕ Reject</button>
              </div>
            </div>
          ) : (
            /* ── CHAT THREAD ── */
            <div className="flex flex-col h-full">

              {/* Contact Side Panel */}
              {showContactPanel && activeChat.type === 'personal' && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setShowContactPanel(false)} />
                  <div className="absolute right-0 top-0 h-full w-[320px] bg-[#111b21] border-l border-[#313d45] z-50 flex flex-col shadow-2xl overflow-y-auto" style={{ scrollbarWidth: 'thin', scrollbarColor: '#313d45 transparent' }}>
                    <div className="flex items-center justify-between px-4 py-4 border-b border-[#313d45]">
                      <h3 className="text-[#e9edef] font-semibold text-[17px]">Contact Info</h3>
                      <button onClick={() => setShowContactPanel(false)} className="text-[#aebac1] hover:text-[#e9edef] bg-transparent border-none cursor-pointer"><X size={20} /></button>
                    </div>
                    <div className="flex flex-col items-center py-6 px-4 border-b border-[#313d45]">
                      <div className="w-24 h-24 rounded-full bg-[#313d45] flex items-center justify-center text-4xl font-bold text-[#8696a0] mb-3 overflow-hidden">
                        {activeChat.recipient.profilePhoto ? <img src={activeChat.recipient.profilePhoto} alt="" className="w-full h-full object-cover" /> : (activeChat.nickname || activeChat.recipient.displayName)[0].toUpperCase()}
                      </div>
                      <h3 className="text-[#e9edef] font-semibold text-xl">{activeChat.nickname || activeChat.recipient.displayName}</h3>
                      {activeChat.nickname && <p className="text-[#8696a0] text-[13px]">{activeChat.recipient.displayName}</p>}

                      {/* Online Status */}
                      <div className="mt-1.5 text-[13px]">
                        {(() => { const p = onlineStatus[activeChat.recipient.pin]; if (!p) return <span className="text-[#8696a0]">●●●</span>; if (p.isOnline) return <span className="text-[#00a884]">● Online</span>; return <span className="text-[#8696a0]">{formatLastSeen(p.lastSeen)}</span>; })()}
                      </div>

                      {/* Relationship and Note displayed separately where Online is written */}
                      {(activeChat.relationship || activeChat.relationshipNote) && (
                        <div className="mt-3 flex flex-col items-center gap-1.5 w-full px-4">
                          {activeChat.relationship && (
                            <span className="px-3 py-0.5 rounded-full text-xs font-semibold bg-[#00a884]/15 text-[#00a884] border border-[#00a884]/30 shadow-sm">
                              {activeChat.relationship}
                            </span>
                          )}
                          {activeChat.relationshipNote && (
                            <p className="text-xs text-[#8696a0] bg-[#202c33] px-3 py-1.5 rounded-xl border border-[#313d45] text-center w-full max-w-[250px] break-words">
                              {activeChat.relationshipNote}
                            </p>
                          )}
                        </div>
                      )}

                      <div className="flex gap-3 mt-4">
                        <button onClick={() => { setShowContactPanel(false); handleStartCall('voice'); }} disabled={activeChat.pausedBy?.length > 0} className="flex items-center gap-2 px-4 py-2 bg-[#00a884] hover:bg-[#00bfa5] text-[#111b21] rounded-xl font-semibold text-sm border-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"><Phone size={16} /> Voice</button>
                        <button onClick={() => { setShowContactPanel(false); handleStartCall('video'); }} disabled={activeChat.pausedBy?.length > 0} className="flex items-center gap-2 px-4 py-2 bg-[#202c33] hover:bg-[#2a3942] text-[#00a884] rounded-xl font-semibold text-sm border border-[#00a884]/40 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"><Video size={16} /> Video</button>
                      </div>
                    </div>
                    <div className="p-4 space-y-4">
                      <div>
                        <p className="text-[11px] text-[#8696a0] font-semibold tracking-wider uppercase mb-2">Connection ID</p>
                        <div className="flex items-center justify-between bg-[#202c33] rounded-lg px-3 py-2 border border-[#313d45]">
                          <span className="text-[#e9edef] text-[13px] font-mono">{activeChat.recipient.pin}</span>
                          <button onClick={() => navigator.clipboard.writeText(activeChat.recipient.pin)} className="text-[#8696a0] hover:text-[#00a884] bg-transparent border-none cursor-pointer text-[11px]">Copy</button>
                        </div>
                      </div>
                      <div>
                        <p className="text-[11px] text-[#8696a0] font-semibold tracking-wider uppercase mb-2">Nickname <span className="normal-case">(only visible to you)</span></p>
                        <div className="flex gap-2">
                          <input type="text" placeholder={activeChat.recipient.displayName} value={renameInput} maxLength={30} onChange={e => setRenameInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleSaveContactInfo()} className="flex-1 bg-[#111b21] border border-[#313d45] rounded-lg px-3 py-2 text-sm text-[#e9edef] outline-none focus:border-[#00a884] transition-colors" />
                          <button onClick={() => handleSaveContactInfo()} className="px-3 py-2 bg-[#00a884] hover:bg-[#00bfa5] text-[#111b21] rounded-lg text-sm font-semibold border-none cursor-pointer">Save</button>
                        </div>
                      </div>
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <p className="text-[11px] text-[#8696a0] font-semibold tracking-wider uppercase">Relationship</p>
                          <span className="text-[10px] text-[#8696a0]">(Visible to both)</span>
                        </div>
                        <div className="flex flex-wrap gap-2 mb-2">
                          {['Buddy', 'Lover', 'Friends', 'Family'].map(label => (
                            <button
                              key={label}
                              type="button"
                              onClick={() => {
                                const next = relationshipInput === label ? '' : label;
                                setRelationshipInput(next);
                                handleSaveContactInfo({ relationship: next });
                              }}
                              className={`px-3 py-1 rounded-full text-[12px] font-medium border transition-colors cursor-pointer ${relationshipInput === label ? 'border-[#00a884] bg-[#00a884]/15 text-[#00a884]' : 'border-[#313d45] bg-transparent text-[#8696a0] hover:border-[#00a884]/50'}`}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                        <input
                          type="text"
                          placeholder="Or custom relationship…"
                          value={['Buddy', 'Lover', 'Friends', 'Family'].includes(relationshipInput) ? '' : relationshipInput}
                          maxLength={30}
                          onChange={e => setRelationshipInput(e.target.value)}
                          onBlur={() => handleSaveContactInfo()}
                          onKeyDown={e => e.key === 'Enter' && handleSaveContactInfo()}
                          className="w-full bg-[#111b21] border border-[#313d45] rounded-lg px-3 py-2 text-sm text-[#e9edef] outline-none focus:border-[#00a884] transition-colors mb-3"
                        />

                        {/* Note under Relationship */}
                        <div className="flex items-center justify-between mb-1.5">
                          <p className="text-[11px] text-[#8696a0] font-semibold tracking-wider uppercase">About / Note</p>
                          <span className="text-[10px] text-[#8696a0]">(Visible to both)</span>
                        </div>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            placeholder="Write something under relationship…"
                            value={relationshipNoteInput}
                            maxLength={80}
                            onChange={e => setRelationshipNoteInput(e.target.value)}
                            onKeyDown={e => e.key === 'Enter' && handleSaveContactInfo()}
                            className="flex-1 bg-[#111b21] border border-[#313d45] rounded-lg px-3 py-2 text-sm text-[#e9edef] outline-none focus:border-[#00a884] transition-colors"
                          />
                          <button
                            onClick={() => handleSaveContactInfo()}
                            className="px-3 py-2 bg-[#00a884] hover:bg-[#00bfa5] text-[#111b21] rounded-lg text-sm font-semibold border-none cursor-pointer"
                          >
                            Save
                          </button>
                        </div>
                        {contactSaving && <p className="text-[#8696a0] text-[12px] mt-1">Saving…</p>}
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* Group Info Side Panel */}
              {showGroupPanel && activeChat.type === 'group' && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setShowGroupPanel(false)} />
                  <div className="absolute right-0 top-0 h-full w-[360px] bg-[#111b21] border-l border-[#313d45] z-50 flex flex-col shadow-2xl overflow-y-auto" style={{ scrollbarWidth: 'thin', scrollbarColor: '#313d45 transparent' }}>
                    <div className="flex items-center justify-between px-4 py-4 border-b border-[#313d45]">
                      <h3 className="text-[#e9edef] font-semibold text-[17px]">Group Info</h3>
                      <button onClick={() => setShowGroupPanel(false)} className="text-[#aebac1] hover:text-[#e9edef] bg-transparent border-none cursor-pointer"><X size={20} /></button>
                    </div>

                    {groupInfoLoading ? (
                      <div className="flex items-center justify-center p-8 text-[#00a884] font-medium animate-pulse text-sm">Loading group details...</div>
                    ) : groupInfoData ? (
                      <div className="p-4 space-y-5">
                        <div className="flex flex-col items-center py-4 border-b border-[#313d45]">
                          <div className="relative mb-3 group/gphoto">
                            <div className="w-20 h-20 rounded-full bg-[#00a884] text-[#111b21] flex items-center justify-center text-3xl font-bold overflow-hidden shadow-lg border-2 border-[#00a884]/40">
                              {groupInfoData.group.profilePhoto ? (
                                <img src={groupInfoData.group.profilePhoto} alt="" className="w-full h-full object-cover" />
                              ) : (
                                (groupInfoData.group.name || 'G')[0].toUpperCase()
                              )}
                            </div>
                            <label
                              className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-[#00a884] hover:bg-[#00bfa5] text-[#111b21] flex items-center justify-center cursor-pointer shadow-md border-2 border-[#202c33] z-10 transition-transform hover:scale-110"
                              title="Upload Group Photo"
                            >
                              <Camera size={14} />
                              <input type="file" accept="image/*" onChange={handleGroupPhotoUpload} className="hidden" />
                            </label>
                          </div>
                          {groupInfoData.group.profilePhoto && (
                            <button
                              type="button"
                              onClick={handleRemoveGroupPhoto}
                              className="text-[11px] text-red-400 hover:underline bg-transparent border-none cursor-pointer mb-2"
                            >
                              Remove Photo
                            </button>
                          )}

                          <form onSubmit={handleRenameGroup} className="w-full text-center px-2">
                            <div className="flex items-center justify-center gap-2 mb-1">
                              <input
                                type="text"
                                value={editGroupNameInput}
                                onChange={e => setEditGroupNameInput(e.target.value)}
                                maxLength={30}
                                className="bg-transparent text-[#e9edef] font-bold text-xl text-center border-b border-transparent focus:border-[#00a884] outline-none px-2 py-1 transition-colors"
                              />
                            </div>
                            {editGroupNameInput.trim() !== groupInfoData.group.name && (
                              <button type="submit" disabled={groupRenaming} className="px-3 py-1 bg-[#00a884] hover:bg-[#00bfa5] text-[#111b21] font-bold text-xs rounded-lg border-none cursor-pointer">
                                {groupRenaming ? 'Saving...' : 'Save Name'}
                              </button>
                            )}
                          </form>

                          <p className="text-[#8696a0] text-xs mt-1.5">
                            Group • {groupInfoData.group.memberCount} {groupInfoData.group.memberCount === 1 ? 'member' : 'members'}
                          </p>
                        </div>

                        <div className="bg-[#202c33] rounded-xl p-3.5 border border-[#313d45] space-y-3">
                          <div>
                            <p className="text-[11px] text-[#8696a0] font-semibold tracking-wider uppercase mb-1">Shareable Group PIN</p>
                            <div className="flex items-center justify-between bg-[#111b21] rounded-lg px-3 py-2 border border-[#313d45]">
                              <span className="text-[#00a884] font-mono text-sm font-bold tracking-wide">{groupInfoData.group.pin}</span>
                              <button onClick={() => copyGroupPinToClipboard(groupInfoData.group.pin)} className="text-[#8696a0] hover:text-[#00a884] bg-transparent border-none cursor-pointer text-xs font-medium">
                                {groupCopyStatus}
                              </button>
                            </div>
                          </div>

                          <div>
                            <p className="text-[11px] text-[#8696a0] font-semibold tracking-wider uppercase mb-1">Created By</p>
                            <p className="text-[#e9edef] text-xs">
                              👑 <span className="font-semibold text-white">{groupInfoData.group.creatorName}</span> <span className="font-mono text-[#8696a0]">({groupInfoData.group.createdBy})</span>
                            </p>
                            {groupInfoData.group.createdAt && (
                              <p className="text-[#8696a0] text-[11px] mt-0.5">
                                Created on {new Date(groupInfoData.group.createdAt).toLocaleDateString()}
                              </p>
                            )}
                          </div>
                        </div>

                        <div>
                          <div className="flex items-center justify-between mb-2.5 px-1">
                            <h4 className="text-[#8696a0] text-xs font-semibold uppercase tracking-wider">
                              Members ({groupInfoData.members.length})
                            </h4>
                            {user.pin === groupInfoData.group.createdBy && (
                              <span className="text-[10px] bg-[#00a884]/15 text-[#00a884] px-2 py-0.5 rounded-md font-semibold border border-[#00a884]/30">
                                Admin Control Active
                              </span>
                            )}
                          </div>

                          <div className="space-y-2">
                            {groupInfoData.members.map(m => {
                              const isAdmin = m.role === 'admin';
                              const isMe = m.pin === user.pin;
                              const canRemove = user.pin === groupInfoData.group.createdBy && !isAdmin && !isMe;

                              return (
                                <div key={m.pin} className="flex items-center justify-between p-2.5 rounded-xl bg-[#202c33] border border-[#313d45]">
                                  <div className="flex items-center space-x-3 min-w-0 flex-1">
                                    <div className="relative w-10 h-10 rounded-full bg-[#313d45] flex items-center justify-center font-bold text-[#8696a0] overflow-hidden flex-shrink-0">
                                      {m.profilePhoto ? <img src={m.profilePhoto} alt="" className="w-full h-full object-cover" /> : m.displayName[0].toUpperCase()}
                                      <span className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-[#202c33] ${m.isOnline ? 'bg-[#00a884]' : 'bg-[#8696a0]'}`} />
                                    </div>
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center space-x-1.5">
                                        <h5 className="text-[#e9edef] font-medium text-sm truncate">{m.displayName}</h5>
                                        {isMe && <span className="text-[10px] text-[#8696a0]">(You)</span>}
                                      </div>
                                      <p className="text-[#8696a0] text-xs truncate font-mono">PIN: {m.pin}</p>
                                    </div>
                                  </div>

                                  <div className="flex items-center space-x-2 pl-2">
                                    {isAdmin ? (
                                      <span className="text-[11px] bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded-md font-semibold border border-amber-500/30">
                                        👑 Admin
                                      </span>
                                    ) : (
                                      <span className="text-[11px] text-[#8696a0] bg-[#111b21] px-2 py-0.5 rounded-md">
                                        Member
                                      </span>
                                    )}

                                    {canRemove && (
                                      <button
                                        onClick={() => handleRemoveGroupMember(m.pin, m.displayName)}
                                        className="p-1.5 text-red-400 hover:text-red-300 hover:bg-red-500/20 rounded-lg border-none cursor-pointer transition-colors"
                                        title="Remove member from group"
                                      >
                                        <Trash2 size={16} />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        <div className="pt-2">
                          <button
                            onClick={() => handleDisconnect(activeChat.conversationId)}
                            className="w-full py-3 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-xl font-semibold text-sm border border-red-500/30 cursor-pointer flex items-center justify-center gap-2 transition-colors"
                          >
                            <Trash2 size={16} /> Leave Group
                          </button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                </>
              )}

              {/* ── Chat Header ── */}
              <div className="flex items-center justify-between px-4 py-3 bg-[#202c33] border-b border-[#313d45] flex-shrink-0">
                <div className="flex items-center gap-3 cursor-pointer flex-1 min-w-0" onClick={activeChat.type === 'personal' ? handleOpenContactPanel : (activeChat.type === 'group' ? handleOpenGroupPanel : undefined)}>
                  <div className="w-10 h-10 rounded-full bg-[#313d45] flex items-center justify-center text-[#8696a0] font-medium text-lg overflow-hidden flex-shrink-0">
                    {activeChat.type === 'group' ? (
                      activeChat.recipient?.profilePhoto ? (
                        <img src={activeChat.recipient.profilePhoto} alt="" className="w-full h-full object-cover rounded-full" />
                      ) : (
                        <span className="text-[#00a884] font-bold text-base">{(activeChat.recipient?.displayName || 'G')[0].toUpperCase()}</span>
                      )
                    ) : (
                      activeChat.recipient?.profilePhoto ? (
                        <img src={activeChat.recipient.profilePhoto} alt="" className="w-full h-full object-cover" />
                      ) : (
                        (activeChat.nickname || activeChat.recipient.displayName)[0].toUpperCase()
                      )
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h4 className="text-[#e9edef] font-semibold text-[16px] truncate">{activeChat.type === 'personal' && activeChat.nickname ? activeChat.nickname : activeChat.recipient.displayName}</h4>
                      {activeChat.type === 'personal' && activeChat.relationship && (
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#00a884]/15 text-[#00a884] border border-[#00a884]/30 flex-shrink-0 tracking-wide">
                          {activeChat.relationship}
                        </span>
                      )}
                    </div>
                    <p className="text-[#8696a0] text-[13px] truncate">
                      {activeChat.type === 'group' ? `Group PIN: ${activeChat.recipient.pin}` : (() => { const p = onlineStatus[activeChat.recipient.pin]; if (!p) return '●●●'; if (p.isOnline) return 'Online'; return formatLastSeen(p.lastSeen); })()}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  <button onClick={() => handleStartCall('voice')} disabled={activeChat.type !== 'group' && activeChat.pausedBy?.length > 0} className="p-2 hover:bg-[#313d45] rounded-full text-[#aebac1] bg-transparent border-none cursor-pointer disabled:opacity-40" title="Voice Call"><Phone size={20} /></button>
                  <button onClick={() => handleStartCall('video')} disabled={activeChat.type !== 'group' && activeChat.pausedBy?.length > 0} className="p-2 hover:bg-[#313d45] rounded-full text-[#aebac1] bg-transparent border-none cursor-pointer disabled:opacity-40" title="Video Call"><Video size={20} /></button>
                  {activeChat.type !== 'group' && (
                    <button onClick={togglePauseConnection} className={`p-2 hover:bg-[#313d45] rounded-full bg-transparent border-none cursor-pointer ${activeChat.pausedBy?.includes(user.pin) ? 'text-yellow-400' : 'text-[#aebac1]'}`} title={activeChat.pausedBy?.includes(user.pin) ? 'Resume' : 'Pause'}>
                      {activeChat.pausedBy?.includes(user.pin) ? '▶' : '⏸'}
                    </button>
                  )}
                  {activeChat.type === 'group' && (
                    <button onClick={() => copyGroupPinToClipboard(activeChat.recipient.pin)} className="px-2 py-1 text-[#00a884] text-[12px] bg-transparent border border-[#00a884]/30 rounded-full cursor-pointer hover:bg-[#00a884]/10 transition-colors" title="Copy Group PIN">
                      {groupCopyStatus}
                    </button>
                  )}
                  <button onClick={() => handleDisconnect(activeChat.conversationId)} className="p-2 hover:bg-[#313d45] rounded-full text-red-400 bg-transparent border-none cursor-pointer" title={activeChat.type === 'group' ? 'Leave Group' : 'Disconnect'}><Trash2 size={18} /></button>
                  <button onClick={() => { setActiveChat(null); setShowContactPanel(false); }} className="p-2 hover:bg-[#313d45] rounded-full text-[#aebac1] bg-transparent border-none cursor-pointer" title="Close"><X size={20} /></button>
                </div>
              </div>

              {/* ── Messages Area ── */}
              <div className="flex-1 overflow-y-auto px-4 py-2" style={{ scrollbarWidth: 'thin', scrollbarColor: '#313d45 transparent' }}>
                <div className="flex items-center justify-center py-3">
                  <span className={`text-[12px] px-3 py-1 rounded-full font-medium transition-colors ${isDarkMode
                      ? 'text-[#8696a0] bg-[#182229] border border-[#313d45]'
                      : 'text-[#475569] bg-white border border-[#e2e8f0] shadow-sm'
                    }`}>👻 GhostPing secure channel active</span>
                </div>

                {messages.map(msg => {
                  const isMe = msg.senderPin === user.pin;
                  const isSystem = msg.senderPin === 'system';
                  if (isSystem) return (
                    <div key={msg._id} className="flex items-center justify-center py-2">
                      <span className={`text-[12px] px-3 py-1 rounded-full font-medium transition-colors ${isDarkMode
                          ? 'text-[#8696a0] bg-[#182229] border border-[#313d45]'
                          : 'text-[#475569] bg-white border border-[#e2e8f0] shadow-sm'
                        }`}>{msg.text}</span>
                    </div>
                  );

                  const repliedMsg = msg.replyTo ? messages.find(m => m._id === msg.replyTo) : null;
                  const isSelected = selectedMessages.includes(msg._id);

                  return (
                    <div key={msg._id} id={`msg-${msg._id}`} className={`flex mb-1 ${isMe ? 'justify-end' : 'justify-start'}`}
                      onClick={() => isBulkSelectMode && toggleSelectMessage(msg._id)} style={isBulkSelectMode ? { cursor: 'pointer' } : {}}>
                      <div className="relative flex items-end gap-2 max-w-[75%]" style={{ flexDirection: isMe ? 'row-reverse' : 'row' }}>

                        {/* Bulk select checkbox */}
                        {isBulkSelectMode && (
                          <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-all ${isSelected ? 'bg-[#00a884] border-[#00a884]' : 'border-[#8696a0] bg-transparent'}`}>
                            {isSelected && <span className="text-[#111b21] text-[10px] font-bold">✓</span>}
                          </div>
                        )}

                        {/* Slide to Reply Indicator */}
                        {draggedMessageId === msg._id && Math.abs(dragDeltaX) > 0 && (
                          <div
                            className={`absolute top-1/2 -translate-y-1/2 flex items-center justify-center pointer-events-none ${isMe ? 'right-1' : 'left-1'}`}
                            style={{
                              transform: `scale(${Math.min(Math.abs(dragDeltaX) / 55, 1.1)})`,
                              opacity: Math.min(Math.abs(dragDeltaX) / 35, 1),
                              zIndex: 10
                            }}
                          >
                            <div className={`w-8 h-8 rounded-full flex items-center justify-center border transition-all ${Math.abs(dragDeltaX) >= 55 ? 'bg-[#00a884] border-[#00a884] text-[#111b21] scale-110 shadow-lg shadow-[#00a884]/20' : 'bg-[#182229] border-[#313d45] text-[#8696a0]'}`}>
                              <svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" style={{ transform: isMe ? 'scaleX(1)' : 'scaleX(-1)' }}>
                                <path d="M9 14L4 9l5-5" />
                                <path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5v0a5.5 5.5 0 0 1-5.5 5.5H11" />
                              </svg>
                            </div>
                          </div>
                        )}

                        {/* Message Bubble */}
                        <div
                          onTouchStart={(e) => handleTouchStart(e, msg)}
                          onTouchMove={(e) => handleTouchMove(e)}
                          onTouchEnd={() => handleTouchEnd(msg)}
                          onMouseDown={(e) => handleMouseDown(e, msg)}
                          onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); handleMessageClick(e, msg); }}
                          className={`relative rounded-xl px-3.5 py-2 shadow-md ${isMe
                            ? 'bubble-sent bg-[#005c4b] rounded-br-sm text-white'
                            : 'bubble-received bg-[#1f2c34] rounded-bl-sm border border-white/[0.08] text-[#e9edef]'
                            } ${msg.sending ? 'opacity-70' : ''}`}
                          style={{
                            transform: draggedMessageId === msg._id ? `translateX(${dragDeltaX}px)` : 'none',
                            transition: draggedMessageId === msg._id ? 'none' : 'transform 0.25s cubic-bezier(0.1, 0.8, 0.25, 1)',
                            userSelect: 'none',
                            touchAction: 'pan-y'
                          }}
                        >

                          {/* Reactions picker */}
                          <AnimatePresence>
                            {reactionsOpenMessageId === msg._id && (
                              <motion.div initial={{ opacity: 0, y: 10, scale: 0.8 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.9 }}
                                className="reaction-picker-popup absolute bottom-full mb-2 flex gap-1 bg-[#111b21] px-3 py-1.5 rounded-full shadow-lg border border-[#313d45] z-30"
                                style={isMe ? { right: 0 } : { left: 0 }} onClick={e => e.stopPropagation()}>
                                {['👍', '❤️', '😂', '😮', '😢', '🙏'].map((emoji, idx) => (
                                  <motion.button key={emoji} type="button" initial={{ opacity: 0, scale: 0.3 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: idx * 0.03 }}
                                    onClick={e => { e.stopPropagation(); handleReactToMessage(msg, emoji); setReactionsOpenMessageId(null); }}
                                    className="text-xl cursor-pointer hover:scale-125 transition-transform bg-transparent border-none p-0.5">
                                    {emoji}
                                  </motion.button>
                                ))}
                              </motion.div>
                            )}
                          </AnimatePresence>
                          {/* Group sender name */}
                          {!isMe && activeChat.type === 'group' && (
                            <span className="block text-[#00a884] text-[12px] font-semibold mb-1">{msg.senderName || msg.senderPin}</span>
                          )}

                          {/* Reply Preview */}
                          {repliedMsg && (
                            <div className={`reply-preview-bubble rounded-lg px-3 py-2 mb-2 border-l-4 border-[#00a884] cursor-pointer transition-colors ${isDarkMode ? 'bg-[#182229]' : 'bg-black/5 hover:bg-black/10'}`}
                              onClick={e => { e.stopPropagation(); const el = document.getElementById(`msg-${repliedMsg._id}`); if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.add('highlight-reply'); setTimeout(() => el.classList.remove('highlight-reply'), 1500); } }}>
                              <span className="block text-[#00a884] text-[11px] font-semibold">{repliedMsg.senderPin === user.pin ? 'You' : repliedMsg.senderName || repliedMsg.senderPin}</span>
                              <span className={`reply-preview-text block text-[12px] truncate ${isDarkMode ? 'text-[#8696a0]' : 'text-[#54656f]'}`}>{repliedMsg.deletedForEveryone ? 'This message was deleted' : repliedMsg.text}</span>
                            </div>
                          )}

                          {/* Message Text */}
                          <p className={`text-[#e9edef] text-[14px] leading-relaxed break-words whitespace-pre-wrap ${msg.deletedForEveryone ? 'italic opacity-60' : ''}`}>{msg.text}</p>

                          {/* Time + status */}
                          <div className="flex items-center justify-end gap-1 mt-1 select-none">
                            {(msg.starredBy || []).includes(user.pin) && (
                              <Star size={11} className="fill-yellow-400 text-yellow-400 flex-shrink-0" />
                            )}
                            <span className="text-[#8696a0] text-[11px]">{new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                            {msg.sending ? (
                              <span className="text-[10px] text-[#8696a0]">🕒</span>
                            ) : (
                              isMe && renderMessageTicks(msg.status)
                            )}
                          </div>

                          {/* Reactions */}
                          {msg.reactions && msg.reactions.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1">
                              {Object.entries(msg.reactions.reduce((acc, r) => { acc[r.emoji] = (acc[r.emoji] || 0) + 1; return acc; }, {})).map(([emoji, count]) => (
                                <span key={emoji} className="text-[12px] bg-[#313d45] rounded-full px-2 py-0.5">{emoji} {count}</span>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Quick Action Buttons beside Message (Emoji React + 3-dots Options Menu) */}
                        {!msg.deletedForEveryone && !isBulkSelectMode && (
                          <div className="flex items-center gap-0.5 self-center text-[#8696a0] flex-shrink-0">
                            {/* Emoji Outline Button to react directly */}
                            <button
                              type="button"
                              onClick={e => {
                                e.stopPropagation();
                                setReactionsOpenMessageId(reactionsOpenMessageId === msg._id ? null : msg._id);
                              }}
                              className={`reaction-toggle-btn react-btn-${msg._id} p-1.5 rounded-full hover:bg-[#202c33] transition-colors cursor-pointer bg-transparent border-none flex items-center justify-center ${reactionsOpenMessageId === msg._id ? 'text-[#00a884] bg-[#202c33]' : 'text-[#8696a0] hover:text-[#00a884]'}`}
                              title="React with emoji"
                            >
                              <Smile size={16} />
                            </button>

                            {/* 3-dots Options Menu (React, Reply, Forward, Star, Edit, Delete for me, Delete for everyone) */}
                            <button
                              id={`dots-btn-${msg._id}`}
                              type="button"
                              onClick={e => {
                                e.stopPropagation();
                                handleMessageClick(e, msg);
                              }}
                              className="p-1.5 rounded-full text-[#8696a0] hover:text-[#e9edef] hover:bg-[#202c33] transition-colors cursor-pointer bg-transparent border-none flex items-center justify-center"
                              title="Message options"
                            >
                              <MoreVertical size={16} />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>

              {/* ── Input Footer ── */}
              <div className="flex-shrink-0 px-4 py-3 bg-[#202c33] border-t border-[#313d45]">
                {isBulkSelectMode ? (
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <button onClick={() => { setIsBulkSelectMode(false); setSelectedMessages([]); }} className="text-[#8696a0] hover:text-[#e9edef] bg-transparent border-none cursor-pointer text-xl leading-none">×</button>
                      <span className="text-sm font-semibold text-[#e9edef]">{selectedMessages.length} selected</span>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={handleBulkStar} disabled={selectedMessages.length === 0} className="px-4 py-2 bg-[#313d45] text-yellow-400 rounded-lg text-sm font-medium border-none cursor-pointer disabled:opacity-50 flex items-center gap-1">⭐ Star</button>
                      <button onClick={handleBulkDelete} disabled={selectedMessages.length === 0} className="px-4 py-2 bg-red-500/10 text-red-400 rounded-lg text-sm font-medium border-none cursor-pointer disabled:opacity-50">🗑️ Delete</button>
                    </div>
                  </div>
                ) : activeChat.pausedBy && activeChat.pausedBy.length > 0 ? (
                  <div className="flex items-center justify-center gap-3 py-2">
                    <span className="text-yellow-400 text-[13px]">⚠️ {activeChat.pausedBy.includes(user.pin) ? 'You have paused this connection.' : 'Partner has paused this connection.'}</span>
                    {activeChat.pausedBy.includes(user.pin) && <button onClick={togglePauseConnection} className="text-[#00a884] text-[13px] font-medium border-none bg-transparent cursor-pointer hover:underline">Resume</button>}
                  </div>
                ) : (
                  <>
                    {replyingTo && (
                      <div className={`reply-preview-bar flex items-center justify-between rounded-lg px-3 py-2 mb-2 border-l-4 border-[#00a884] transition-colors ${isDarkMode
                          ? 'bg-[#182229] text-[#e9edef]'
                          : 'bg-white text-[#111b21] shadow-sm border-t border-r border-b border-[#e2e8f0]'
                        }`}>
                        <div className="min-w-0 flex-1 mr-3">
                          <span className="block text-[#00a884] text-[12px] font-semibold">Replying to {replyingTo.senderPin === user.pin ? 'You' : replyingTo.senderName || replyingTo.senderPin}</span>
                          <span className={`reply-preview-text block text-[12px] truncate ${isDarkMode ? 'text-[#8696a0]' : 'text-[#54656f]'}`}>{replyingTo.text}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setReplyingTo(null)}
                          className={`reply-close-btn bg-transparent border-none cursor-pointer text-lg leading-none font-bold transition-colors ${isDarkMode ? 'text-[#8696a0] hover:text-[#e9edef]' : 'text-[#54656f] hover:text-[#111b21]'
                            }`}
                          title="Cancel Reply"
                        >
                          ×
                        </button>
                      </div>
                    )}
                    <form onSubmit={handleSendMessage} className="flex items-end gap-3">
                      {/* Emoji Picker */}
                      <div className="relative pb-1" ref={emojiPickerRef}>
                        <button type="button" onClick={() => setShowEmojiPicker(!showEmojiPicker)} className={`text-[22px] hover:scale-110 transition-transform bg-transparent border-none cursor-pointer ${showEmojiPicker ? 'scale-110' : ''}`} title="Emoji">😊</button>
                        {showEmojiPicker && (
                          <div className="absolute bottom-full mb-2 left-0 w-[320px] bg-[#111b21] border border-[#313d45] rounded-xl shadow-2xl z-50 overflow-hidden">
                            <div className="p-2 border-b border-[#313d45]">
                              <input type="text" placeholder="Search emojis..." value={emojiSearch} onChange={e => setEmojiSearch(e.target.value)} autoFocus className="w-full bg-[#202c33] border border-[#313d45] rounded-lg px-3 py-1.5 text-sm text-[#e9edef] placeholder-[#8696a0] outline-none focus:border-[#00a884] transition-colors" />
                            </div>
                            {!emojiSearch && (
                              <div className="flex gap-2 px-2 py-2 border-b border-[#313d45]">
                                {Object.entries(EMOJI_CATEGORIES).map(([key, cat]) => (
                                  <button key={key} type="button" onClick={() => setEmojiCategory(key)} className={`text-[18px] p-1 rounded-lg transition-colors border-none cursor-pointer ${emojiCategory === key ? 'bg-[#313d45]' : 'bg-transparent hover:bg-[#202c33]'}`}>{cat.label}</button>
                                ))}
                              </div>
                            )}
                            <div className="grid grid-cols-8 gap-0.5 p-2 max-h-[200px] overflow-y-auto" style={{ scrollbarWidth: 'thin', scrollbarColor: '#313d45 transparent' }}>
                              {(emojiSearch ? SEARCHABLE_EMOJIS.filter(i => i.keywords.includes(emojiSearch.toLowerCase())).map(i => i.emoji) : EMOJI_CATEGORIES[emojiCategory]?.list || []).map((emoji, idx) => (
                                <button key={`${emoji}-${idx}`} type="button" onClick={() => handleEmojiClick(emoji)} className="text-[22px] p-1 hover:bg-[#313d45] rounded-lg transition-colors cursor-pointer bg-transparent border-none">{emoji}</button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                      <textarea
                        ref={messageInputRef}
                        rows={1}
                        placeholder="Write a message... (Shift+Enter for new line)"
                        value={messageText}
                        onChange={(e) => {
                          setMessageText(e.target.value);
                          e.target.style.height = 'auto';
                          e.target.style.height = `${Math.min(e.target.scrollHeight, 140)}px`;
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            if (e.shiftKey) {
                              // Shift+Enter: allow default behavior to create a new line
                              return;
                            }
                            // Plain Enter: send the message immediately
                            e.preventDefault();
                            handleSendMessage(e);
                          }
                        }}
                        maxLength={20000}
                        className="flex-1 bg-[#2a3942] border border-[#313d45] rounded-xl px-4 py-2.5 text-sm text-[#e9edef] placeholder-[#8696a0] outline-none focus:border-[#00a884] transition-colors resize-none max-h-[140px] overflow-y-auto leading-relaxed"
                        style={{ minHeight: '42px', height: '42px' }}
                      />
                      <button type="submit" className="w-10 h-10 bg-[#00a884] hover:bg-[#00bfa5] rounded-full flex items-center justify-center text-[#111b21] border-none cursor-pointer transition-colors flex-shrink-0 mb-0.5" title="Send">
                        <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" /></svg>
                      </button>
                    </form>
                  </>
                )}
              </div>
            </div>
          )
        ) : (
          /* ── Welcome / No Chat Selected ── */
          <div className="flex flex-col items-center justify-center h-full text-center relative border-b-8 border-[#00a884]">
            <div className="bg-[#111b21] p-10 rounded-2xl flex flex-col items-center text-center max-w-[420px] shadow-lg">
              <div className="w-24 h-24 mb-6 bg-gradient-to-br from-[#1a2c33] to-[#0a1519] rounded-full flex items-center justify-center border border-[#00a884]/30 shadow-[0_0_30px_rgba(0,168,132,0.2)]">
                <Ghost size={48} className="text-[#00a884]" />
              </div>
              <h2 className="text-2xl font-semibold text-[#e9edef] mb-3">GhostPing — Secure Ghost Chat</h2>
              <p className="text-[#8696a0] text-[15px] leading-relaxed mb-6">Establish secure, credential-free chat connections using PIN handles. Select a chat from the left panel or visit Connections to start chatting.</p>
              <button onClick={() => setActiveTab('connections')} className="bg-[#00a884] hover:bg-[#00bfa5] text-[#111b21] font-semibold py-2.5 px-6 rounded-full transition-colors text-sm border-none cursor-pointer">New Connection</button>
            </div>
          </div>
        )}
      </main>

      {/* ══════════════════════════════════════════════════════════════════════
          MODALS & OVERLAYS
          ══════════════════════════════════════════════════════════════════════ */}

      {/* Create Group Modal */}
      {showCreateGroup && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setShowCreateGroup(false)}>
          <div className={`${isDarkMode ? 'bg-[#111b21] border-[#313d45] text-[#e9edef]' : 'bg-white border-[#e2e8f0] text-[#111b21] shadow-2xl'} rounded-2xl border p-6 w-full max-w-md transition-colors`} onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-4">
              <h3 className={`font-bold text-lg ${isDarkMode ? 'text-[#e9edef]' : 'text-[#111b21]'}`}>Create Group Chat</h3>
              <button onClick={() => setShowCreateGroup(false)} className={`${isDarkMode ? 'text-[#8696a0] hover:text-[#e9edef]' : 'text-[#64748b] hover:text-[#111b21]'} bg-transparent border-none cursor-pointer p-1`}><X size={20} /></button>
            </div>
            <form onSubmit={handleCreateGroup}>
              <input
                type="text"
                placeholder="E.g., Tech Talk, Project Alpha"
                value={newGroupName}
                onChange={e => setNewGroupName(e.target.value)}
                maxLength={30}
                required
                className={`w-full ${isDarkMode ? 'bg-[#202c33] border-[#313d45] text-[#e9edef] placeholder-[#8696a0]' : 'bg-[#f8fafc] border-[#cbd5e1] text-[#111b21] placeholder-[#94a3b8]'} border rounded-lg px-3 py-2.5 text-sm outline-none focus:border-[#00a884] transition-colors mb-3`}
              />
              <p className={`${isDarkMode ? 'text-[#8696a0]' : 'text-[#64748b]'} text-[13px] mb-4`}>Creating a group will generate a unique shareable Group PIN.</p>
              <div className="flex gap-2">
                <button type="button" onClick={() => setShowCreateGroup(false)} className={`flex-1 py-2.5 ${isDarkMode ? 'bg-[#202c33] hover:bg-[#2a3942] text-[#e9edef]' : 'bg-[#f1f5f9] hover:bg-[#e2e8f0] text-[#334155]'} rounded-lg font-semibold border-none cursor-pointer text-sm transition-colors`}>Cancel</button>
                <button type="submit" className="flex-1 py-2.5 bg-[#00a884] hover:bg-[#00bfa5] text-[#111b21] rounded-lg font-semibold border-none cursor-pointer text-sm transition-colors">Create</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Join Group Modal */}
      {showJoinGroup && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setShowJoinGroup(false)}>
          <div className={`${isDarkMode ? 'bg-[#111b21] border-[#313d45] text-[#e9edef]' : 'bg-white border-[#e2e8f0] text-[#111b21] shadow-2xl'} rounded-2xl border p-6 w-full max-w-md transition-colors`} onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-4">
              <h3 className={`font-bold text-lg ${isDarkMode ? 'text-[#e9edef]' : 'text-[#111b21]'}`}>Join Group Chat</h3>
              <button onClick={() => setShowJoinGroup(false)} className={`${isDarkMode ? 'text-[#8696a0] hover:text-[#e9edef]' : 'text-[#64748b] hover:text-[#111b21]'} bg-transparent border-none cursor-pointer p-1`}><X size={20} /></button>
            </div>
            <form onSubmit={handleJoinGroup}>
              <input
                type="text"
                placeholder="E.g., GRUP-ABCD"
                value={joinGroupPin}
                onChange={e => setJoinGroupPin(e.target.value)}
                maxLength={9}
                required
                className={`w-full ${isDarkMode ? 'bg-[#202c33] border-[#313d45] text-[#e9edef] placeholder-[#8696a0]' : 'bg-[#f8fafc] border-[#cbd5e1] text-[#111b21] placeholder-[#94a3b8]'} border rounded-lg px-3 py-2.5 text-sm outline-none focus:border-[#00a884] transition-colors mb-3`}
              />
              <p className={`${isDarkMode ? 'text-[#8696a0]' : 'text-[#64748b]'} text-[13px] mb-4`}>Enter the 9-character Group PIN (format: GRUP-XXXX) to join.</p>
              <div className="flex gap-2">
                <button type="button" onClick={() => setShowJoinGroup(false)} className={`flex-1 py-2.5 ${isDarkMode ? 'bg-[#202c33] hover:bg-[#2a3942] text-[#e9edef]' : 'bg-[#f1f5f9] hover:bg-[#e2e8f0] text-[#334155]'} rounded-lg font-semibold border-none cursor-pointer text-sm transition-colors`}>Cancel</button>
                <button type="submit" className="flex-1 py-2.5 bg-[#00a884] hover:bg-[#00bfa5] text-[#111b21] rounded-lg font-semibold border-none cursor-pointer text-sm transition-colors">Join Group</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* QR Scanner Modal */}
      {showScanner && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={stopScanning}>
          <div className="bg-[#111b21] rounded-2xl shadow-2xl border border-[#313d45] p-6 w-full max-w-md" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-4"><h3 className="text-[#e9edef] font-bold text-lg">Scan PIN QR Code</h3><button onClick={stopScanning} className="text-[#8696a0] hover:text-[#e9edef] bg-transparent border-none cursor-pointer"><X size={20} /></button></div>
            <div className="rounded-xl overflow-hidden border border-[#313d45]"><div id="qr-scanner-view"></div></div>
            <p className="text-[#8696a0] text-[13px] text-center mt-4">Center your partner's QR code inside the scanner frame.</p>
          </div>
        </div>
      )}

      {/* Delete Account Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => !deleteLoading && setShowDeleteModal(false)}>
          <div className="bg-[#111b21] rounded-2xl shadow-2xl border border-[#313d45] p-6 w-full max-w-md" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-4">
              <div className="flex items-center gap-2 text-red-400"><AlertCircle size={20} /><h3 className="font-bold text-lg">Permanently Delete Account</h3></div>
              <button onClick={() => setShowDeleteModal(false)} disabled={deleteLoading} className="text-[#8696a0] hover:text-[#e9edef] bg-transparent border-none cursor-pointer"><X size={20} /></button>
            </div>
            <p className="text-[#8696a0] text-[13px] leading-relaxed mb-3">This will <strong className="text-[#e9edef]">permanently erase</strong> all your data. <strong className="text-red-400">This cannot be undone.</strong></p>
            <ul className="text-[#8696a0] text-[13px] space-y-1 mb-4 pl-4">
              <li>🔑 Your identity PIN and user account</li><li>💬 All messages you have ever sent</li>
              <li>📁 All your personal conversations</li><li>👥 You will be removed from all groups</li>
            </ul>
            <label className="block text-[#8696a0] text-[12px] font-semibold mb-2">Type <strong className="text-[#e9edef]">DELETE</strong> to confirm:</label>
            <input type="text" placeholder="Type DELETE here" value={deleteConfirmText} onChange={e => setDeleteConfirmText(e.target.value)} disabled={deleteLoading} autoFocus
              className="w-full bg-[#202c33] border border-[#313d45] rounded-lg px-3 py-2.5 text-sm text-[#e9edef] placeholder-[#8696a0] outline-none focus:border-red-500 transition-colors mb-4" />
            <div className="flex gap-2">
              <button onClick={() => setShowDeleteModal(false)} disabled={deleteLoading} className="flex-1 py-2.5 bg-[#202c33] hover:bg-[#2a3942] text-[#e9edef] rounded-lg font-semibold border-none cursor-pointer text-sm disabled:opacity-50">Cancel</button>
              <button onClick={handleConfirmDeleteAccount} disabled={deleteConfirmText !== 'DELETE' || deleteLoading}
                className="flex-1 py-2.5 bg-red-500/20 hover:bg-red-500/30 text-red-400 rounded-lg font-semibold border border-red-500/40 cursor-pointer text-sm disabled:opacity-40 disabled:cursor-not-allowed">
                {deleteLoading ? 'Deleting…' : '🗑️ Delete Everything'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Context Menu (long press / double click) */}
      {contextMenuChat && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setContextMenuChat(null)}>
          <div className="bg-[#111b21] rounded-2xl shadow-2xl border border-[#313d45] p-2 w-full max-w-[320px]" onClick={e => e.stopPropagation()}>
            <div className="px-4 py-3 border-b border-[#313d45]">
              <h3 className="text-[#e9edef] font-semibold text-[16px]">{contextMenuChat.type === 'group' ? contextMenuChat.recipient.displayName : (contextMenuChat.nickname || contextMenuChat.recipient.displayName)}</h3>
            </div>
            <div className="flex flex-col gap-1 p-2">
              {contextMenuChat.type !== 'group' && (
                <button onClick={() => { togglePauseConnectionFor(contextMenuChat.conversationId, contextMenuChat.pausedBy); setContextMenuChat(null); }}
                  className="w-full text-left px-4 py-3 rounded-xl bg-[#202c33] hover:bg-[#2a3942] text-[#e9edef] border-none cursor-pointer text-sm font-medium">
                  {contextMenuChat.pausedBy?.includes(user.pin) ? '▶️ Resume Connection' : '⏸️ Pause Connection'}
                </button>
              )}
              {contextMenuChat.type === 'group' && (
                <button onClick={() => { copyGroupPinToClipboard(contextMenuChat.recipient.pin); setContextMenuChat(null); }}
                  className="w-full text-left px-4 py-3 rounded-xl bg-[#202c33] hover:bg-[#2a3942] text-[#e9edef] border-none cursor-pointer text-sm font-medium">📋 Copy Group PIN</button>
              )}
              {contextMenuChat.type !== 'group' && (
                <button onClick={() => { setRenameInput(contextMenuChat.nickname || ''); setRelationshipInput(contextMenuChat.relationship || ''); setRelationshipNoteInput(contextMenuChat.relationshipNote || ''); openConversation(contextMenuChat); setShowContactPanel(true); setContextMenuChat(null); }}
                  className="w-full text-left px-4 py-3 rounded-xl bg-[#202c33] hover:bg-[#2a3942] text-[#e9edef] border-none cursor-pointer text-sm font-medium">⚙️ Chat Settings</button>
              )}
              <button onClick={() => {
                const targetChat = contextMenuChat;
                setContextMenuChat(null);
                showConfirmDialog({
                  title: targetChat.type === 'group' ? 'Leave Group?' : 'Delete Chat?',
                  message: targetChat.type === 'group'
                    ? 'Are you sure you want to leave this group? You will stop receiving messages.'
                    : 'This will permanently delete this conversation and all its messages for you.',
                  confirmText: targetChat.type === 'group' ? 'Leave Group' : 'Delete Chat',
                  cancelText: 'Cancel',
                  danger: true,
                  onConfirm: () => handleDisconnect(targetChat.conversationId, true)
                });
              }}
                className="w-full text-left px-4 py-3 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 border-none cursor-pointer text-sm font-medium">
                {contextMenuChat.type === 'group' ? '🚪 Leave Group' : '🗑️ Delete Chat'}
              </button>
              <button onClick={() => setContextMenuChat(null)} className="w-full text-left px-4 py-3 rounded-xl bg-[#202c33] hover:bg-[#2a3942] text-[#8696a0] border-none cursor-pointer text-sm">Cancel</button>
            </div>
          </div>
        </div>
      )}

      {/* Message Options Menu (anchored directly to the 3-dots button) */}
      <AnimatePresence>
        {activeMessageMenu && (
          <div className="fixed inset-0 z-[10000]" onClick={() => setActiveMessageMenu(null)} style={{ background: 'transparent' }}>
            <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }}
              transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }} onClick={e => e.stopPropagation()}
              className="absolute bg-[#202c33] border border-[#313d45] rounded-xl p-1.5 shadow-2xl w-[190px] z-[10001]"
              style={{
                transformOrigin: activeMessageMenu.message.senderPin === user.pin
                  ? (activeMessageMenu.y + 280 > window.innerHeight ? 'bottom right' : 'top right')
                  : (activeMessageMenu.y + 280 > window.innerHeight ? 'bottom left' : 'top left'),
                ...(activeMessageMenu.message.senderPin === user.pin
                  ? { right: `${Math.max(16, window.innerWidth - (activeMessageMenu.x + (activeMessageMenu.width || 0)))}px` }
                  : { left: `${Math.max(16, activeMessageMenu.x)}px` }),
                ...(activeMessageMenu.y + 280 > window.innerHeight
                  ? { bottom: `${window.innerHeight - (activeMessageMenu.topPos || activeMessageMenu.y) + 4}px` }
                  : { top: `${activeMessageMenu.y + 4}px` })
              }}>
              {[
                { label: '↩️ Reply', action: () => { setReplyingTo(activeMessageMenu.message); setActiveMessageMenu(null); } },
                { label: '😀 React', action: () => { setReactionsOpenMessageId(activeMessageMenu.message._id); setActiveMessageMenu(null); } },
                { label: '➡️ Forward', action: () => { setMessageToForward(activeMessageMenu.message); setShowForwardModal(true); setForwardSelectedConns([]); setForwardSearchQuery(''); setActiveMessageMenu(null); } },
                {
                  label: (activeMessageMenu.message.starredBy || []).includes(user.pin) ? '⭐ Unstar' : '⭐ Star',
                  action: () => {
                    handleToggleStar(activeMessageMenu.message);
                    setActiveMessageMenu(null);
                  }
                },
                { label: '✏️ Edit', action: () => { setMessageText(activeMessageMenu.message.text); messageInputRef.current?.focus(); setActiveMessageMenu(null); } },
              ].map(item => (
                <button key={item.label} onClick={item.action} className="w-full text-left px-3 py-2 rounded-lg hover:bg-[#313d45] text-[#e9edef] text-[13px] bg-transparent border-none cursor-pointer">{item.label}</button>
              ))}
              {activeMessageMenu.message.senderPin === user.pin ? (
                <>
                  <button onClick={() => {
                    const msgId = activeMessageMenu.message._id;
                    setActiveMessageMenu(null);
                    showConfirmDialog({
                      title: 'Delete for Me?',
                      message: 'This message will be deleted from your chat history.',
                      confirmText: 'Delete for Me',
                      cancelText: 'Cancel',
                      danger: true,
                      onConfirm: () => handleDeleteForMe(msgId)
                    });
                  }} className="w-full text-left px-3 py-2 rounded-lg hover:bg-[#313d45] text-red-400 text-[13px] bg-transparent border-none cursor-pointer">🗑️ Delete for Me</button>
                  <button onClick={() => {
                    const msgToDelete = activeMessageMenu.message;
                    setActiveMessageMenu(null);
                    showConfirmDialog({
                      title: 'Delete for Everyone?',
                      message: 'This message will be permanently deleted for all participants in this chat.',
                      confirmText: 'Delete for Everyone',
                      cancelText: 'Cancel',
                      danger: true,
                      onConfirm: () => {
                        socketRef.current.emit('delete_message_everyone', { messageId: msgToDelete._id, conversationId: activeChat.conversationId, pin: user.pin });
                      }
                    });
                  }} className="w-full text-left px-3 py-2 rounded-lg hover:bg-[#313d45] text-red-400 text-[13px] bg-transparent border-none cursor-pointer">💥 Delete for Everyone</button>
                </>
              ) : (
                <button onClick={() => {
                  const msgId = activeMessageMenu.message._id;
                  setActiveMessageMenu(null);
                  showConfirmDialog({
                    title: 'Delete for Me?',
                    message: 'This message will be deleted from your chat history.',
                    confirmText: 'Delete for Me',
                    cancelText: 'Cancel',
                    danger: true,
                    onConfirm: () => handleDeleteForMe(msgId)
                  });
                }} className="w-full text-left px-3 py-2 rounded-lg hover:bg-[#313d45] text-red-400 text-[13px] bg-transparent border-none cursor-pointer">🗑️ Delete for Me</button>
              )}
              <div className="border-t border-[#313d45] my-1" />
              <button onClick={() => { setIsBulkSelectMode(true); setSelectedMessages([activeMessageMenu.message._id]); setActiveMessageMenu(null); }} className="w-full text-left px-3 py-2 rounded-lg hover:bg-[#313d45] text-[#e9edef] text-[13px] bg-transparent border-none cursor-pointer">☑️ Select multiple</button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Forward Modal */}
      {showForwardModal && (
        <div className="fixed inset-0 z-[10001] flex items-center justify-center p-4 backdrop-blur-sm bg-black/60" onClick={() => { setShowForwardModal(false); setMessageToForward(null); }}>
          <motion.div className="w-full max-w-md bg-[#111b21] rounded-2xl shadow-2xl border border-[#313d45] overflow-hidden" onClick={e => e.stopPropagation()}
            initial={{ opacity: 0, scale: 0.9, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.9, y: 20 }}>
            <div className="px-5 py-4 border-b border-[#313d45] flex justify-between items-center">
              <h3 className="text-[#e9edef] font-bold text-lg">Forward Message</h3>
              <button onClick={() => { setShowForwardModal(false); setMessageToForward(null); }} className="text-[#8696a0] hover:text-[#e9edef] bg-transparent border-none cursor-pointer"><X size={20} /></button>
            </div>
            <div className="p-4 border-b border-[#313d45]">
              <input type="text" placeholder="Search chats..." value={forwardSearchQuery} onChange={e => setForwardSearchQuery(e.target.value)}
                className="w-full bg-[#202c33] text-[#e9edef] placeholder-[#8696a0] px-4 py-2 rounded-xl border border-[#313d45] outline-none focus:border-[#00a884] transition-colors text-sm" />
            </div>
            <div className="max-h-[300px] overflow-y-auto p-2" style={{ scrollbarWidth: 'thin', scrollbarColor: '#313d45 transparent' }}>
              {(connections || []).filter(conn => {
                const name = conn.type === 'group' ? conn.recipient.displayName : (conn.nickname || conn.recipient.displayName);
                return name.toLowerCase().includes(forwardSearchQuery.toLowerCase()) || conn.recipient.pin.toLowerCase().includes(forwardSearchQuery.toLowerCase());
              }).map(conn => {
                const isSelected = forwardSelectedConns.includes(conn.conversationId);
                const name = conn.type === 'group' ? conn.recipient.displayName : (conn.nickname || conn.recipient.displayName);
                return (
                  <button key={conn.conversationId} type="button" onClick={() => setForwardSelectedConns(prev => prev.includes(conn.conversationId) ? prev.filter(id => id !== conn.conversationId) : [...prev, conn.conversationId])}
                    className={`w-full flex items-center justify-between p-3 rounded-xl bg-transparent hover:bg-[#202c33] border-none cursor-pointer text-left transition-colors ${isSelected ? 'bg-[#202c33]' : ''}`}>
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-[#313d45] flex items-center justify-center text-[#8696a0] font-semibold overflow-hidden">
                        {conn.type === 'group' ? '#' : (conn.recipient.profilePhoto ? <img src={conn.recipient.profilePhoto} alt="" className="w-full h-full object-cover" /> : name[0].toUpperCase())}
                      </div>
                      <div>
                        <span className="block text-[#e9edef] text-sm font-semibold">{name}</span>
                        <span className="block text-[#8696a0] text-xs">{conn.type === 'group' ? 'Group Chat' : `PIN: ${conn.recipient.pin}`}</span>
                      </div>
                    </div>
                    <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all ${isSelected ? 'bg-[#00a884] border-[#00a884]' : 'border-[#8696a0] bg-transparent'}`}>
                      {isSelected && <span className="text-[#111b21] text-[10px] font-bold">✓</span>}
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="p-4 border-t border-[#313d45] flex items-center justify-between bg-[#0b141a]">
              <span className="text-[#8696a0] text-xs">{forwardSelectedConns.length} chat(s) selected</span>
              <div className="flex gap-2">
                <button onClick={() => { setShowForwardModal(false); setMessageToForward(null); }} className="px-4 py-2 text-sm text-[#8696a0] hover:text-[#e9edef] bg-transparent border-none cursor-pointer">Cancel</button>
                <button disabled={forwardSelectedConns.length === 0} onClick={handleForwardToMultiple}
                  className="px-5 py-2 rounded-xl text-sm font-semibold border-none cursor-pointer transition-colors bg-[#00a884] hover:bg-[#00bfa5] text-[#111b21] disabled:bg-[#313d45] disabled:text-[#8696a0] disabled:cursor-not-allowed">Send</button>
              </div>
            </div>
          </motion.div>
        </div>
      )}

      {/* ── CALL OVERLAY ── */}
      {callState !== 'idle' && (
        <div className={`fixed inset-0 z-[20000] flex items-center justify-center bg-[#0b141a]/95 backdrop-blur-sm`}>
          <div className="flex flex-col items-center text-center w-full max-w-md p-8">

            {/* Calling */}
            {callState === 'calling' && (
              <div className="flex flex-col items-center">
                <div className="w-28 h-28 rounded-full bg-[#00a884] flex items-center justify-center text-4xl font-bold text-[#111b21] mb-6 shadow-[0_0_40px_rgba(0,168,132,0.4)] animate-pulse">{callPartner?.displayName[0].toUpperCase()}</div>
                <h3 className="text-[#e9edef] text-2xl font-semibold mb-2">Calling {callPartner?.displayName}…</h3>
                <p className="text-[#8696a0] mb-8">Outgoing secure {callType} call</p>
                <button onClick={handleHangup} className="w-16 h-16 rounded-full bg-red-500 hover:bg-red-600 flex items-center justify-center border-none cursor-pointer transition-colors"><Phone size={24} className="text-white rotate-[135deg]" /></button>
              </div>
            )}

            {/* Ringing */}
            {callState === 'ringing' && (
              <div className="flex flex-col items-center">
                <div className="w-28 h-28 rounded-full bg-[#00a884] flex items-center justify-center text-4xl font-bold text-[#111b21] mb-6 shadow-[0_0_40px_rgba(0,168,132,0.4)] animate-pulse">{callPartner?.displayName[0].toUpperCase()}</div>
                <p className="text-[#8696a0] mb-1">Incoming {callType} call</p>
                <h3 className="text-[#e9edef] text-2xl font-semibold mb-1">from {callPartner?.displayName}</h3>
                <p className="text-[#8696a0] text-sm mb-8">PIN: {callPartner?.pin}</p>
                <div className="flex gap-8">
                  <button onClick={handleDeclineCall} className="w-16 h-16 rounded-full bg-red-500 hover:bg-red-600 flex items-center justify-center border-none cursor-pointer transition-colors"><Phone size={24} className="text-white rotate-[135deg]" /></button>
                  <button onClick={handleAcceptCall} className="w-16 h-16 rounded-full bg-[#00a884] hover:bg-[#00bfa5] flex items-center justify-center border-none cursor-pointer transition-colors"><Phone size={24} className="text-[#111b21]" /></button>
                </div>
              </div>
            )}

            {/* Active */}
            {callState === 'active' && (
              <div className="w-full">
                {callType === 'video' ? (
                  <div className="relative w-full h-[400px] bg-[#111b21] rounded-2xl overflow-hidden mb-4">
                    {remoteStream ? <video ref={remoteVideoRef} autoPlay playsInline className="w-full h-full object-cover" /> : (
                      <div className="w-full h-full flex flex-col items-center justify-center"><div className="w-12 h-12 border-4 border-[#00a884] border-t-transparent rounded-full animate-spin mb-4" /><p className="text-[#8696a0]">Establishing peer link…</p></div>
                    )}
                    <div className="absolute top-4 right-4 w-28 h-20 bg-[#202c33] rounded-xl overflow-hidden border-2 border-[#313d45]">
                      {!isCamOff ? <video ref={localVideoRef} autoPlay playsInline muted className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center text-[#8696a0] text-xs">Camera Off</div>}
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col items-center mb-8">
                    <div className="w-28 h-28 rounded-full bg-[#00a884] flex items-center justify-center text-4xl font-bold text-[#111b21] mb-4 shadow-[0_0_40px_rgba(0,168,132,0.3)]">{callPartner?.displayName[0].toUpperCase()}</div>
                    <video ref={remoteVideoRef} autoPlay playsInline style={{ display: 'none' }} />
                    <h3 className="text-[#e9edef] text-xl font-semibold">Connected to {callPartner?.displayName}</h3>
                    <p className="text-[#8696a0] text-[13px] mt-1">Secure Voice Connection</p>
                    <div className="flex items-end gap-1 mt-4 h-8">
                      {[1, 2, 3, 4, 5].map(i => <div key={i} className="w-1.5 bg-[#00a884] rounded-full animate-pulse" style={{ height: `${8 + i * 6}px`, animationDelay: `${i * 0.1}s` }} />)}
                    </div>
                  </div>
                )}
                <div className="flex items-center justify-center gap-2 mt-2 text-[#8696a0]">
                  <span className="text-[#e9edef] font-semibold">{callPartner?.displayName}</span>
                  <span>·</span>
                  <CallDurationTimer />
                </div>
                <div className="flex items-center justify-center gap-4 mt-6">
                  <button onClick={handleToggleMic} className={`w-14 h-14 rounded-full flex items-center justify-center border-none cursor-pointer transition-colors ${isMicMuted ? 'bg-red-500/20 text-red-400' : 'bg-[#313d45] text-[#e9edef] hover:bg-[#2a3942]'}`}>{isMicMuted ? <MicOff size={22} /> : <Mic size={22} />}</button>
                  {callType === 'video' && <button onClick={handleToggleCam} className={`w-14 h-14 rounded-full flex items-center justify-center border-none cursor-pointer transition-colors ${isCamOff ? 'bg-red-500/20 text-red-400' : 'bg-[#313d45] text-[#e9edef] hover:bg-[#2a3942]'}`}>{isCamOff ? <VideoOff size={22} /> : <Video size={22} />}</button>}
                  <button onClick={handleHangup} className="w-16 h-16 rounded-full bg-red-500 hover:bg-red-600 flex items-center justify-center border-none cursor-pointer transition-colors"><Phone size={26} className="text-white rotate-[135deg]" /></button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Create Status Modal */}
      {showCreateStatusModal && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4" onClick={() => !statusPosting && setShowCreateStatusModal(false)}>
          <div className="bg-[#111b21] rounded-2xl shadow-2xl border border-[#313d45] p-6 w-full max-w-md" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-4">
              <div>
                <h3 className="text-[#e9edef] font-bold text-lg">Add Status Update</h3>
                <div className="flex items-center gap-1.5 text-[11px] text-[#00a884] font-medium mt-0.5">
                  <Lock size={11} />
                  <span>End-to-End Encrypted</span>
                </div>
              </div>
              <button onClick={() => setShowCreateStatusModal(false)} disabled={statusPosting} className="text-[#8696a0] hover:text-[#e9edef] bg-transparent border-none cursor-pointer">
                <X size={20} />
              </button>
            </div>

            {/* Type Selector Tabs */}
            <div className="flex bg-[#202c33] rounded-xl p-1 mb-4">
              <button type="button" onClick={() => setStatusType('text')} className={`flex-1 py-2 text-xs font-semibold rounded-lg border-none cursor-pointer transition-colors ${statusType === 'text' ? 'bg-[#00a884] text-[#111b21]' : 'text-[#8696a0] hover:text-[#e9edef]'}`}>
                💬 Text / Emoji
              </button>
              <button type="button" onClick={() => setStatusType('photo')} className={`flex-1 py-2 text-xs font-semibold rounded-lg border-none cursor-pointer transition-colors ${statusType === 'photo' ? 'bg-[#00a884] text-[#111b21]' : 'text-[#8696a0] hover:text-[#e9edef]'}`}>
                📷 Photo Image
              </button>
            </div>

            <form onSubmit={handlePostStatus}>
              {statusType === 'text' ? (
                <div>
                  <div className="rounded-xl p-6 mb-4 flex items-center justify-center min-h-[160px] text-center shadow-inner transition-colors" style={{ backgroundColor: statusBgColor }}>
                    <textarea
                      placeholder="Type a status update or emoji..."
                      value={statusText}
                      onChange={e => setStatusText(e.target.value)}
                      maxLength={140}
                      required
                      className="w-full bg-transparent border-none outline-none text-white text-xl font-medium text-center placeholder-white/60 resize-none font-sans"
                      rows={3}
                    />
                  </div>
                  <label className="block text-[#8696a0] text-xs font-semibold mb-2">Background Color</label>
                  <div className="flex items-center gap-2 mb-4">
                    {['#00a884', '#764ba2', '#4facfe', '#ff0844', '#f6d365', '#111b21', '#2a3942'].map(color => (
                      <button
                        type="button"
                        key={color}
                        onClick={() => setStatusBgColor(color)}
                        className={`w-7 h-7 rounded-full border-none cursor-pointer transition-transform ${statusBgColor === color ? 'scale-125 ring-2 ring-white' : 'hover:scale-110'}`}
                        style={{ backgroundColor: color }}
                      />
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-3 mb-4">
                  {statusPhoto ? (
                    <div className="relative rounded-xl overflow-hidden max-h-[220px] bg-black flex items-center justify-center">
                      <img src={statusPhoto} alt="" className="max-h-[220px] object-contain" />
                      <button type="button" onClick={() => setStatusPhoto(null)} className="absolute top-2 right-2 bg-black/60 text-white rounded-full p-1 border-none cursor-pointer hover:bg-black">
                        <X size={16} />
                      </button>
                    </div>
                  ) : (
                    <label className="flex flex-col items-center justify-center w-full h-36 border-2 border-dashed border-[#313d45] rounded-xl cursor-pointer hover:border-[#00a884] bg-[#202c33]/50 transition-colors">
                      <Camera size={32} className="text-[#8696a0] mb-2" />
                      <span className="text-xs text-[#8696a0]">Click to choose a photo</span>
                      <input type="file" accept="image/*" onChange={handleStatusPhotoSelect} className="hidden" />
                    </label>
                  )}
                  <input
                    type="text"
                    placeholder="Add a caption..."
                    value={statusText}
                    onChange={e => setStatusText(e.target.value)}
                    maxLength={100}
                    className="w-full bg-[#202c33] border border-[#313d45] rounded-lg px-3 py-2 text-sm text-[#e9edef] placeholder-[#8696a0] outline-none focus:border-[#00a884]"
                  />
                </div>
              )}

              <div className="flex gap-2">
                <button type="button" onClick={() => setShowCreateStatusModal(false)} disabled={statusPosting} className="flex-1 py-2.5 bg-[#202c33] hover:bg-[#2a3942] text-[#e9edef] rounded-lg font-semibold border-none cursor-pointer text-sm">
                  Cancel
                </button>
                <button type="submit" disabled={statusPosting || (statusType === 'text' ? !statusText.trim() : !statusPhoto)} className="flex-1 py-2.5 bg-[#00a884] hover:bg-[#00bfa5] text-[#111b21] rounded-lg font-semibold border-none cursor-pointer text-sm disabled:opacity-50">
                  {statusPosting ? 'Posting...' : 'Share Status'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Interactive Story Viewer Overlay */}
      {activeStory && activeStory.statuses && activeStory.statuses.length > 0 && (
        <div className="fixed inset-0 bg-black/95 z-[99999] flex flex-col items-center justify-center p-4">
          <div className="w-full max-w-md h-[90vh] bg-[#111b21] rounded-2xl overflow-hidden relative flex flex-col shadow-2xl border border-[#313d45]" onClick={e => e.stopPropagation()}>
            {/* Top Progress Segment Bar */}
            <div className="absolute top-0 left-0 right-0 p-3 z-30 bg-gradient-to-b from-black/80 to-transparent">
              <div className="flex gap-1 mb-3">
                {activeStory.statuses.map((_, idx) => (
                  <div key={idx} className="flex-1 h-1 bg-white/30 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#00a884] transition-all duration-100 ease-linear"
                      style={{
                        width: idx < activeStory.currentIndex ? '100%' : idx === activeStory.currentIndex ? `${storyProgress}%` : '0%'
                      }}
                    />
                  </div>
                ))}
              </div>

              {/* Author Header */}
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <div className="w-10 h-10 rounded-full bg-[#313d45] overflow-hidden flex items-center justify-center font-bold text-lg text-[#00a884]">
                    {activeStory.profilePhoto ? <img src={activeStory.profilePhoto} alt="" className="w-full h-full object-cover" /> : activeStory.displayName[0].toUpperCase()}
                  </div>
                  <div>
                    <h4 className="text-white font-semibold text-sm leading-none">{activeStory.displayName}</h4>
                    <div className="flex items-center gap-1 mt-1 text-white/60 text-xs">
                      <span>{formatTime(activeStory.statuses[activeStory.currentIndex]?.createdAt)}</span>
                      {activeStory.statuses[activeStory.currentIndex]?.encrypted && (
                        <span className="text-[#00a884] flex items-center gap-0.5 ml-1 text-[11px] font-medium" title="End-to-End Encrypted">
                          <Lock size={10} />
                          <span>E2EE</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex items-center space-x-2">
                  {activeStory.userPin === user.pin && (
                    <button
                      onClick={() => handleDeleteStatus(activeStory.statuses[activeStory.currentIndex]?._id)}
                      className="p-2 text-red-400 hover:text-red-300 hover:bg-red-500/20 rounded-full border-none cursor-pointer bg-transparent"
                      title="Delete status"
                    >
                      <Trash2 size={18} />
                    </button>
                  )}
                  <button onClick={() => setActiveStory(null)} className="p-2 text-white/80 hover:text-white rounded-full border-none cursor-pointer bg-transparent">
                    <X size={22} />
                  </button>
                </div>
              </div>
            </div>

            {/* Click Navigation Controls */}
            <div className="absolute inset-0 z-10 flex">
              <div
                className="w-1/2 h-full cursor-pointer"
                onClick={() => {
                  if (activeStory.currentIndex > 0) {
                    setActiveStory(s => ({ ...s, currentIndex: s.currentIndex - 1 }));
                  }
                }}
              />
              <div
                className="w-1/2 h-full cursor-pointer"
                onClick={() => {
                  if (activeStory.currentIndex < activeStory.statuses.length - 1) {
                    setActiveStory(s => ({ ...s, currentIndex: s.currentIndex + 1 }));
                  } else {
                    setActiveStory(null);
                  }
                }}
              />
            </div>

            {/* Story Content Area */}
            <div className="flex-1 flex items-center justify-center relative overflow-hidden">
              {(() => {
                const currentStatus = activeStory.statuses[activeStory.currentIndex];
                if (!currentStatus) return null;
                if (currentStatus.type === 'photo') {
                  const isImage = typeof currentStatus.content === 'string' && (currentStatus.content.startsWith('data:image') || currentStatus.content.startsWith('http'));
                  if (!isImage) {
                    return (
                      <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-[#111b21]">
                        <Lock size={36} className="text-[#8696a0] mb-3" />
                        <p className="text-[#e9edef] text-sm">{currentStatus.content}</p>
                      </div>
                    );
                  }
                  return (
                    <div className="relative w-full h-full flex items-center justify-center bg-black">
                      <img src={currentStatus.content} alt="" className="max-w-full max-h-full object-contain" />
                      {currentStatus.caption && (
                        <div className="absolute bottom-0 inset-x-0 p-4 bg-gradient-to-t from-black/90 to-transparent text-center text-white font-medium text-sm">
                          {currentStatus.caption}
                        </div>
                      )}
                    </div>
                  );
                } else {
                  return (
                    <div
                      className="w-full h-full flex items-center justify-center p-8 text-center"
                      style={{ backgroundColor: currentStatus.bgColor || '#00a884' }}
                    >
                      <p className="text-white text-2xl font-bold leading-relaxed break-words max-w-sm">
                        {currentStatus.content}
                      </p>
                    </div>
                  );
                }
              })()}
            </div>
          </div>
        </div>
      )}

      {/* ── Connection Request Sent Custom In-App Modal ── */}
      <AnimatePresence>
        {requestSentInfo && (
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-sm z-[999999] flex items-center justify-center p-4"
            onClick={() => setRequestSentInfo(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: 15 }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
              className={`${isDarkMode ? 'bg-[#111b21] border-[#313d45]' : 'bg-white border-[#e2e8f0] text-[#111b21] shadow-2xl'} rounded-2xl border p-6 max-w-sm w-full text-center relative overflow-hidden transition-colors`}
              onClick={e => e.stopPropagation()}
            >
              {/* Glowing Top Ambient Arc */}
              <div className="absolute -top-12 left-1/2 -translate-x-1/2 w-48 h-24 bg-[#00a884]/20 rounded-full blur-2xl pointer-events-none" />

              {/* Close Button */}
              <button
                onClick={() => setRequestSentInfo(null)}
                className={`absolute top-4 right-4 ${isDarkMode ? 'text-[#8696a0] hover:text-[#e9edef]' : 'text-[#64748b] hover:text-[#111b21]'} bg-transparent border-none cursor-pointer p-1`}
              >
                <X size={20} />
              </button>

              {/* Animated Icon */}
              <div className="w-16 h-16 rounded-full bg-[#00a884]/15 border border-[#00a884]/40 flex items-center justify-center mx-auto mb-4 text-[#00a884] shadow-[0_0_30px_rgba(0,168,132,0.25)]">
                <UserCheck size={32} />
              </div>

              <h3 className={`${isDarkMode ? 'text-[#e9edef]' : 'text-[#111b21]'} font-bold text-lg mb-2`}>Connection Request Sent</h3>
              <p className={`${isDarkMode ? 'text-[#8696a0]' : 'text-[#64748b]'} text-sm leading-relaxed mb-4`}>
                Invitation dispatched to{' '}
                <span className="font-mono font-bold text-[#00a884] px-2 py-0.5 rounded bg-[#00a884]/10 border border-[#00a884]/25">
                  {requestSentInfo.pin}
                </span>
                . Because their account is private, messaging will unlock as soon as they accept your request.
              </p>

              <div className={`flex items-center justify-center gap-1.5 text-[11px] text-[#00a884] font-medium mb-5 ${isDarkMode ? 'bg-[#202c33] border-[#313d45]' : 'bg-[#f1f5f9] border-[#cbd5e1]'} py-2 px-3 rounded-lg border`}>
                <Lock size={12} />
                <span>End-to-End Encrypted Invitation</span>
              </div>

              <button
                onClick={() => setRequestSentInfo(null)}
                className="w-full py-2.5 bg-[#00a884] hover:bg-[#00bfa5] text-[#111b21] font-bold rounded-xl transition-all cursor-pointer shadow-lg hover:shadow-[0_0_20px_rgba(0,168,132,0.3)] border-none"
              >
                Understood
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── Custom In-App Confirmation Modal ── */}
      <AnimatePresence>
        {confirmDialog && (
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-sm z-[999999] flex items-center justify-center p-4"
            onClick={() => setConfirmDialog(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: 15 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className={`${isDarkMode ? 'bg-[#111b21] border-[#313d45]' : 'bg-white border-[#e2e8f0] shadow-2xl'} rounded-2xl border p-6 max-w-sm w-full relative overflow-hidden text-left transition-colors`}
              onClick={e => e.stopPropagation()}
            >
              {/* Top ambient glow arc */}
              <div className={`absolute -top-12 left-1/2 -translate-x-1/2 w-48 h-24 rounded-full blur-2xl pointer-events-none ${confirmDialog.danger ? 'bg-red-500/20' : 'bg-[#00a884]/20'}`} />

              <div className="flex items-center gap-3 mb-3">
                <div className={`w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0 ${confirmDialog.danger ? 'bg-red-500/15 text-red-400 border border-red-500/30' : 'bg-[#00a884]/15 text-[#00a884] border border-[#00a884]/30'}`}>
                  {confirmDialog.danger ? <AlertCircle size={24} /> : <Info size={24} />}
                </div>
                <div>
                  <h3 className={`${isDarkMode ? 'text-[#e9edef]' : 'text-[#111b21]'} font-bold text-lg leading-snug`}>{confirmDialog.title}</h3>
                </div>
              </div>

              <p className={`${isDarkMode ? 'text-[#8696a0]' : 'text-[#64748b]'} text-sm leading-relaxed mb-6`}>
                {confirmDialog.message}
              </p>

              <div className="flex gap-3 justify-end">
                <button
                  type="button"
                  onClick={() => setConfirmDialog(null)}
                  className={`flex-1 py-2.5 ${isDarkMode ? 'bg-[#202c33] hover:bg-[#2a3942] text-[#e9edef] border-[#313d45]' : 'bg-[#f1f5f9] hover:bg-[#e2e8f0] text-[#334155] border-[#cbd5e1]'} rounded-xl font-semibold border cursor-pointer text-sm transition-colors`}
                >
                  {confirmDialog.cancelText || 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const cb = confirmDialog.onConfirm;
                    setConfirmDialog(null);
                    if (cb) cb();
                  }}
                  className={`flex-1 py-2.5 rounded-xl font-semibold border-none cursor-pointer text-sm transition-colors ${confirmDialog.danger
                    ? 'bg-red-500 hover:bg-red-600 text-white shadow-lg shadow-red-500/25'
                    : 'bg-[#00a884] hover:bg-[#00bfa5] text-[#111b21] shadow-lg shadow-[#00a884]/20'
                    }`}
                >
                  {confirmDialog.confirmText || 'Confirm'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── Global In-App Toast Notification ── */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -25, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -25, scale: 0.95 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            className={`fixed top-5 left-1/2 -translate-x-1/2 z-[999999] flex items-center gap-3 px-4 py-3 rounded-2xl max-w-md w-[90%] text-sm transition-colors ${isDarkMode
                ? 'bg-[#111b21]/95 border border-[#313d45] text-[#e9edef]'
                : 'bg-white/95 border border-[#e2e8f0] text-[#111b21] shadow-xl'
              } backdrop-blur-md`}
            style={{
              boxShadow: isDarkMode
                ? '0 10px 35px -5px rgba(0,0,0,0.7), 0 0 20px rgba(0,168,132,0.12)'
                : '0 10px 35px -5px rgba(0,0,0,0.15), 0 4px 12px rgba(0,0,0,0.08)'
            }}
          >
            {toast.type === 'success' && <CheckCircle2 size={20} className="text-[#00a884] flex-shrink-0" />}
            {toast.type === 'error' && <AlertTriangle size={20} className="text-red-500 flex-shrink-0" />}
            {toast.type === 'warning' && <AlertCircle size={20} className="text-amber-500 flex-shrink-0" />}
            {toast.type === 'info' && <Info size={20} className="text-sky-500 flex-shrink-0" />}

            <div className="flex-1 min-w-0">
              {toast.title && <div className={`font-bold text-[11px] uppercase tracking-wider mb-0.5 ${isDarkMode ? 'text-[#8696a0]' : 'text-[#64748b]'}`}>{toast.title}</div>}
              <div className="text-[13px] leading-snug font-medium">{toast.message}</div>
            </div>

            <button onClick={() => setToast(null)} className={`${isDarkMode ? 'text-[#8696a0] hover:text-[#e9edef]' : 'text-[#64748b] hover:text-[#111b21]'} bg-transparent border-none cursor-pointer p-1`}>
              <X size={16} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default GhostPingLayout;

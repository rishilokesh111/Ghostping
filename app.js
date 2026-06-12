/* --- OmniChat Core Application Engine --- */

// --- Default Mock Data ---
const DEFAULT_PROFILES = {
    rishi: { id: 'rishi', name: 'Rishi (You)', avatar: 'R', color: '#2481cc', role: 'Developer' },
    aria: { id: 'aria', name: 'Aria', avatar: 'A', color: '#8a2be2', role: 'UI/UX Designer' },
    leo: { id: 'leo', name: 'Leo', avatar: 'L', color: '#ff7f50', role: 'QA Engineer' }
};

const DEFAULT_CHATS = [
    {
        id: 'aria',
        name: 'Aria',
        avatar: '',
        avatarPlaceholder: 'A',
        color: '#8a2be2',
        type: 'personal',
        online: true,
        lastSeen: 'online',
        unreadCount: 2,
        messages: [
            { id: 'm1', sender: 'aria', senderName: 'Aria', text: 'Hey Rishi! Did you check out the new design prototype for OmniChat?', time: '10:04 AM', read: true },
            { id: 'm2', sender: 'aria', senderName: 'Aria', text: 'I added the folders and stories features in the mock layout. Let me know what you think!', time: '10:05 AM', read: true }
        ]
    },
    {
        id: 'leo',
        name: 'Leo',
        avatar: '',
        avatarPlaceholder: 'L',
        color: '#ff7f50',
        type: 'personal',
        online: false,
        lastSeen: 'last seen 10m ago',
        unreadCount: 0,
        messages: [
            { id: 'l1', sender: 'rishi', senderName: 'Rishi', text: 'Hey Leo, did you run the latest tests?', time: 'Yesterday', read: true },
            { id: 'l2', sender: 'leo', senderName: 'Leo', text: 'Yes! Everything builds perfectly. The CSS transitions are extremely smooth.', time: 'Yesterday', read: true }
        ]
    },
    {
        id: 'general_group',
        name: 'OmniChat Devs Group',
        avatar: '',
        avatarPlaceholder: 'G',
        color: '#9c27b0',
        type: 'group',
        unreadCount: 0,
        messages: [
            { id: 'g1', sender: 'leo', senderName: 'Leo', text: 'Welcome everyone to the WhatsApp-Telegram fusion group chat!', time: '09:00 AM', read: true },
            { id: 'g2', sender: 'aria', senderName: 'Aria', text: 'Great, now we have a group to coordinate features. I love the Telegram-style folders combined with WhatsApp stories!', time: '09:15 AM', read: true }
        ]
    },
    {
        id: 'tech_channel',
        name: 'Tech Broadcast Channel',
        avatar: '',
        avatarPlaceholder: 'T',
        color: '#2196f3',
        type: 'channel',
        unreadCount: 0,
        subscribers: 1420,
        messages: [
            { id: 'c1', sender: 'channel_admin', senderName: 'Admin', text: '📢 Welcome to the Tech Broadcast Channel. Here we push developer updates on the OmniChat ecosystem. Stay tuned!', time: '08:00 AM', read: true, views: 245 }
        ]
    },
    {
        id: 'helper_bot',
        name: 'Helper Bot',
        avatar: '',
        avatarPlaceholder: '🤖',
        color: '#f44336',
        type: 'bot',
        online: true,
        lastSeen: 'bot active',
        unreadCount: 0,
        messages: [
            { id: 'b1', sender: 'bot', senderName: 'Helper Bot', text: 'Hello! I am your interactive bot helper. Type `/help` to see what I can do.', time: '09:30 AM', read: true }
        ]
    },
    {
        id: 'trivia_bot',
        name: 'Trivia Quiz Bot',
        avatar: '',
        avatarPlaceholder: '🧠',
        color: '#ff9800',
        type: 'bot',
        online: true,
        lastSeen: 'bot active',
        unreadCount: 0,
        messages: [
            { id: 'tr1', sender: 'bot', senderName: 'Trivia Bot', text: 'Ready to test your brain? Type `/trivia` to start a simple game!', time: '09:35 AM', read: true }
        ]
    },
    {
        id: 'echo_bot',
        name: 'Echo Bot',
        avatar: '',
        avatarPlaceholder: '🗣️',
        color: '#4caf50',
        type: 'bot',
        online: true,
        lastSeen: 'bot active',
        unreadCount: 0,
        messages: [
            { id: 'ec1', sender: 'bot', senderName: 'Echo Bot', text: 'Send me any message, and I will repeat it back to you with a delay!', time: '09:40 AM', read: true }
        ]
    }
];

const DEFAULT_STORIES = {
    my_story: {
        userId: 'rishi',
        userName: 'My Status',
        avatar: 'R',
        color: '#2481cc',
        viewed: false,
        slides: []
    },
    aria: {
        userId: 'aria',
        userName: 'Aria',
        avatar: 'A',
        color: '#8a2be2',
        viewed: false,
        slides: [
            { image: 'radial-gradient(circle, #8a2be2 0%, #4a0e4e 100%)', text: 'Designed the stories UI today! 📱✨', time: '2h ago' },
            { image: 'linear-gradient(to right, #ff007f, #00f0ff)', text: 'Cyberpunk theme is looking incredible! 🤖🔥', time: '1h ago' }
        ]
    },
    leo: {
        userId: 'leo',
        userName: 'Leo',
        avatar: 'L',
        color: '#ff7f50',
        viewed: false,
        slides: [
            { image: 'linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%)', text: 'QA test checklist completed. ✅ 100% pass rate!', time: '4h ago' }
        ]
    }
};

const WALLPAPERS = [
    { id: 'classic-wp', name: 'Classic Gradient', style: 'radial-gradient(circle at 10% 20%, rgba(216, 241, 230, 0.46) 0.1%, rgba(233, 226, 226, 0.28) 90.1%)' },
    { id: 'whatsapp-wp', name: 'Telegreen Doodle', style: 'var(--chat-wallpaper)' },
    { id: 'dark-cyber-wp', name: 'Cyber Deep Space', style: 'radial-gradient(circle at 50% 50%, #151525 0%, #06060c 100%)' },
    { id: 'candy-wp', name: 'Sweet Candy', style: 'linear-gradient(120deg, #a1c4fd 0%, #c2e9fb 100%)' },
    { id: 'lavender-wp', name: 'Warm Lavender', style: 'linear-gradient(to top, #d5d4d0 0%, #d5d4d0 1%, #eeeeec 31%, #efeeec 75%, #e9e9e7 100%)' },
    { id: 'charcoal-wp', name: 'Premium Slate', style: 'linear-gradient(135deg, #2c3e50 0%, #000000 100%)' }
];

// --- App State Namespace ---
let state = {
    profiles: {},
    activeProfileId: 'rishi', // Act as user
    chats: [],
    activeChatId: null,
    stories: {},
    activeFolder: 'all',
    searchQuery: '',
    selfDestructTime: 0, // 0 = Off
    currentTheme: 'theme-teleblue',
    currentWallpaper: 'classic-wp',
    activeStoryUser: null,
    activeStorySlideIndex: 0,
    storyTimer: null
};

// --- Web Audio Notification Sounds ---
let audioCtx = null;

function initAudio() {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
}

function playNotificationSound(type) {
    try {
        initAudio();
        if (audioCtx.state === 'suspended') {
            audioCtx.resume();
        }
        
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        
        if (type === 'sent') {
            // High short "pop"
            osc.frequency.setValueAtTime(700, audioCtx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(1100, audioCtx.currentTime + 0.08);
            gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.08);
            osc.start();
            osc.stop(audioCtx.currentTime + 0.08);
        } else if (type === 'received') {
            // Pleasant dual-tone "ding-dong"
            osc.frequency.setValueAtTime(550, audioCtx.currentTime);
            osc.frequency.setValueAtTime(850, audioCtx.currentTime + 0.07);
            gain.gain.setValueAtTime(0.18, audioCtx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.3);
            osc.start();
            osc.stop(audioCtx.currentTime + 0.35);
        } else if (type === 'destruct') {
            // Sound of burning / disappearing
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(400, audioCtx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(80, audioCtx.currentTime + 0.25);
            gain.gain.setValueAtTime(0.1, audioCtx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.25);
            osc.start();
            osc.stop(audioCtx.currentTime + 0.25);
}

// --- In-App Toast System ---
function showToast(message, type = 'info') {
    const container = document.getElementById('toastContainer');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    
    // Icon based on type
    let icon = '';
    if (type === 'success') {
        icon = `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>`;
    } else if (type === 'error') {
        icon = `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v7z"/></svg>`;
    } else if (type === 'warning') {
        icon = `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z"/></svg>`;
    } else {
        icon = `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z"/></svg>`;
    }

    toast.innerHTML = `${icon}<span>${message}</span>`;
    container.appendChild(toast);

    // Animate in
    setTimeout(() => toast.classList.add('show'), 50);

    // Fade out and remove after 4.5s
    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 300);
    }, 4500);
}


// --- App Initializer ---
window.onload = function() {
    loadStateFromStorage();
    setupEventListeners();
    renderAll();
    
    // Auto-update message ticks read status after 1 second of loading
    setTimeout(simulateReadStatus, 1500);
};

// --- Storage Sync ---
function saveStateToStorage() {
    localStorage.setItem('omnichat_state', JSON.stringify({
        profiles: state.profiles,
        activeProfileId: state.activeProfileId,
        chats: state.chats,
        stories: state.stories,
        currentTheme: state.currentTheme,
        currentWallpaper: state.currentWallpaper
    }));
}

function loadStateFromStorage() {
    const saved = localStorage.getItem('omnichat_state');
    if (saved) {
        try {
            const parsed = JSON.parse(saved);
            state.profiles = parsed.profiles || DEFAULT_PROFILES;
            state.activeProfileId = parsed.activeProfileId || 'rishi';
            state.chats = parsed.chats || DEFAULT_CHATS;
            state.stories = parsed.stories || DEFAULT_STORIES;
            state.currentTheme = parsed.currentTheme || 'theme-teleblue';
            state.currentWallpaper = parsed.currentWallpaper || 'classic-wp';
        } catch(e) {
            loadDefaults();
        }
    } else {
        loadDefaults();
    }
    document.body.className = state.currentTheme;
}

function loadDefaults() {
    state.profiles = JSON.parse(JSON.stringify(DEFAULT_PROFILES));
    state.activeProfileId = 'rishi';
    state.chats = JSON.parse(JSON.stringify(DEFAULT_CHATS));
    state.stories = JSON.parse(JSON.stringify(DEFAULT_STORIES));
    state.currentTheme = 'theme-teleblue';
    state.currentWallpaper = 'classic-wp';
}

function resetAllData() {
    localStorage.removeItem('omnichat_state');
    loadDefaults();
    state.activeChatId = null;
    document.body.className = state.currentTheme;
    renderAll();
}

// --- Event Listeners Setup ---
function setupEventListeners() {
    // Escape key closes modals/settings
    document.addEventListener('keydown', function(e) {
        if (e.key === 'Escape') {
            closeStory();
            const drawer = document.getElementById('settingsDrawer');
            if (drawer.classList.contains('active')) {
                drawer.classList.remove('active');
            }
        }
    });

    // Close attachment menu if clicked outside
    document.addEventListener('click', function(e) {
        const menu = document.getElementById('attachmentMenu');
        const trigger = document.querySelector('.chat-input-tray button');
        if (menu && menu.style.display === 'flex' && !menu.contains(e.target) && e.target !== trigger && !trigger.contains(e.target)) {
            menu.style.display = 'none';
        }
    });
}

// --- Core Rendering Controllers ---
function renderAll() {
    renderMyProfile();
    renderStoriesBar();
    renderChatList();
    renderActiveChat();
    renderDrawerSettings();
}

function renderMyProfile() {
    const prof = state.profiles[state.activeProfileId];
    if (!prof) return;
    
    document.getElementById('myProfileName').innerHTML = `${prof.name} <svg viewBox="0 0 24 24" width="12" height="12"><path fill="currentColor" d="M7 10l5 5 5-5z"/></svg>`;
    const avatar = document.getElementById('myProfileAvatar');
    avatar.innerText = prof.avatar;
    avatar.style.background = prof.color;
}

function renderStoriesBar() {
    const container = document.getElementById('storiesContainer');
    // Save "my story" which is static at the beginning
    const myStoryHTML = `
        <div class="story-item my-story" onclick="openStoryUploader()">
            <div class="story-avatar-wrapper">
                <div class="avatar-placeholder" style="background:${state.profiles[state.activeProfileId].color}; width:100%; height:100%;">${state.profiles[state.activeProfileId].avatar}</div>
            </div>
            <span class="story-name">My Status</span>
            <span class="add-story-badge">+</span>
        </div>
    `;
    
    let otherStoriesHTML = '';
    for (const key in state.stories) {
        if (key === 'my_story') continue;
        const storyGroup = state.stories[key];
        if (storyGroup.slides.length === 0) continue;
        
        const isViewed = storyGroup.viewed ? 'viewed' : '';
        otherStoriesHTML += `
            <div class="story-item ${isViewed}" onclick="openStory('${key}')">
                <div class="story-avatar-wrapper">
                    <div class="avatar-placeholder" style="background:${storyGroup.color}; width:100%; height:100%;">${storyGroup.avatar}</div>
                </div>
                <span class="story-name">${storyGroup.userName}</span>
            </div>
        `;
    }
    
    container.innerHTML = myStoryHTML + otherStoriesHTML;
}

function renderChatList() {
    const list = document.getElementById('chatList');
    list.innerHTML = '';
    
    const query = state.searchQuery.toLowerCase();
    
    const filteredChats = state.chats.filter(chat => {
        // Folder Filter
        if (state.activeFolder !== 'all') {
            if (chat.type !== state.activeFolder) return false;
        }
        
        // Search Filter
        if (query) {
            const nameMatch = chat.name.toLowerCase().includes(query);
            const msgMatch = chat.messages.some(m => m.text.toLowerCase().includes(query));
            return nameMatch || msgMatch;
        }
        
        return true;
    });

    if (filteredChats.length === 0) {
        list.innerHTML = `<div style="text-align:center; padding:32px; color:var(--text-muted); font-size:14px;">No chats found</div>`;
        return;
    }

    filteredChats.forEach(chat => {
        const isActive = state.activeChatId === chat.id ? 'active' : '';
        const isOnline = chat.online ? '<div class="badge-online"></div>' : '';
        
        // Get last message info
        let lastMsgText = 'No messages';
        let lastMsgTime = '';
        if (chat.messages.length > 0) {
            const lastMsg = chat.messages[chat.messages.length - 1];
            if (lastMsg.attachment) {
                lastMsgText = lastMsg.attachment.type === 'location' ? '📍 Shared Location' : '📷 Sent a photo';
            } else {
                lastMsgText = lastMsg.text;
            }
            lastMsgTime = lastMsg.time;
        }
        
        // Folder badge tag styling
        let typeBadge = '';
        if (chat.type === 'group') typeBadge = `<span class="tag-badge tag-group">group</span>`;
        if (chat.type === 'channel') typeBadge = `<span class="tag-badge tag-channel">channel</span>`;
        if (chat.type === 'bot') typeBadge = `<span class="tag-badge tag-bot">bot</span>`;

        const unreadHTML = chat.unreadCount > 0 
            ? `<div class="unread-count">${chat.unreadCount}</div>` 
            : '';

        list.innerHTML += `
            <div class="chat-item ${isActive}" onclick="openChat('${chat.id}')">
                <div class="chat-avatar-wrapper">
                    <div class="avatar-placeholder" style="background:${chat.color}; width:100%; height:100%;">${chat.avatarPlaceholder}</div>
                    ${isOnline}
                </div>
                <div class="chat-info">
                    <div class="chat-name-row">
                        <span class="chat-name">${chat.name}</span>
                        <span class="chat-time">${lastMsgTime}</span>
                    </div>
                    <div class="chat-msg-row">
                        <span class="chat-last-msg">${lastMsgText}</span>
                        <div class="chat-badges">
                            ${typeBadge}
                            ${unreadHTML}
                        </div>
                    </div>
                </div>
            </div>
        `;
    });
}

function renderActiveChat() {
    const workspace = document.querySelector('.chat-workspace');
    const emptyState = document.getElementById('chatEmptyState');
    
    if (!state.activeChatId) {
        emptyState.style.display = 'flex';
        return;
    }
    
    emptyState.style.display = 'none';
    const chat = state.chats.find(c => c.id === state.activeChatId);
    if (!chat) return;

    // Header Details
    document.getElementById('activeChatName').innerText = chat.name;
    const headerStatus = document.getElementById('activeChatStatus');
    headerStatus.innerText = chat.online ? 'online' : (chat.lastSeen || '');
    if (chat.online) {
        headerStatus.classList.add('status-online');
    } else {
        headerStatus.classList.remove('status-online');
    }
    
    const placeholder = document.getElementById('activeChatAvatarPlaceholder');
    placeholder.innerText = chat.avatarPlaceholder;
    placeholder.style.background = chat.color;

    // Channels UX (Admin only broadcast)
    const inputTray = document.getElementById('chatInputTray');
    const inputWrapper = document.querySelector('.chat-input-wrapper');
    const sendButton = document.getElementById('sendBtn');
    const isChannel = chat.type === 'channel';
    const isMyChannel = isChannel && state.activeProfileId === 'rishi'; // Assume rishi owns the channel

    if (isChannel && !isMyChannel) {
        // Redraw input bar for channel subscribers (Muted)
        inputTray.style.pointerEvents = 'none';
        inputTray.style.opacity = '0.7';
        inputWrapper.innerHTML = `<div style="flex:1; text-align:center; color:var(--text-muted); font-size:13px; padding:4px 0;">📣 Only Channel Administrators can broadcast messages here</div>`;
        sendButton.style.display = 'none';
    } else {
        inputTray.style.pointerEvents = 'auto';
        inputTray.style.opacity = '1';
        sendButton.style.display = 'flex';
        // Re-construct active input bar if it was overridden
        if (!document.getElementById('messageInput')) {
            rebuildInputArea();
        }
    }

    // Render Messages
    const container = document.getElementById('chatMessages');
    container.innerHTML = '';

    // Encryption notification
    const secureMsg = isChannel 
        ? `<div class="enc-disclaimer"><svg viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z"/></svg> This is a public channel broadcasting updates. Subscribers will receive posts directly.</div>`
        : `<div class="enc-disclaimer"><svg viewBox="0 0 24 24"><path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z"/></svg> Messages are simulated locally and encrypted end-to-end. No one outside of this chat can read them.</div>`;
    container.innerHTML += secureMsg;

    let currentDateDivider = '';
    chat.messages.forEach(msg => {
        const isOutgoing = msg.sender === state.activeProfileId;
        const bubbleType = isOutgoing ? 'outgoing' : 'incoming';
        const isRead = msg.read ? 'read' : '';
        
        let senderHTML = '';
        // In group chats, display names of other senders
        if (chat.type === 'group' && !isOutgoing) {
            senderHTML = `<span class="message-sender">${msg.senderName}</span>`;
        }

        // Ticks for WhatsApp read receipts
        let ticksHTML = '';
        if (isOutgoing) {
            // Channel doesn't show standard read ticks but views
            if (isChannel) {
                ticksHTML = `<span>👁️ ${msg.views || 0}</span>`;
            } else {
                ticksHTML = `
                    <svg class="ticks-svg" viewBox="0 0 24 24">
                        <path d="M0.5 12l5 5L17.5 5.5l-1.5-1.5-10.5 10.5-3.5-3.5L0.5 12z M12 5.5l-1.5 1.5 5.5 5.5 1.5-1.5-5.5-5.5z"/>
                    </svg>
                `;
            }
        }

        // Render Self Destruct countdown overlays if running
        let sdOverlayHTML = '';
        if (msg.selfDestruct && msg.selfDestruct > 0) {
            const circumference = 2 * Math.PI * 7; // Radius is 7, circumf is ~44
            const offset = (1 - (msg.selfDestructLeft / msg.selfDestruct)) * circumference;
            sdOverlayHTML = `
                <div class="self-destruct-indicator" title="Disappearing in ${msg.selfDestructLeft}s">
                    <svg class="sd-timer-circle" viewBox="0 0 18 18">
                        <circle class="bg-ring" cx="9" cy="9" r="7"></circle>
                        <circle class="countdown-ring" cx="9" cy="9" r="7" style="stroke-dashoffset:${offset}"></circle>
                    </svg>
                    <span class="sd-timer-num">${msg.selfDestructLeft}</span>
                </div>
            `;
        }

        // Handle attachment content
        let attachmentHTML = '';
        if (msg.attachment) {
            if (msg.attachment.type === 'image') {
                attachmentHTML = `
                    <div class="attachment-preview">
                        <img src="${msg.attachment.data}" alt="Attachment">
                    </div>
                `;
            } else if (msg.attachment.type === 'location') {
                attachmentHTML = `
                    <div class="location-box" onclick="window.open('${msg.attachment.mapUrl}', '_blank')">
                        <svg viewBox="0 0 24 24"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>
                        <div class="location-details">
                            <div class="location-title">Shared GPS Location</div>
                            <div style="font-size:10px; color:var(--text-muted);">${msg.attachment.lat.toFixed(6)}, ${msg.attachment.lng.toFixed(6)}</div>
                            <div style="font-size:10px; color:var(--accent-color); text-decoration:underline;">Click to open on Google Maps</div>
                        </div>
                    </div>
                `;
            }
        }

        const msgTextHTML = msg.text ? `<div class="message-text">${msg.text}</div>` : '';

        container.innerHTML += `
            <div class="message-bubble ${bubbleType} ${isRead}" id="msg-${msg.id}">
                ${sdOverlayHTML}
                ${senderHTML}
                ${attachmentHTML}
                ${msgTextHTML}
                <div class="message-meta">
                    <span>${msg.time}</span>
                    ${ticksHTML}
                </div>
            </div>
        `;
    });

    container.scrollTop = container.scrollHeight;
}

function rebuildInputArea() {
    const tray = document.getElementById('chatInputTray');
    tray.innerHTML = `
        <div class="self-destruct-selector" id="sdSelectorPanel" style="display:${state.selfDestructTime > 0 ? 'flex' : 'none'};">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="#ff3b30"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 16h-2v-2h2v2zm0-4h-2V7h2v7z"/></svg>
            <span>Self-Destruct in: </span>
            <select id="sdTimerSelect" onchange="handleSdTimerChange()">
                <option value="0" ${state.selfDestructTime === 0 ? 'selected' : ''}>Off</option>
                <option value="5" ${state.selfDestructTime === 5 ? 'selected' : ''}>5 seconds</option>
                <option value="10" ${state.selfDestructTime === 10 ? 'selected' : ''}>10 seconds</option>
                <option value="30" ${state.selfDestructTime === 30 ? 'selected' : ''}>30 seconds</option>
            </select>
        </div>

        <div class="input-container">
            <button class="btn-icon" onclick="toggleAttachmentMenu()" title="Attach File/Location">
                <svg viewBox="0 0 24 24"><path d="M16.5 6v11.5c0 2.21-1.79 4-4 4s-4-1.79-4-4V5c0-3.31 2.69-6 6-6s6 2.69 6 6v11c0 4.42-3.58 8-8 8s-8-3.58-8-8V6h2v10c0 3.31 2.69 6 6 6s6-2.69 6-6V5c0-2.21-1.79-4-4-4s-4 1.79-4 4v12.5c0 1.1.9 2 2 2s2-.9 2-2V6h2z"/></svg>
            </button>
            <div id="attachmentMenu" style="display:none; position:absolute; bottom:64px; left:16px; background:var(--bg-sidebar); border:1px solid var(--border-color); border-radius:var(--radius-md); box-shadow:var(--shadow-lg); padding:8px; z-index:10; display:flex; flex-direction:column; gap:6px;">
                <button onclick="shareFakeLocation()" style="border:none; background:transparent; display:flex; align-items:center; gap:8px; padding:6px 12px; font-size:13px; color:var(--text-main); cursor:pointer; width:100%; text-align:left;">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="var(--accent-color)"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>
                    Share GPS Location
                </button>
                <button onclick="shareFakeImage()" style="border:none; background:transparent; display:flex; align-items:center; gap:8px; padding:6px 12px; font-size:13px; color:var(--text-main); cursor:pointer; width:100%; text-align:left;">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="#4caf50"><path d="M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z"/></svg>
                    Share Photo
                </button>
            </div>

            <div class="chat-input-wrapper">
                <button class="btn-icon" style="padding:0; width:24px; height:24px;" onclick="insertEmoji('😊')" title="Emoji">
                    <svg viewBox="0 0 24 24"><path d="M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm3.5-9c.83 0 1.5-.67 1.5-1.5S16.33 8 15.5 8 14 8.67 14 9.5s.67 1.5 1.5 1.5zm-7 0c.83 0 1.5-.67 1.5-1.5S9.33 8 8.5 8 7 8.67 7 9.5 7.67 11 8.5 11zm3.5 6.5c2.33 0 4.31-1.46 5.11-3.5H6.89c.8 2.04 2.78 3.5 5.11 3.5z"/></svg>
                </button>
                <textarea id="messageInput" placeholder="Write a message..." onkeydown="handleTextareaKeydown(event)"></textarea>
                <button class="btn-icon" style="padding:0; width:24px; height:24px;" onclick="toggleSdSelector()" title="Self-Destruct Timer">
                    <svg viewBox="0 0 24 24" id="sdTimerButtonSvg"><path d="M15 1H9v2h6V1zm-4 13h2V8h-2v6zm8.03-6.61l1.42-1.42c-.43-.51-.9-.99-1.41-1.41l-1.42 1.42C16.07 4.74 14.12 4 12 4c-4.97 0-9 4.03-9 9s4.02 9 9 9 9-4.03 9-9c0-2.12-.74-4.07-1.97-5.61zM12 20c-3.87 0-7-3.13-7-7s3.13-7 7-7 7 3.13 7 7-3.13 7-7 7z"/></svg>
                </button>
            </div>

            <button class="btn-icon" style="background:var(--accent-color); color:var(--text-white); width:40px; height:40px;" id="sendBtn" onclick="sendMessage()" title="Send">
                <svg viewBox="0 0 24 24"><path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" fill="currentColor"/></svg>
            </button>
        </div>
    `;
}

// --- Drawer & Settings Panel Controls ---
function renderDrawerSettings() {
    // Render profile selection
    const userList = document.getElementById('userSwitchList');
    userList.innerHTML = '';
    
    for (const key in state.profiles) {
        const p = state.profiles[key];
        const isActive = state.activeProfileId === p.id ? 'active' : '';
        userList.innerHTML += `
            <div class="user-switch-item ${isActive}" onclick="switchActiveProfile('${p.id}')">
                <div class="avatar-placeholder" style="background:${p.color}; width:32px; height:32px;">${p.avatar}</div>
                <div style="text-align:left;">
                    <div style="font-weight:600; font-size:14px; color:var(--text-main);">${p.name}</div>
                    <div style="font-size:11px; color:var(--text-muted);">${p.role}</div>
                </div>
            </div>
        `;
    }

    // Render wallpaper list
    const grid = document.getElementById('wallpaperGrid');
    grid.innerHTML = '';
    
    WALLPAPERS.forEach(wp => {
        const isActive = state.currentWallpaper === wp.id ? 'active' : '';
        // Preview thumbnail style
        let thumbStyle = wp.style;
        if (wp.id === 'whatsapp-wp') {
            thumbStyle = '#efeae2'; // Classic color representation
        }
        grid.innerHTML += `
            <div class="wallpaper-thumb ${isActive}" 
                 style="background: ${thumbStyle}" 
                 title="${wp.name}" 
                 onclick="changeWallpaper('${wp.id}')">
            </div>
        `;
    });
}

function toggleSettingsDrawer() {
    const drawer = document.getElementById('settingsDrawer');
    drawer.classList.toggle('active');
}

function switchActiveProfile(profileId) {
    state.activeProfileId = profileId;
    saveStateToStorage();
    renderAll();
}

function changeThemePreset(themeClass) {
    state.currentTheme = themeClass;
    document.body.className = themeClass;
    
    // De-activate all theme buttons
    document.querySelectorAll('.theme-btn').forEach(btn => btn.classList.remove('active'));
    
    if (themeClass === 'theme-teleblue') document.getElementById('themeBtnTeleblue').classList.add('active');
    if (themeClass === 'theme-telegreen') document.getElementById('themeBtnTelegreen').classList.add('active');
    if (themeClass === 'theme-cyberpunk') document.getElementById('themeBtnCyberpunk').classList.add('active');
    
    // Automatically apply default theme wallpaper if matches
    if (themeClass === 'theme-telegreen') changeWallpaper('whatsapp-wp');
    else if (themeClass === 'theme-cyberpunk') changeWallpaper('dark-cyber-wp');
    else changeWallpaper('classic-wp');
    
    saveStateToStorage();
}

function changeWallpaper(wpId) {
    state.currentWallpaper = wpId;
    const wp = WALLPAPERS.find(w => w.id === wpId);
    if (wp) {
        document.documentElement.style.setProperty('--chat-wallpaper', wp.style);
        if (wpId === 'whatsapp-wp') {
            document.documentElement.style.setProperty('--chat-wallpaper-bg', '#efeae2');
        } else {
            document.documentElement.style.setProperty('--chat-wallpaper-bg', 'transparent');
        }
    }
    
    // Re-render wallpaper highlight in drawer
    renderDrawerSettings();
    saveStateToStorage();
}

// --- Stories Status Operations (WhatsApp UI) ---
function openStory(storyKey) {
    const storyGroup = state.stories[storyKey];
    if (!storyGroup || storyGroup.slides.length === 0) return;
    
    state.activeStoryUser = storyKey;
    state.activeStorySlideIndex = 0;
    
    storyGroup.viewed = true;
    saveStateToStorage();
    renderStoriesBar();
    
    showStorySlide();
}

function showStorySlide() {
    const storyGroup = state.stories[state.activeStoryUser];
    const slide = storyGroup.slides[state.activeStorySlideIndex];
    
    const modal = document.getElementById('storyModal');
    modal.classList.add('active');
    
    document.getElementById('storyModalAvatar').src = ''; // Mock
    document.getElementById('storyModalName').innerText = storyGroup.userName;
    document.getElementById('storyModalTime').innerText = slide.time;
    document.getElementById('storyModalText').innerText = slide.text;
    
    const bodyImg = document.getElementById('storyModalImage');
    if (slide.image.startsWith('linear-gradient') || slide.image.startsWith('radial-gradient')) {
        bodyImg.style.display = 'none';
        document.querySelector('.story-body').style.background = slide.image;
    } else {
        bodyImg.style.display = 'block';
        bodyImg.src = slide.image;
        document.querySelector('.story-body').style.background = '#000';
    }

    // Set up story progress bars
    const progressContainer = document.getElementById('storyProgressContainer');
    progressContainer.innerHTML = '';
    for (let i = 0; i < storyGroup.slides.length; i++) {
        progressContainer.innerHTML += `
            <div class="story-progress-segment">
                <div class="story-progress-fill" id="story-progress-fill-${i}"></div>
            </div>
        `;
    }

    // Fill previous slides
    for (let i = 0; i < state.activeStorySlideIndex; i++) {
        document.getElementById(`story-progress-fill-${i}`).style.width = '100%';
    }

    animateStoryProgress();
}

function animateStoryProgress() {
    if (state.storyTimer) clearInterval(state.storyTimer);
    
    const fillBar = document.getElementById(`story-progress-fill-${state.activeStorySlideIndex}`);
    let width = 0;
    
    state.storyTimer = setInterval(() => {
        width += 2; // Fill 2% every 100ms (5 seconds total)
        if (width <= 100) {
            fillBar.style.width = width + '%';
        } else {
            clearInterval(state.storyTimer);
            nextStorySegment();
        }
    }, 100);
}

function nextStorySegment() {
    const storyGroup = state.stories[state.activeStoryUser];
    if (state.activeStorySlideIndex < storyGroup.slides.length - 1) {
        state.activeStorySlideIndex++;
        showStorySlide();
    } else {
        closeStory();
    }
}

function closeStory() {
    if (state.storyTimer) clearInterval(state.storyTimer);
    document.getElementById('storyModal').classList.remove('active');
    state.activeStoryUser = null;
}

function openStoryUploader() {
    const text = prompt("Create a new story/status post. Enter text:");
    if (!text) return;
    
    // Add to My Story slide array
    const now = new Date();
    const timeText = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    
    // Random gradient background
    const grads = [
        'linear-gradient(135deg, #f09433 0%, #cc2366 100%)',
        'linear-gradient(45deg, #12c2e9, #c471ed, #f64f59)',
        'linear-gradient(135deg, #85FFBD 0%, #FFFB7D 100%)',
        'linear-gradient(135deg, #FF9A8B 0%, #FF6A88 55%, #FF99AC 100%)'
    ];
    const chosenGrad = grads[Math.floor(Math.random() * grads.length)];
    
    // Fetch user story group or create
    if (!state.stories.my_story) {
        state.stories.my_story = {
            userId: 'rishi',
            userName: 'My Status',
            avatar: 'R',
            color: '#2481cc',
            viewed: false,
            slides: []
        };
    }
    
    state.stories.my_story.slides.push({
        image: chosenGrad,
        text: text,
        time: timeText
    });
    
    saveStateToStorage();
    renderStoriesBar();
    
    // Immediately play our own story
    openStory('my_story');
}

// --- Folder Switch System (Telegram Folders) ---
function switchFolder(folderId) {
    state.activeFolder = folderId;
    
    // Update active UI classes
    document.querySelectorAll('.folder-tab').forEach(tab => {
        tab.classList.remove('active');
    });
    
    // Highlight correct tab
    const tabs = document.querySelectorAll('.folder-tab');
    if (folderId === 'all') tabs[0].classList.add('active');
    if (folderId === 'personal') tabs[1].classList.add('active');
    if (folderId === 'group') tabs[2].classList.add('active');
    if (folderId === 'channel') tabs[3].classList.add('active');
    if (folderId === 'bot') tabs[4].classList.add('active');
    
    renderChatList();
}

// --- Chat Actions ---
function openChat(chatId) {
    state.activeChatId = chatId;
    
    // Mobile responsive toggle
    document.getElementById('appContainer').classList.add('show-chat');
    
    // Clear unread badge
    const chat = state.chats.find(c => c.id === chatId);
    if (chat) chat.unreadCount = 0;
    
    renderChatList();
    renderActiveChat();
    saveStateToStorage();
}

function closeActiveChat() {
    state.activeChatId = null;
    document.getElementById('appContainer').classList.remove('show-chat');
    renderChatList();
    renderActiveChat();
}

function clearActiveChatMessages() {
    const chat = state.chats.find(c => c.id === state.activeChatId);
    if (!chat) return;
    
    if (confirm(`Are you sure you want to clear the conversation history with ${chat.name}?`)) {
        chat.messages = [];
        saveStateToStorage();
        renderActiveChat();
        renderChatList();
    }
}

// --- Text Input Mechanics ---
function handleTextareaKeydown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        sendMessage();
    }
}

function insertEmoji(emoji) {
    const area = document.getElementById('messageInput');
    area.value += emoji;
    area.focus();
}

function toggleAttachmentMenu() {
    const menu = document.getElementById('attachmentMenu');
    menu.style.display = menu.style.display === 'none' ? 'flex' : 'none';
}

function toggleSdSelector() {
    const panel = document.getElementById('sdSelectorPanel');
    panel.style.display = panel.style.display === 'none' ? 'flex' : 'none';
}

function handleSdTimerChange() {
    const select = document.getElementById('sdTimerSelect');
    state.selfDestructTime = parseInt(select.value);
}

// --- Message Sending Logic ---
function sendMessage() {
    const input = document.getElementById('messageInput');
    const text = input.value.trim();
    if (!text) return; // Do not send empty messages

    input.value = '';
    input.focus();
    
    createAndSendMsg({ text: text });
}

function createAndSendMsg(payload) {
    const chat = state.chats.find(c => c.id === state.activeChatId);
    if (!chat) return;
    
    const now = new Date();
    const timeText = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const msgId = 'msg-' + Date.now();
    
    const myProfile = state.profiles[state.activeProfileId];
    
    const newMsg = {
        id: msgId,
        sender: state.activeProfileId,
        senderName: myProfile.name,
        time: timeText,
        read: false,
        selfDestruct: state.selfDestructTime,
        selfDestructLeft: state.selfDestructTime
    };

    if (payload.text) newMsg.text = payload.text;
    if (payload.attachment) newMsg.attachment = payload.attachment;

    chat.messages.push(newMsg);
    
    // Play sound notification
    playNotificationSound('sent');
    
    // Render immediately
    renderActiveChat();
    renderChatList();
    saveStateToStorage();

    // Trigger self destruct timer if selected
    if (state.selfDestructTime > 0) {
        startSelfDestructTimer(chat.id, msgId, state.selfDestructTime);
    }

    // Simulate messaging ticks flow
    simulateDeliveredAndRead(chat, msgId);

    // Bot Auto-Response Trigger
    if (chat.type === 'bot' && payload.text) {
        triggerBotResponse(chat, payload.text);
    }
}

// --- Geolocation Sharing Feature (Original Question Integration) ---
function shareFakeLocation() {
    toggleAttachmentMenu();
    
    const chat = state.chats.find(c => c.id === state.activeChatId);
    if (!chat) return;

    if (!navigator.geolocation) {
        showToast("Geolocation is not supported by your browser.", "error");
        return;
    }

    // Ask user's device for position
    navigator.geolocation.getCurrentPosition(
        (position) => {
            const lat = position.coords.latitude;
            const lng = position.coords.longitude;
            
            const mapUrl = `https://www.google.com/maps?q=${lat},${lng}`;
            
            // Send message containing the location coordinates
            createAndSendMsg({
                attachment: {
                    type: 'location',
                    lat: lat,
                    lng: lng,
                    mapUrl: mapUrl
                }
            });
            showToast("GPS Location shared successfully!", "success");
        },
        (error) => {
            let errorMsg = "Unable to retrieve your location.";
            if (error.code === error.PERMISSION_DENIED) {
                errorMsg = "Location access was denied. Please allow location permissions in browser settings to share GPS coordinates.";
            }
            showToast(errorMsg, "warning");
        },
        { enableHighAccuracy: true, timeout: 8000 }
    );
}

function shareFakeImage() {
    toggleAttachmentMenu();
    // Use an abstract tech gradient as a photo mock
    const photos = [
        'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=500&auto=format&fit=crop&q=60&ixlib=rb-4.0.3',
        'https://images.unsplash.com/photo-1634017839464-5c339ebe3cb4?w=500&auto=format&fit=crop&q=60&ixlib=rb-4.0.3',
        'https://images.unsplash.com/photo-1604871000636-074fa5117945?w=500&auto=format&fit=crop&q=60&ixlib=rb-4.0.3'
    ];
    const randomImg = photos[Math.floor(Math.random() * photos.length)];
    
    createAndSendMsg({
        attachment: {
            type: 'image',
            data: randomImg
        }
    });
}

// --- Double-ticks read receipts simulation ---
function simulateDeliveredAndRead(chat, msgId) {
    // Stage 1: Delivered (Double ticks grey) - 500ms
    setTimeout(() => {
        const msg = chat.messages.find(m => m.id === msgId);
        if (msg) {
            // Re-render chat area to show delivery if still open
            if (state.activeChatId === chat.id) {
                const bubble = document.getElementById(`msg-${msgId}`);
                if (bubble) bubble.classList.add('delivered');
            }
        }
    }, 600);

    // Stage 2: Read (Double ticks blue) - 1.5s
    setTimeout(() => {
        const msg = chat.messages.find(m => m.id === msgId);
        if (msg) {
            msg.read = true;
            saveStateToStorage();
            if (state.activeChatId === chat.id) {
                const bubble = document.getElementById(`msg-${msgId}`);
                if (bubble) bubble.classList.add('read');
            }
        }
    }, 1800);
}

function simulateReadStatus() {
    // Proactively read older unread messages from incoming mock chats
    state.chats.forEach(chat => {
        if (chat.id === state.activeChatId) {
            chat.messages.forEach(m => m.read = true);
            chat.unreadCount = 0;
        }
    });
    renderChatList();
    renderActiveChat();
}

// --- Self-Destruct Timers Mechanism (Telegram Style) ---
function startSelfDestructTimer(chatId, messageId, duration) {
    const timerId = setInterval(() => {
        const chat = state.chats.find(c => c.id === chatId);
        if (!chat) {
            clearInterval(timerId);
            return;
        }

        const msg = chat.messages.find(m => m.id === messageId);
        if (!msg) {
            clearInterval(timerId);
            return;
        }

        msg.selfDestructLeft--;

        if (msg.selfDestructLeft <= 0) {
            clearInterval(timerId);
            // Delete message from array
            chat.messages = chat.messages.filter(m => m.id !== messageId);
            saveStateToStorage();
            playNotificationSound('destruct');
            
            // Visual fade out in DOM before redraw
            const elem = document.getElementById(`msg-${messageId}`);
            if (elem) {
                elem.style.transform = 'scale(0.8)';
                elem.style.opacity = '0';
                elem.style.transition = 'all 0.2s ease-out';
                setTimeout(() => {
                    if (state.activeChatId === chatId) {
                        renderActiveChat();
                    }
                }, 200);
            }
        } else {
            // Update SVG ring countdown in the active view
            if (state.activeChatId === chatId) {
                const ring = document.querySelector(`#msg-${messageId} .countdown-ring`);
                const num = document.querySelector(`#msg-${messageId} .sd-timer-num`);
                if (ring && num) {
                    const circumference = 2 * Math.PI * 7;
                    const offset = (1 - (msg.selfDestructLeft / msg.selfDestruct)) * circumference;
                    ring.style.strokeDashoffset = offset;
                    num.innerText = msg.selfDestructLeft;
                }
            }
        }
    }, 1000);
}

// --- Dynamic Interactive Bots Simulation (Telegram Feature) ---
function triggerBotResponse(chat, command) {
    // Show typing state
    setTimeout(() => {
        const headerStatus = document.getElementById('activeChatStatus');
        if (state.activeChatId === chat.id && headerStatus) {
            headerStatus.innerText = 'typing...';
            headerStatus.classList.add('status-online');
        }
        
        // Add a mock typing indicator bubble
        const container = document.getElementById('chatMessages');
        const typingBubble = document.createElement('div');
        typingBubble.className = 'typing-indicator-bubble';
        typingBubble.id = 'bot-typing-indicator';
        typingBubble.innerHTML = `
            <div class="typing-dot"></div>
            <div class="typing-dot"></div>
            <div class="typing-dot"></div>
        `;
        container.appendChild(typingBubble);
        container.scrollTop = container.scrollHeight;
    }, 400);

    setTimeout(() => {
        // Remove typing indicator bubble
        const ind = document.getElementById('bot-typing-indicator');
        if (ind) ind.remove();

        // Compute bot response text
        let replyText = "";
        
        if (chat.id === 'helper_bot') {
            replyText = processHelperBot(command);
        } else if (chat.id === 'trivia_bot') {
            replyText = processTriviaBot(command);
        } else if (chat.id === 'echo_bot') {
            replyText = `Echo: "${command}"`;
        }

        const now = new Date();
        const timeText = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        
        const newMsg = {
            id: 'bot-' + Date.now(),
            sender: 'bot',
            senderName: chat.name,
            text: replyText,
            time: timeText,
            read: true
        };

        chat.messages.push(newMsg);
        playNotificationSound('received');
        
        // Reset status
        const headerStatus = document.getElementById('activeChatStatus');
        if (state.activeChatId === chat.id && headerStatus) {
            headerStatus.innerText = 'online';
            headerStatus.classList.add('status-online');
        }

        renderActiveChat();
        renderChatList();
        saveStateToStorage();
    }, 1400);
}

// --- Helper Bot Commands Logic ---
function processHelperBot(input) {
    const cmd = input.toLowerCase().trim();
    
    if (cmd === '/help') {
        return `🤖 **Available commands for Helper Bot:**\n\n` +
               `• \`/help\` - Lists helper bot features\n` +
               `• \`/time\` - Show system date/time\n` +
               `• \`/theme [preset]\` - Swap theme presets directly. Options: blue, green, cyberpunk\n` +
               `• \`/fact\` - Fetch a trivia fun fact\n` +
               `• \`/clear\` - Clears chat window history`;
    }
    if (cmd === '/time') {
        return `⏰ The current localized system time is:\n**${new Date().toLocaleString()}**`;
    }
    if (cmd.startsWith('/theme ')) {
        const theme = cmd.substring(7).trim();
        if (theme === 'blue') {
            changeThemePreset('theme-teleblue');
            return `🎨 Theme preset switched to **Teleblue**!`;
        } else if (theme === 'green') {
            changeThemePreset('theme-telegreen');
            return `🎨 Theme preset switched to **Telegreen**!`;
        } else if (theme === 'cyberpunk') {
            changeThemePreset('theme-cyberpunk');
            return `🎨 Theme preset switched to **Cyberpunk Dark**!`;
        } else {
            return `❌ Unknown preset "${theme}". Try blue, green, or cyberpunk.`;
        }
    }
    if (cmd === '/fact') {
        const facts = [
            "The first computer bug was a real moth trapped in a relay of the Harvard Mark II computer in 1947.",
            "WhatsApp was founded in 2009 by Brian Acton and Jan Koum, both former Yahoo employees.",
            "Telegram was launched in 2013 by Nikolai and Pavel Durov, who previously founded the Russian social network VK.",
            "GPS location services use at least 4 satellites to compute an accurate 3D position on Earth.",
            "JavaScript was created in just 10 days in May 1995 by Brendan Eich while working at Netscape."
        ];
        return `🧠 **Fun Fact:** ${facts[Math.floor(Math.random() * facts.length)]}`;
    }
    if (cmd === '/clear') {
        setTimeout(() => {
            const chat = state.chats.find(c => c.id === 'helper_bot');
            if (chat) {
                chat.messages = [chat.messages[0]]; // Keep introduction
                renderActiveChat();
            }
        }, 100);
        return `🧹 Cleaning message logs!`;
    }

    return `❓ I didn't recognize that command. Type \`/help\` to view all valid actions.`;
}

// --- Trivia Bot Game Logic ---
let triviaSession = {
    active: false,
    qIndex: 0,
    score: 0
};

const TRIVIA_QUESTIONS = [
    { q: "Which programming language runs natively in web browsers?", a: "javascript", choices: "JavaScript, Python, C++, Java" },
    { q: "What is the security system called that ensures only you and the recipient read messages?", a: "end to end encryption", choices: "HTTPS, End-to-End Encryption, SSL, Firewall" },
    { q: "Which folder tab filters only automated chat responses?", a: "bots", choices: "Groups, Channels, Bots, Personal" }
];

function processTriviaBot(input) {
    const cmd = input.toLowerCase().trim();
    
    if (cmd === '/trivia') {
        triviaSession.active = true;
        triviaSession.qIndex = 0;
        triviaSession.score = 0;
        return `🎮 **Trivia game started!**\n\n` +
               `Question 1: ${TRIVIA_QUESTIONS[0].q}\n` +
               `Choices: ${TRIVIA_QUESTIONS[0].choices}\n\n` +
               `Type the exact word to answer.`;
    }
    
    if (triviaSession.active) {
        const currentQ = TRIVIA_QUESTIONS[triviaSession.qIndex];
        
        // Grade answer
        if (cmd.includes(currentQ.a)) {
            triviaSession.score++;
            reply = `✅ **Correct!** (+1 point)\n\n`;
        } else {
            reply = `❌ **Incorrect.** The correct answer was "${currentQ.a}".\n\n`;
        }
        
        triviaSession.qIndex++;
        
        if (triviaSession.qIndex < TRIVIA_QUESTIONS.length) {
            const nextQ = TRIVIA_QUESTIONS[triviaSession.qIndex];
            return reply + `Question ${triviaSession.qIndex + 1}: ${nextQ.q}\n` +
                           `Choices: ${nextQ.choices}`;
        } else {
            const finalScore = triviaSession.score;
            triviaSession.active = false;
            return reply + `🏁 **Game Over!** You scored **${finalScore}/${TRIVIA_QUESTIONS.length}** points. Type \`/trivia\` to play again.`;
        }
    }

    return `🧠 Type \`/trivia\` to start the game!`;
}

// --- Mock Calling Simulation ---
function simulateVoiceCall() {
    initAudio();
    const chat = state.chats.find(c => c.id === state.activeChatId);
    if (!chat) return;

    showToast(`📞 Calling ${chat.name}... Connection simulated in background.`, "info");
}

function simulateVideoCall() {
    initAudio();
    const chat = state.chats.find(c => c.id === state.activeChatId);
    if (!chat) return;

    showToast(`📹 Starting video feed with ${chat.name}... Stream simulated.`, "info");
}

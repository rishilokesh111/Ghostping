# AnonChat — Privacy-Focused PIN-Based Chat

A production-ready, full-stack real-time chat application built with **Node.js (Express + Socket.io)** and **React**. Users register anonymously using only a **Display Name** (no phone, email, or credentials required) and receive a secure, collision-resistant alphanumeric PIN handles (`XXXX-XXXX`). They can connect and chat instantly by entering a partner's PIN.

---

## 📂 Project Architecture

```
/
├── backend/
│   ├── models/
│   │   ├── User.js            # User schemas, PIN index mappings, socket ID records
│   │   ├── Conversation.js    # Participant lists mapping User PINs
│   │   └── Message.js         # Chat history texts logging
│   ├── routes/
│   │   └── api.js             # API controllers for register, connect, and messages
│   ├── sockets/
│   │   └── chatSocket.js      # Socket.io connection and room event listeners
│   ├── package.json           # Backend dependencies and node runners
│   └── server.js              # Express app, Database mounting, and WebSockets engine
│
├── frontend/
│   ├── public/
│   │   └── index.html         # HTML wrapper entry point
│   ├── src/
│   │   ├── App.js             # Main React UI panel container & controllers
│   │   ├── App.css            # Dark/emerald themes layout styles
│   │   └── index.js           # DOM mounter index
│   └── package.json           # Frontend React dependencies
│
└── README.md                  # Setup guidelines and system handbook
```

---

## 🛠️ Installation & Getting Started

### 1. Prerequisites
* **Node.js** (v18+ recommended)
* **MongoDB** (Local instance or remote MongoDB Atlas connection string)
  * *Local Default*: `mongodb://localhost:27017/anonymous_chat`

### 2. Backend Setup
1. Open a terminal in the `/backend` folder:
   ```bash
   cd backend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Set environment parameters (Optional - defaults are built-in):
   Create a `.env` file inside `/backend`:
   ```env
   PORT=5000
   MONGO_URI=mongodb://127.0.0.1:27017/anonymous_chat
   ```
4. Start the server:
   ```bash
   npm run dev
   ```
   *The API will run on `http://localhost:5000`.*

### 3. Frontend Setup
1. Open a new terminal in the `/frontend` folder:
   ```bash
   cd frontend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Launch the development server:
   ```bash
   npm start
   ```
   *The React UI will launch at `http://localhost:3000`.*

---

## 🔒 Security & Scalability Features

1. **Ambiguity-Free Alphanumeric PINs**:
   PIN generators use a cryptographically secure source (`crypto.randomInt()`) to pick symbols from a custom alphabet (`ABCDEFGHJKLMNPQRSTUVWXYZ23456789`). Confusable letters and numbers (`I`, `O`, `L`, `0`, `1`) are removed.
2. **Duplication & Collision Protection**:
   The registration system runs in a verification loop checking the database before finalizing accounts. Mongoose compound indexes enforce uniqueness.
3. **Optimized Queries**:
   * Compound indexing on `Conversation.participants` speeds up participant-to-conversation lookups.
   * Indexing on `Message.conversationId` keeps pagination fast even with large message histories.
4. **WebSocket Rooms**:
   Instead of parsing loops, clients join rooms using their unique `conversationId`. Socket.io isolates message broadcasting to relevant participant sockets, optimizing bandwidth usage.

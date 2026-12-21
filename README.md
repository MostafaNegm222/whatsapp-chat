# whatsapp-chat

A small WhatsApp-like chat app: two people signed in as two different accounts exchange messages that appear instantly, and the history is still there after a reload.

Built as a portfolio project: Angular client, Node/Express + Socket.io API, MongoDB for messages and conversations, JWT auth.

## Stack

- **Client:** Angular 22 (standalone components, signals), `socket.io-client`, Vitest + jsdom for tests.
- **Server:** Node.js 20+, Express 4, Socket.io 4, Mongoose 8 (MongoDB), `jsonwebtoken`, `bcryptjs`.
- **Tests:** Jest + Supertest + `mongodb-memory-server` on the server, Vitest on the client.

## What it does today

- Signup, login, hashed passwords (bcrypt, cost 10), JWT bearer tokens (7 day expiry).
- The Socket.io handshake is authenticated with the same JWT; a socket without a valid token is refused.
- Direct (one-to-one) conversations, created on demand and reused for the same pair.
- Messages are written to MongoDB and broadcast to both participants over Socket.io. The client falls back to a REST POST if the socket is down.
- Message history is loaded from the API, so a reload shows the same conversation.
- Users can search other accounts and start a chat with them.

## What it does not do yet

- No group chats, attachments, read receipts, typing indicators or push notifications.
- No message editing or deletion.
- No refresh-token rotation; a token simply expires after 7 days and the user signs in again.
- No rate limiting on signup or login.
- The conversation list is not paginated; message history is limited to the last 50 per conversation.
- No end-to-end encryption. Messages are stored in plain text in MongoDB.

## Layout

```
server/
  src/
    app.js                 Express app factory (no listen call, so tests can mount it)
    server.js              HTTP server + Socket.io wiring
    config/                env loading, Mongo connection
    models/                User, Conversation, Message
    routes/                auth, users, conversations (REST)
    sockets/chat.socket.js authenticated Socket.io handlers
    middleware/            JWT guard, error handling
  tests/                   auth, message persistence, socket delivery
client/
  src/app/core/            AuthService, ChatService, socket factory, guards
  src/app/pages/           login, signup, chat
```

## Run it locally

Requirements: Node 20+, a MongoDB instance (local `mongod` or an Atlas connection string).

### API

```bash
cd server
cp .env.example .env        # then edit MONGO_URI and JWT_SECRET
npm install
npm test                    # 25 tests, uses an in-memory MongoDB
npm start                   # http://localhost:4000
```

Environment variables: `PORT`, `MONGO_URI`, `MONGO_DB_NAME` (optional override of the database in the URI), `JWT_SECRET` (required in production), `CLIENT_ORIGIN` (comma-separated allowed origins, `*` in development).

### Client

```bash
cd client
npm install
npm test                    # 7 tests (Vitest, jsdom)
npm start                   # http://localhost:4200, talks to http://localhost:4000
```

The API URL lives in `client/src/environments/environment.ts` for development and `environment.production.ts` for production builds.

## Trying it

Open two browser windows (one normal, one private), create two accounts, and start a chat from one of them by searching for the other username. Messages should appear in both windows immediately, and reloading either window should keep the history.

## Deployment

The API and the static client are deployed on Render. The API reads its database URL and JWT secret from environment variables; nothing secret is committed here.

_This section will list the live URL and a demo account once the deployment is verified._

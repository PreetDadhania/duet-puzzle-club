# Duet Puzzle Club (Parts 1 to 3: eleven games, 1100 levels)

Two-player co-op puzzles for phones. React + Vite, Express, Socket.IO, MongoDB.

## Run locally
    npm install
    npm run build
    npm start            # http://localhost:4000

To use MongoDB locally, set MONGODB_URI in your shell before `npm start`
(.env.example lists the variables; the server does not read .env by itself).
For live UI editing: `npm start` in one terminal, `cd client && npm run dev` in another.

## Deploy on Render
1. MongoDB Atlas: create a free cluster and a database user. Under Network Access,
   allow Render to connect (0.0.0.0/0 is the simple choice; use a strong DB password).
   Copy the connection string.
2. Push this folder to a GitHub repository.
3. Render: New > Blueprint, pick the repository (it reads render.yaml).
4. Paste the connection string into MONGODB_URI and deploy.

It is one web service: no separate static site and no _redirects file.

## How to play
Player 1 creates a room with a password. Player 2 joins with the 6-letter code and
that password. Both must be online to play. Rejoin with the same name, code and password.

## Part 3
- Defuse Duo and Laser Relay.
- In-game chat (kept in memory only), sound and vibration (switch in the Room tab).
- Install from the phone browser menu with Add to Home screen. iPhones do not vibrate from web pages.

## Latest changes
- Removed Crown Court and Twin Mines.
- Added Vault Hack, Panic Panel and Neon Storm.
- Three hints per level in every game.

## Good to know
- Rooms, progress and trophies are saved in MongoDB. A half-solved board lives in server
  memory, so it restarts if the server restarts.
- Without MONGODB_URI everything is kept in memory only.
- Render's free service sleeps when idle, so the first visit can be slow.

## Tests
    npm test

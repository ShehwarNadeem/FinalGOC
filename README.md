# FuZion

FuZion opens on Friends. Use a friend’s username with or without @
to send a request. Once accepted, friends can chat, send Spark stickers,
make audio and video calls, and share a screen. Communities are optional.
Create one and share its invite code to bring people into the general chat.

Open your profile menu → Account & security to manage your profile and security. Select Install
FuZion in Preferences or on the sign-in screen to add the web app to your
phone. Messages and calls require an internet connection.

## Modes

Select the gamepad or code icon in the header. Both modes share your chats,
friends and communities. FuZion remembers the mode and sidebar width for your
account in this browser. Click the timer for a break reminder.

Developer mode includes an Integrations panel.

- Open a local project in VS Code or a GitHub repository in the browser editor.
- Paste a public Spotify track, album or playlist link into the player.
- Format JSON locally and pin HTTPS shortcuts to your developer tools.
- Chat directly with a compatible model. Enter the full endpoint ending in
  `/chat/completions`, model name and an optional temporary key. Use a trusted
  HTTPS endpoint or loopback service that allows requests from this site's origin.
  The AI receives the AI conversation only. Disconnecting or switching to Gamer
  clears the key and AI history. Minimizing the panel keeps the session active.

## Player lobby

- Set a game or squad status for 1, 4 or 12 hours. Only accepted friends can see it.
- Press Ctrl+K or Cmd+K to find a friend, game or community.
- Star a chat to pin it in this browser. Unsent drafts stay in the current tab.
- Search the current conversation and react to messages or stickers.


## Local development

You'll need Node.js with npm, a PostgreSQL development database, and credentials
for Clerk and UploadThing.

### 1. Install the project

```sh
git clone https://github.com/ShehwarNadeem/FuZion.git
cd FuZion
npm ci
```

### 2. Configure the app

Create a `.env` file in the project root. Fill in the database connection
string and service credentials. Keep this file out of version control.

```dotenv
FUZION_DATABASE_URL="postgresql://USER:PASSWORD@localhost:5432/fuzion"

NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=
CLERK_SECRET_KEY=
NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in
NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up
NEXT_PUBLIC_CLERK_AFTER_SIGN_IN_URL=/
NEXT_PUBLIC_CLERK_AFTER_SIGN_UP_URL=/

UPLOADTHING_SECRET=
UPLOADTHING_APP_ID=
```

### 3. Set up the database and start FuZion

Check that `FUZION_DATABASE_URL` points to your development database. Prisma will
apply the schema from [prisma/schema.prisma](prisma/schema.prisma) to it.

```sh
npx prisma db push
npm run dev
```

Open [localhost:3000](http://localhost:3000) and sign in to add a friend.

## Calls

Keep FuZion open on both devices. Use HTTPS outside localhost. Calls use
peer-to-peer WebRTC with Google STUN for address discovery. To support
networks that block direct connections, configure `TURN_URL`, `TURN_USERNAME`
and `TURN_CREDENTIAL` for a relay. Use credentials intended for client use.
Screen sharing replaces the outgoing camera feed until you switch back.

## Project structure

- [app/](app/) contains the Next.js pages, layouts, and API routes.
- [components/](components/) contains the React components and Tailwind CSS styles for the interface.
- [lib/](lib/) contains the profile, database, and upload helpers.
- [prisma/](prisma/) defines the PostgreSQL models. Communities retain the original `Server` table.

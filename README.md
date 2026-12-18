# FuZion

FuZion is a community chat app in early development. You can sign in, create a
server with a custom icon, and switch between your servers. Each new server
starts with a `general` channel. Messaging and calls are still in development.

Maintained by [Shehwar Nadeem](https://github.com/ShehwarNadeem).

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

Open [localhost:3000](http://localhost:3000) and sign in to create your first server.

## Project structure

- [app/](app/) contains the Next.js pages, layouts, and API routes.
- [components/](components/) contains the React components and Tailwind CSS styles for the interface.
- [lib/](lib/) contains the profile, database, and upload helpers.
- [prisma/](prisma/) defines the PostgreSQL models for profiles, servers, members, and channels.

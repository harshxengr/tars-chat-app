# Tars Chat App

A production-ready real-time chat application built with Next.js App Router, TypeScript, Convex, Clerk, Tailwind CSS, and shadcn/ui.

## Tech Stack

- Next.js 16 (App Router)
- TypeScript
- Convex (database + realtime backend)
- Clerk (authentication)
- Tailwind CSS + shadcn/ui

## What This App Includes

- Clerk authentication (email + social providers like Google)
- User bootstrap and profile persistence in Convex
- User discovery and live search
- Direct messages and group conversations
- Realtime messaging with timestamps
- Typing indicators
- Presence (online/offline)
- Unread count badges
- Smart auto-scroll with "New messages" CTA
- Edit/delete own messages (soft delete)
- Emoji reactions
- Attachment support (images, videos, pdf, text)
- Message forwarding to groups and DMs
- Responsive UI for mobile, tablet, desktop
- Dark mode

## Project Structure

- `app/`: Next.js routes and layouts
- `components/`: reusable UI and feature components
- `convex/`: schema, queries, mutations, backend utilities
- `lib/`: shared frontend helpers/types
- `proxy.ts`: Clerk route protection

## Environment Variables

Create `.env.local` from `.env.example`:

```bash
cp .env.example .env.local
```

Required values:

```env
CONVEX_DEPLOYMENT=
NEXT_PUBLIC_CONVEX_URL=
NEXT_PUBLIC_CONVEX_SITE_URL=
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=
CLERK_SECRET_KEY=
CLERK_JWT_ISSUER_DOMAIN=
NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in
NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up
NEXT_PUBLIC_CLERK_SIGN_IN_FORCE_REDIRECT_URL=/dashboard
NEXT_PUBLIC_CLERK_SIGN_UP_FORCE_REDIRECT_URL=/dashboard
NEXT_PUBLIC_CLERK_AFTER_SIGN_OUT_URL=/sign-in
```

## Google Sign-In Setup (Clerk)

Google sign-in is controlled from Clerk Dashboard:

1. Open Clerk Dashboard -> `User & Authentication` -> `Social Connections`.
2. Enable `Google`.
3. Add authorized redirect URLs for local + production.
4. Ensure your app uses the same Clerk keys in `.env.local`.

No extra backend code is needed after provider enablement.

## Local Development

Install dependencies:

```bash
npm install
```

Run Convex dev backend:

```bash
npx convex dev
```

In another terminal, run Next.js:

```bash
npm run dev
```

Open:

```text
http://localhost:3000
```

## Quality Checks

```bash
npm run lint
npm run typecheck
npm run check
```

## Build and Production

```bash
npm run build
npm run start
```

Deploy frontend to Vercel and deploy Convex functions with:

```bash
npx convex deploy
```

## Performance Notes

- Conversation list and unread-count queries are optimized to reduce unnecessary reads.
- Message timeline uses pagination.
- Auto-scroll avoids forced jumps while reading old messages.
- Attachment previews are lazy where applicable.
- Chat UI is scoped and responsive, including custom optimized scrollbar styling.

## Security Notes

- Dashboard routes are protected by Clerk middleware (`proxy.ts`).
- Backend mutations/queries enforce membership checks.
- Rate limiting is applied to key actions (send, typing, create DM/group, reaction toggles).

## Feature Completion

All 14 features from the coding challenge PDF are implemented.

## Scripts

- `npm run dev`: run Next.js dev server
- `npm run build`: production build
- `npm run start`: run built app
- `npm run lint`: ESLint
- `npm run typecheck`: TypeScript checks
- `npm run check`: lint + typecheck

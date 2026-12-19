import { auth, clerkClient, redirectToSignIn } from '@clerk/nextjs'
import { waitUntil } from '@vercel/functions'
import { db } from './db'

async function refresh(
  userId: string,
  existing?: { id: string; name: string; imageUrl: string },
) {
  const user = await clerkClient.users.getUser(userId)
  const name =
    [user.firstName, user.lastName].filter(Boolean).join(' ') ||
    user.username ||
    'FuZion member'
  if (existing && existing.name === name && existing.imageUrl === user.imageUrl)
    return existing
  return db.profile.upsert({
    where: { userId },
    update: { name, imageUrl: user.imageUrl },
    create: {
      userId,
      name,
      imageUrl: user.imageUrl,
      email:
        user.emailAddresses.find((e) => e.id === user.primaryEmailAddressId)
          ?.emailAddress || '',
    },
  })
}

export async function initialProfile() {
  const { userId } = auth()
  if (!userId) return redirectToSignIn()
  const profile = await db.profile.findUnique({
    where: { userId },
    select: { id: true, name: true, imageUrl: true },
  })
  if (!profile) return refresh(userId)
  // Existing members can open chat while Clerk profile changes sync.
  waitUntil(
    refresh(userId, profile).catch(() =>
      console.warn('Profile refresh unavailable'),
    ),
  )
  return profile
}

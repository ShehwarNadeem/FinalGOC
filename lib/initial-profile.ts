import { currentUser, redirectToSignIn } from '@clerk/nextjs'
import { db } from './db'
export async function initialProfile() {
  const user = await currentUser()
  if (!user) return redirectToSignIn()
  const name =
    [user.firstName, user.lastName].filter(Boolean).join(' ') ||
    user.username ||
    'FuZion member'
  return db.profile.upsert({
    where: { userId: user.id },
    update: { name, imageUrl: user.imageUrl },
    create: {
      userId: user.id,
      name,
      imageUrl: user.imageUrl,
      email:
        user.emailAddresses.find((e) => e.id === user.primaryEmailAddressId)
          ?.emailAddress || '',
    },
  })
}

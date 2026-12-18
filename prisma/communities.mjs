import { PrismaClient } from '@prisma/client'
import { randomUUID } from 'node:crypto'
const db = new PrismaClient()
try {
  await db.$transaction(
    async (tx) => {
      const profile = await tx.profile.upsert({
        where: { userId: 'system:community' },
        create: {
          userId: 'system:community',
          name: 'FuZion',
          email: '',
          imageUrl: '/fuzion.svg',
        },
        update: {},
      })
      for (const [name, topic] of [
        ['Frontend Workshop', 'Web development'],
        ['Local AI Lab', 'AI & data'],
        ['Open Source Exchange', 'Open source'],
        ['Game Dev Studio', 'Game development'],
      ]) {
        const profileId = profile.id
        if (!(await tx.server.findFirst({ where: { profileId, name } })))
          await tx.server.create({
            data: {
              name,
              topic,
              profileId,
              imageUrl: '',
              inviteCode: randomUUID(),
              channels: { create: { profileId, name: 'general' } },
            },
          })
      }
    },
    { timeout: 30000 },
  )
} finally {
  await db.$disconnect()
}

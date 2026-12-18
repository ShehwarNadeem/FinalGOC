import { initialProfile } from '@/lib/initial-profile'
import { Hub } from '@/components/hub'
export default async function Home() {
  const { id, name, imageUrl } = await initialProfile()
  return <Hub me={{ id, name, imageUrl }} />
}

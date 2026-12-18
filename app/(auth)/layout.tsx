import Image from 'next/image'
import { SettingsButton } from '@/components/appearance'

const AuthLayout = ({ children }: { children: React.ReactNode }) => {
  return (
    <div className="authFz min-h-full flex flex-col items-center justify-center gap-6 py-8">
      <div className="fz authSettings">
        <SettingsButton />
      </div>
      <div className="flex items-center gap-3 text-3xl font-bold tracking-tight">
        <Image src="/fuzion.svg" width={52} height={52} alt="" priority />
        FuZion
      </div>
      {children}
      <p className="dedication">Made with 💝 for the Community</p>
    </div>
  )
}

export default AuthLayout

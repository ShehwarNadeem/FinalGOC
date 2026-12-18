import Image from 'next/image'

const AuthLayout = ({ children }: { children: React.ReactNode }) => {
  return (
    <div className="authFz min-h-full flex flex-col items-center justify-center gap-6 py-8">
      <div className="flex items-center gap-3 text-3xl font-bold tracking-tight">
        <Image src="/fuzion.svg" width={52} height={52} alt="" priority />
        FuZion
      </div>
      {children}
    </div>
  )
}

export default AuthLayout

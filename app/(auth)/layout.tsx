import Image from 'next/image'
import { SettingsButton } from '@/components/appearance'
import { InstallButton } from '@/components/install'

const AuthLayout = ({ children }: { children: React.ReactNode }) => {
  return (
    <div className="authFz gateway">
      <div className="gatewayArt" aria-hidden="true" />
      <header>
        <div className="wordmark">
          <Image src="/fuzion.svg" width={45} height={45} alt="" priority />
          FuZion
        </div>
        <div className="fz tools accessTools">
          <InstallButton />
          <SettingsButton />
        </div>
      </header>
      <div className="gatewayBody">
        <section className="account">{children}</section>
        <div className="gatewayCaption">
          <span className="eyebrow">
            <span className="pulse" />
            FuZion social
          </span>
          <h1>
            Good game.
            <br />
            <em>Better company.</em>
          </h1>
        </div>
      </div>
      <footer className="dedication">Made with 💝 for the Community</footer>
    </div>
  )
}

export default AuthLayout

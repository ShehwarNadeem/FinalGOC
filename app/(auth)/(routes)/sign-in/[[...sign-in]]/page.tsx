import { SignIn } from '@clerk/nextjs'
import { authStyle } from '@/lib/auth-style'
import styles from './login.module.css'

const LoginPage = () => {
  return (
    <div className={styles.login}>
      <SignIn appearance={authStyle} />
    </div>
  )
}

export default LoginPage

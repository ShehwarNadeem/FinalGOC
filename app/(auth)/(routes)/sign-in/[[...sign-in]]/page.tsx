import { SignIn } from '@clerk/nextjs'
import styles from './login.module.css'

const LoginPage = () => {
  return (
    <div className={styles.login}>
      <SignIn />
    </div>
  )
}

export default LoginPage

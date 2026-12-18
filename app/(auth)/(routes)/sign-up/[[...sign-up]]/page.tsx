import { SignUp } from '@clerk/nextjs'
import { authStyle } from '@/lib/auth-style'

const RegisterPage = () => {
  return <SignUp appearance={authStyle} />
}

export default RegisterPage

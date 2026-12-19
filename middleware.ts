import { authMiddleware } from '@clerk/nextjs'

export default authMiddleware({
  // Browser WebSockets authenticate with one-time, participant-scoped call tickets.
  ignoredRoutes: ['/api/call-link'],
  publicRoutes: ['/api/uploadthing'],
})

export const config = {
  matcher: ['/((?!.*\\..*|_next).*)', '/', '/(api|trpc)(.*)'],
}

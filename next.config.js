/** @type {import('next').NextConfig} */
const nextConfig = {
  // Load the Node push libraries at runtime so optional proxy and WebSocket
  // integrations stay out of the App Router bundle.
  experimental: {
    serverComponentsExternalPackages: ['web-push', '@vercel/functions'],
  },
  images: {
    domains: ['uploadthing.com'],
  },
}

module.exports = nextConfig

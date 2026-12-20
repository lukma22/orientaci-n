import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../..', import.meta.url));
export default {
  reactStrictMode: true,
  devIndicators: false,
  outputFileTracingRoot: root,
  serverExternalPackages: ['nodemailer'],
  // Fuente del PDF que el servidor adjunta al correo (mail.service.ts).
  outputFileTracingIncludes: { '/api/assessments/**': ['./public/fonts/figtree.ttf'], '/api/assessments': ['./public/fonts/figtree.ttf'], '/api/admin/**': ['./public/fonts/figtree.ttf'] },
  webpack(config, {isServer}) {
    if (!isServer) config.resolve.alias['@quill/engine$'] = fileURLToPath(new URL('../../packages/engine/dist/browser.js', import.meta.url));
    return config;
  },
};

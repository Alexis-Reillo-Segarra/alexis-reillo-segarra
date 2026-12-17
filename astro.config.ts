import vercel from '@astrojs/vercel';
import { defineConfig, envField } from 'astro/config';

export default defineConfig({
  site: 'https://www.alexisreillo.dev',
  i18n: {
    defaultLocale: 'en',
    locales: ['en', 'es'],
  },
  // Every page is built ahead; only the chat's server (src/pages/api/chat.ts) runs on request, on Vercel
  adapter: vercel(),
  // What the chat's server needs from the environment (Vercel's project settings, or .env.local): secrets,
  // only ever on the server. Without the OpenAI key, or without Upstash in production, the chat says it
  // can't answer rather than failing the build
  env: {
    schema: {
      OPENAI_API_KEY: envField.string({ context: 'server', access: 'secret', optional: true }),
      /** The model that writes the answers: quick and cheap, for short answers from what's retrieved */
      OPENAI_MODEL: envField.string({ context: 'server', access: 'secret', default: 'gpt-6-luna' }),
      // Upstash Redis, for the limit on questions: the names Vercel's Upstash integration sets, or Upstash's own
      KV_REST_API_URL: envField.string({ context: 'server', access: 'secret', optional: true }),
      KV_REST_API_TOKEN: envField.string({ context: 'server', access: 'secret', optional: true }),
      UPSTASH_REDIS_REST_URL: envField.string({ context: 'server', access: 'secret', optional: true }),
      UPSTASH_REDIS_REST_TOKEN: envField.string({ context: 'server', access: 'secret', optional: true }),
    },
  },
});

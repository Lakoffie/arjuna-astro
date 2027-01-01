import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://arjunacoffee.biz.id',
  output: 'static',
  trailingSlash: 'always',
  integrations: [sitemap()],
});

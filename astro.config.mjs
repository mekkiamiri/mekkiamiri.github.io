import { defineConfig } from "astro/config";
import mdx from "@astrojs/mdx";
import sitemap from "@astrojs/sitemap";
import { satteri } from "@astrojs/markdown-satteri";
import { preuves } from "./src/plugins/preuves.mjs";

export default defineConfig({
  site: "https://mekkiamiri.github.io",
  trailingSlash: "always",
  redirects: {
    "/blog/tdd-serveur-mcp-description/": "/blog/testing-mcp-tool-descriptions/",
    "/a-propos/": "/about/",
  },
  integrations: [mdx(), sitemap()],
  markdown: {
    processor: satteri({ hastPlugins: [preuves] }),
    shikiConfig: {
      themes: { light: "github-light-high-contrast", dark: "github-dark-default" },
      defaultColor: false,
    },
  },
});

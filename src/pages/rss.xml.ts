import rss from "@astrojs/rss";
import type { APIContext } from "astro";
import { publishedPosts } from "../posts";
import { SITE } from "../site";

export async function GET(context: APIContext) {
  const posts = await publishedPosts();
  return rss({
    title: SITE.title,
    description: SITE.description,
    site: context.site!,
    trailingSlash: true,
    customData: `<language>${SITE.lang}</language>`,
    items: posts.map((post) => ({
      title: post.data.title,
      description: post.data.description,
      pubDate: post.data.date,
      link: new URL(`/blog/${post.id}/`, context.site).href,
      categories: post.data.tags,
    })),
  });
}

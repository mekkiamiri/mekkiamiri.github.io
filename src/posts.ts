import { getCollection, type CollectionEntry } from "astro:content";

export async function publishedPosts() {
  const posts = await getCollection("blog", ({ data }) => !data.draft);
  return posts.sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
}

export function formatDate(date: Date, lang = "fr") {
  return date.toLocaleDateString(lang === "en" ? "en-GB" : "fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function readingTime(post: CollectionEntry<"blog">) {
  const words = (post.body ?? "").split(/\s+/).filter(Boolean).length;
  const minutes = Math.max(1, Math.round(words / 220));
  return post.data.lang === "en" ? `${minutes} min read` : `${minutes} min de lecture`;
}

export function typo(text: string) {
  return text.replace(/ ([:;?!»])/g, "\u00a0$1").replace(/« /g, "«\u00a0").replace(/'/g, "’");
}

import type { MetadataRoute } from "next";
import { env } from "@/lib/env";
import { getPublicQuizSlugs } from "@/lib/queries/quizzes";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const quizzes = await getPublicQuizSlugs();

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${base}/`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${base}/quizzes`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.9,
    },
  ];

  // Draft and unlisted quizzes never enter the sitemap (SPEC §12.2 / §12.8).
  const quizRoutes: MetadataRoute.Sitemap = quizzes.map((quiz) => ({
    url: `${base}/quizzes/${quiz.slug}`,
    lastModified: new Date(quiz.updatedAt),
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  return [...staticRoutes, ...quizRoutes];
}
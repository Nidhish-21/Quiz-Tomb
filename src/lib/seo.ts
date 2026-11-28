import type { Metadata } from "next";
import type { Quiz } from "./types";

const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");

export const SITE_URL = siteUrl;
export const SITE_NAME_SEO = "Sportify Arena";
export const SITE_LANGUAGE = "en-IN";

export function absoluteUrl(path = "/"): string {
  if (!path.startsWith("/")) path = `/${path}`;
  return `${siteUrl}${path}`;
}

/** PT6M-style duration from total question seconds (SPEC §12.5). */
export function isoDuration(totalSeconds: number): string {
  const minutes = Math.max(1, Math.ceil(totalSeconds / 60));
  return `PT${minutes}M`;
}

export function quizMetadata(quiz: Quiz): Metadata {
  const url = absoluteUrl(`/quizzes/${quiz.slug}`);
  const indexable = quiz.visibility === "public";

  return {
    title: quiz.title,
    description: quiz.description || "A live multiplayer sports quiz on Sportify Arena.",
    alternates: { canonical: url },
    robots: indexable
      ? { index: true, follow: true }
      : { index: false, follow: true, nocache: true },
    openGraph: {
      type: "website",
      url,
      title: `${quiz.title} · Sportify Arena`,
      description: quiz.description || "A live multiplayer sports quiz.",
      siteName: SITE_NAME_SEO,
      images: [
        {
          url: `${url}/opengraph-image`,
          width: 1200,
          height: 630,
          alt: `${quiz.title} quiz card`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: quiz.title,
      description: quiz.description || "A live multiplayer sports quiz.",
    },
  };
}

export function quizJsonLd(
  quiz: Quiz,
  questionCount: number,
  totalSeconds: number,
): Record<string, unknown> {
  const url = absoluteUrl(`/quizzes/${quiz.slug}`);
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Quiz",
        name: quiz.title,
        description: quiz.description || "A live multiplayer sports quiz.",
        url,
        isAccessibleForFree: true,
        educationalLevel: "beginner",
        numberOfQuestions: questionCount,
        timeRequired: isoDuration(totalSeconds),
        inLanguage: SITE_LANGUAGE,
        about: { "@type": "Thing", name: categoryName(quiz.category) },
        publisher: {
          "@type": "Organization",
          name: "Sportify",
          url: siteUrl,
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: absoluteUrl("/") },
          { "@type": "ListItem", position: 2, name: "Quizzes", item: absoluteUrl("/quizzes") },
          { "@type": "ListItem", position: 3, name: quiz.title },
        ],
      },
    ],
  };
}

export function homeJsonLd(): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        name: SITE_NAME_SEO,
        url: siteUrl,
        inLanguage: SITE_LANGUAGE,
      },
      {
        "@type": "Organization",
        name: "Sportify",
        url: siteUrl,
        logo: `${siteUrl}/sportify-mark.svg`,
      },
    ],
  };
}

export function collectionJsonLd(quizzes: Quiz[]): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Live quizzes",
    url: absoluteUrl("/quizzes"),
    inLanguage: SITE_LANGUAGE,
    mainEntity: {
      "@type": "ItemList",
      itemListElement: quizzes.map((quiz, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: quiz.title,
        url: absoluteUrl(`/quizzes/${quiz.slug}`),
      })),
    },
  };
}

export function categoryName(category: string): string {
  switch (category) {
    case "kabaddi":
      return "Kabaddi";
    case "cricket":
      return "Cricket";
    case "football":
      return "Football";
    case "athletics":
      return "Athletics";
    case "fun_trivia":
      return "Fun Trivia";
    default:
      return "Sport";
  }
}
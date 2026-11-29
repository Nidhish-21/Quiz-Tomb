import { ImageResponse } from "next/og";
import { getQuizBySlugIncludingUnlisted } from "@/lib/queries/quizzes";
import { CATEGORY_LABELS } from "@/lib/constants";
import type { CoverTheme } from "@/lib/types";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Quiz Tomb quiz";

const GRADIENTS: Record<CoverTheme, string> = {
  court_green: "linear-gradient(135deg, #0c1f17 0%, #17482f 52%, #3f8a4f 100%)",
  stadium_night: "linear-gradient(135deg, #07120d 0%, #123026 48%, #1f5570 100%)",
  saffron_flare: "linear-gradient(135deg, #2a1206 0%, #8a3a12 55%, #ff8a3d 100%)",
  ocean_blue: "linear-gradient(135deg, #04141d 0%, #0e4a63 55%, #2b93b8 100%)",
  midnight_purple: "linear-gradient(135deg, #0d0718 0%, #3b1d63 58%, #7c4fc4 100%)",
  sunset_orange: "linear-gradient(135deg, #1d0a05 0%, #7a2b12 55%, #e0662f 100%)",
};

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const quiz = await getQuizBySlugIncludingUnlisted(slug);

  const title = quiz?.title ?? "Live quiz";
  const category = quiz ? CATEGORY_LABELS[quiz.category] : "Quiz Tomb";
  const gradient = quiz ? GRADIENTS[quiz.coverTheme] : GRADIENTS.court_green;
  const subtitle =
    quiz && quiz.description
      ? quiz.description.slice(0, 140)
      : "Live multiplayer quizzes on Quiz Tomb.";

  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px",
          backgroundImage: gradient,
          color: "#ffffff",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              background: "#0c1f17",
              border: "3px solid #b6f36a",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <div
              style={{
                width: 15,
                height: 15,
                borderRadius: 999,
                border: "3px solid #b6f36a",
              }}
            />
          </div>
          <div style={{ fontSize: 26, fontWeight: 700 }}>{category}</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ fontSize: 74, fontWeight: 800, lineHeight: 1.03, letterSpacing: -2 }}>
            {title}
          </div>
          <div style={{ fontSize: 30, color: "rgba(255,255,255,0.85)", maxWidth: 900 }}>{subtitle}</div>
        </div>

        <div style={{ display: "flex", gap: 14, fontSize: 24, color: "rgba(255,255,255,0.8)" }}>
          <span>{quiz?.questionCount ?? 0} questions</span>
          <span>·</span>
          <span>Quiz Tomb</span>
        </div>
      </div>
    ),
    { ...size },
  );
}
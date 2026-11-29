import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Quiz Tomb — live multiplayer quiz nights";

/** Site-wide OG fallback for `/`, `/quizzes` and `/play` (SPEC §12.6). */
export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px",
          background:
            "radial-gradient(120% 120% at 12% 0%, rgba(217,70,239,0.28), transparent 55%), radial-gradient(120% 120% at 92% 8%, rgba(139,92,246,0.26), transparent 58%), #070314",
          color: "#f8fafc",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div
            style={{
              width: 52,
              height: 52,
              borderRadius: 26,
              background: "#0e0a24",
              border: "3px solid #a5b4fc",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <div
              style={{
                width: 18,
                height: 18,
                borderRadius: 999,
                border: "3px solid #a5b4fc",
              }}
            />
          </div>
          <div style={{ fontSize: 30, fontWeight: 700, letterSpacing: -0.5 }}>Quiz Tomb</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ fontSize: 80, fontWeight: 800, lineHeight: 1.02, letterSpacing: -2 }}>
            The tomb is open.
          </div>
          <div style={{ fontSize: 34, color: "#94a3b8", maxWidth: 880 }}>
            Live multiplayer quizzes. One link joins every device in the room.
          </div>
        </div>

        <div style={{ display: "flex", gap: 16, fontSize: 26, color: "#94a3b8" }}>
          <span>Kabaddi</span>
          <span>·</span>
          <span>Cricket</span>
          <span>·</span>
          <span>Football</span>
          <span>·</span>
          <span>Athletics</span>
          <span>·</span>
          <span>Fun Trivia</span>
        </div>
      </div>
    ),
    { ...size },
  );
}
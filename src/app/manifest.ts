import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Sportify Arena",
    short_name: "Arena",
    description: "Live multiplayer sports quizzes.",
    start_url: "/",
    display: "standalone",
    background_color: "#07120d",
    theme_color: "#07120d",
    icons: [{ src: "/favicon.ico", sizes: "any", type: "image/x-icon" }],
  };
}
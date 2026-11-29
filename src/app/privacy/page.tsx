import type { Metadata } from "next";
import {
  LegalContactLink,
  LegalList,
  LegalPage,
  LegalSection,
} from "@/components/layout/legal-page";

const UPDATED = "29 November 2026";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "How Quiz Tomb uses the data from your Google sign-in — your name, email, avatar, quiz scores and room participation — and how to reach us about it.",
  alternates: { canonical: "/privacy" },
  openGraph: {
    type: "website",
    url: "/privacy",
    title: "Privacy Policy · Quiz Tomb",
    description:
      "What Quiz Tomb collects through Google sign-in, how it is used, and how to contact us about your data.",
  },
};

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      intro="Quiz Tomb runs live multiplayer quiz rooms. This page explains what we collect when you sign in with Google, what the app stores while you play, and how to reach us about any of it. It is written to be read, not to be skipped."
      updated={UPDATED}
    >
      <LegalSection title="Who we are">
        <p>
          Quiz Tomb is a live quiz platform: a host opens a room, shares one link, and players join
          and compete on a live leaderboard. Questions about this policy or your data can go to{" "}
          <LegalContactLink>nidhishmaurya2@gmail.com</LegalContactLink> at any time.
        </p>
      </LegalSection>

      <LegalSection title="What we collect">
        <p>
          Signing in with Google is the only way to use Quiz Tomb — hosts and players alike. When you
          sign in, Google shares your basic profile with us:
        </p>
        <LegalList
          items={[
            <>
              <strong className="font-semibold text-mist-100">Your name</strong> — used to seed the
              display name you play under. You can edit it before joining a room.
            </>,
            <>
              <strong className="font-semibold text-mist-100">Your email address</strong> — your
              account identifier, used to sign you in and to keep one Google account mapped to one
              player seat per room.
            </>,
            <>
              <strong className="font-semibold text-mist-100">Your avatar</strong> — your Google
              profile picture, shown next to your name where the product surface allows it.
            </>,
          ]}
        />
        <p>
          We never see your Google password, and we do not ask for access to anything else in your
          Google account. Google is used strictly for authentication.
        </p>
        <p>The app also records what happens while you play:</p>
        <LegalList
          items={[
            <>
              <strong className="font-semibold text-mist-100">Quiz scores</strong> — the points you
              earn per question, your streaks, and your position on the leaderboard.
            </>,
            <>
              <strong className="font-semibold text-mist-100">Room participation</strong> — which
              rooms you joined, when you joined, your answer choices, and how quickly you answered.
            </>,
            <>
              <strong className="font-semibold text-mist-100">Host content</strong> — quizzes and
              questions you create, so you can edit and re-run them.
            </>,
          ]}
        />
      </LegalSection>

      <LegalSection title="How we use your information">
        <LegalList
          items={[
            "To sign you in and keep you signed in across a quiz session.",
            "To give you a seat in a room and to show your name on the roster and leaderboard.",
            "To score answers, keep the game fair, and produce the final podium.",
            "To keep the service secure — for example, preventing one account from holding two seats in the same room.",
            "To answer your questions and support requests.",
          ]}
        />
        <p>
          We do not sell your personal information, and we do not use it for advertising or
          profiling.
        </p>
      </LegalSection>

      <LegalSection title="Where your data is stored">
        <p>
          Quiz Tomb stores its data in Supabase — a hosted Postgres database with realtime
          messaging. Your data stays inside that project, and access is limited to the service
          itself. We do not run our own analytics trackers or third-party advertising scripts on
          these pages.
        </p>
      </LegalSection>

      <LegalSection title="Cookies and local storage">
        <p>
          A sign-in session cookie keeps you authenticated while you move between rooms and the
          host dashboard. While a room is live, a short-lived room session token is kept in your
          browser&apos;s local storage so a refresh or a dropped connection returns you to your
          seat instead of the join screen.
        </p>
      </LegalSection>

      <LegalSection title="How long we keep it">
        <p>
          A room expires six hours after it is created, and expired rooms are purged on a schedule.
          Scores, answers and participation records live with their room: once the room is gone,
          that record is gone with it. Your account (name, email, avatar) remains until you ask us
          to delete it.
        </p>
        <p>
          To request deletion of your account and its data, email{" "}
          <LegalContactLink>nidhishmaurya2@gmail.com</LegalContactLink> and we will action it.
        </p>
      </LegalSection>

      <LegalSection title="What we share">
        <p>
          We share data only with the providers needed to run the service — Google, for sign-in,
          and Supabase, for hosting — or where we are legally required to. We do not sell or rent
          your information to anyone.
        </p>
      </LegalSection>

      <LegalSection title="Children">
        <p>
          Quiz Tomb is not directed to children under 13. If you believe a child has signed up,
          contact us and we will remove the account.
        </p>
      </LegalSection>

      <LegalSection title="Your choices">
        <LegalList
          items={[
            "Ask what data we hold about you.",
            "Ask us to correct anything that is wrong.",
            "Ask us to delete your account and its data.",
          ]}
        />
        <p>
          Email <LegalContactLink>nidhishmaurya2@gmail.com</LegalContactLink> for any of the above.
        </p>
      </LegalSection>

      <LegalSection title="Changes to this policy">
        <p>
          If this policy changes, the new version is posted on this page with a fresh
          &ldquo;last updated&rdquo; date. Material changes will also be surfaced in the app.
        </p>
      </LegalSection>

      <LegalSection title="Contact">
        <p>
          One inbox for everything: <LegalContactLink>nidhishmaurya2@gmail.com</LegalContactLink>.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
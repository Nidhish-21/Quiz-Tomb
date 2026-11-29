import type { Metadata } from "next";
import Link from "next/link";
import {
  LegalContactLink,
  LegalList,
  LegalPage,
  LegalSection,
} from "@/components/layout/legal-page";

const UPDATED = "29 November 2026";

export const metadata: Metadata = {
  title: "Terms of Service",
  description:
    "The rules for using Quiz Tomb: Google sign-in accounts, acceptable use, fair play, host responsibilities and how to reach us.",
  alternates: { canonical: "/terms" },
  openGraph: {
    type: "website",
    url: "/terms",
    title: "Terms of Service · Quiz Tomb",
    description:
      "Acceptable use, fair play and host responsibilities for Quiz Tomb's live quiz rooms.",
  },
};

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of Service"
      intro="These terms cover your account, how the product may be used, and what hosts and players are responsible for. Using Quiz Tomb means accepting them."
      updated={UPDATED}
    >
      <LegalSection title="Accepting these terms">
        <p>
          By signing in to or otherwise using Quiz Tomb — hosting, playing, or browsing — you agree
          to these terms and to our{" "}
          <Link href="/privacy" className="text-lime-400 hover:underline">
            Privacy Policy
          </Link>
          . If you do not agree, do not use the service.
        </p>
      </LegalSection>

      <LegalSection title="Your account">
        <LegalList
          items={[
            "Sign-in is through Google. One account per person: do not create multiple accounts to gain extra seats, scores or advantages.",
            "Keep your Google account secure — activity under your account is your responsibility.",
            "Use a display name you are comfortable being seen under. Do not impersonate another person, a host, or Quiz Tomb itself.",
            "You must be old enough to form a binding contract where you live (and at least 13).",
          ]}
        />
      </LegalSection>

      <LegalSection title="Acceptable use">
        <p>Quiz Tomb is for playing and running quizzes. When using it, you agree not to:</p>
        <LegalList
          items={[
            <>
              <strong className="font-semibold text-mist-100">Harass or abuse anyone.</strong> No
              hate speech, threats, slurs, sexual content, or harassment in display names, quiz
              content, or any other input.
            </>,
            <>
              <strong className="font-semibold text-mist-100">Cheat or automate play.</strong> No
              bots, scripts, macros or automated answering; no answering through another person or
              tool; no exploiting a bug, race condition or timing flaw for points.
            </>,
            <>
              <strong className="font-semibold text-mist-100">Break into anything.</strong> No
              unauthorised access to other accounts, rooms or data, no probing or scanning the
              service, and no circumvention of its security.
            </>,
            <>
              <strong className="font-semibold text-mist-100">Disrupt rooms.</strong> No spamming,
              flooding rosters, spoofing other players, or otherwise degrading the experience for
              the people in a room.
            </>,
            <>
              <strong className="font-semibold text-mist-100">Scrape or collect data.</strong> No
              automated collection of room rosters, scores or quiz content at scale.
            </>,
            <>
              <strong className="font-semibold text-mist-100">Break the law.</strong> No unlawful,
              infringing, deceptive or fraudulent use of the service.
            </>,
          ]}
        />
      </LegalSection>

      <LegalSection title="Hosts and quiz content">
        <p>
          Hosts create and run quizzes and rooms. When you host, you are responsible for the content
          you publish:
        </p>
        <LegalList
          items={[
            "Only publish content you own or have the rights to use.",
            "Keep quiz content appropriate for the audience you invite.",
            "You keep ownership of the quizzes and questions you create. By publishing one, you give Quiz Tomb permission to store, display and run it for players in your rooms.",
            "Do not publish content that infringes copyright, is unlawful, or violates the acceptable use rules above.",
          ]}
        />
      </LegalSection>

      <LegalSection title="Players and fair play">
        <p>
          Answer questions yourself, within the timer, using a single account. Scores and ranks are
          computed on the server and are final for a room. Points have no cash value and do not
          entitle you to any prize, payment or reward.
        </p>
      </LegalSection>

      <LegalSection title="Availability">
        <p>
          Quiz Tomb is provided as-is. Features may change, and rooms, quizzes or the service itself
          may be paused, interrupted or discontinued — including during maintenance or an outage —
          without prior notice.
        </p>
      </LegalSection>

      <LegalSection title="Suspension and termination">
        <p>
          We may suspend or terminate access to accounts or rooms that break these terms, and we may
          remove content that violates them. Where it is reasonable to do so, we will tell you why.
        </p>
      </LegalSection>

      <LegalSection title="Disclaimers and liability">
        <p>
          The service is provided without warranties of any kind. To the maximum extent permitted by
          law, Quiz Tomb is not liable for lost points, lost rooms, lost data, or any indirect or
          consequential loss arising from your use of the service.
        </p>
      </LegalSection>

      <LegalSection title="Changes to these terms">
        <p>
          Updated terms are posted on this page with a fresh &ldquo;last updated&rdquo; date.
          Continuing to use Quiz Tomb after a change means you accept the new terms.
        </p>
      </LegalSection>

      <LegalSection title="Contact">
        <p>
          Questions, reports or takedown requests: <LegalContactLink>nidhishmaurya2@gmail.com</LegalContactLink>.
          See also our{" "}
          <Link href="/privacy" className="text-lime-400 hover:underline">
            Privacy Policy
          </Link>
          .
        </p>
      </LegalSection>
    </LegalPage>
  );
}
import { notFound, redirect } from "next/navigation";
import { getHostIdentity } from "@/lib/auth";
import { isQuizOwnedBy } from "@/lib/ownership";
import { getQuestionsForQuiz, getQuizById } from "@/lib/queries/quizzes";
import { QuizForm } from "@/components/builder/quiz-form";

export const dynamic = "force-dynamic";

export default async function EditQuizPage({
  params,
}: {
  params: Promise<{ quizId: string }>;
}) {
  // Server-side identity re-check (M-3): the proxy is the first gate, this page
  // must never depend on it alone.
  const host = await getHostIdentity();
  if (!host) redirect("/host/login?error=auth_required");

  const { quizId } = await params;
  const [quiz, questions] = await Promise.all([
    getQuizById(quizId),
    getQuestionsForQuiz(quizId),
  ]);
  if (!quiz) notFound();

  // Ownership gate (H-2): a host never even opens another host's quiz.
  if (!(await isQuizOwnedBy(quizId, host.id))) notFound();

  return <QuizForm mode="edit" quiz={quiz} initialQuestions={questions} />;
}
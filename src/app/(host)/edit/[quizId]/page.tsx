import { notFound } from "next/navigation";
import { getQuestionsForQuiz, getQuizById } from "@/lib/queries/quizzes";
import { QuizForm } from "@/components/builder/quiz-form";

export const dynamic = "force-dynamic";

export default async function EditQuizPage({
  params,
}: {
  params: Promise<{ quizId: string }>;
}) {
  const { quizId } = await params;
  const [quiz, questions] = await Promise.all([
    getQuizById(quizId),
    getQuestionsForQuiz(quizId),
  ]);
  if (!quiz) notFound();

  return <QuizForm mode="edit" quiz={quiz} initialQuestions={questions} />;
}
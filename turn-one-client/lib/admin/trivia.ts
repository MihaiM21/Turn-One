/** Trivia questions: the list, and one as a form. */

import { request } from "@/lib/simracing/api";

import { sendJson, wholeNumber } from "./words";

export const CATEGORIES = ["History", "Rules", "Drivers", "Teams", "Tracks", "Technology", "Records"];
export const DIFFICULTIES = ["Easy", "Medium", "Hard"];
export const ANSWERS = ["A", "B", "C", "D"] as const;
export type Answer = (typeof ANSWERS)[number];

export interface Question {
  id: string;
  question: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctAnswer: string;
  category: string;
  difficulty: string;
  coinsReward: number;
  experienceReward: number;
}

export interface QuestionForm {
  question: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctAnswer: string;
  category: string;
  difficulty: string;
  coinsReward: string;
  experienceReward: string;
}

export const NEW_QUESTION: QuestionForm = {
  question: "",
  optionA: "",
  optionB: "",
  optionC: "",
  optionD: "",
  correctAnswer: "A",
  category: "History",
  difficulty: "Medium",
  coinsReward: "50",
  experienceReward: "25",
};

export const formOf = (q: Question): QuestionForm => ({
  question: q.question,
  optionA: q.optionA,
  optionB: q.optionB,
  optionC: q.optionC,
  optionD: q.optionD,
  correctAnswer: q.correctAnswer,
  category: q.category,
  difficulty: q.difficulty,
  coinsReward: String(q.coinsReward),
  experienceReward: String(q.experienceReward),
});

/** What is wrong, or the question as the server takes it. */
export function checkQuestion(form: QuestionForm): { problem: string } | { question: Omit<Question, "id"> } {
  if ([form.question, form.optionA, form.optionB, form.optionC, form.optionD].some((text) => !text.trim())) return { problem: "Fill in the question and all four answers." };
  const coinsReward = wholeNumber(form.coinsReward);
  const experienceReward = wholeNumber(form.experienceReward);
  if (coinsReward === null || experienceReward === null) return { problem: "Coins and XP are whole numbers, zero or more." };
  return { question: { ...form, coinsReward, experienceReward } };
}

export interface QuestionFilters {
  search: string;
  category: string;
  difficulty: string;
}

export function findQuestions(questions: Question[], { search, category, difficulty }: QuestionFilters): Question[] {
  const wanted = search.trim().toLowerCase();
  return questions.filter(
    (q) => (!category || q.category === category) && (!difficulty || q.difficulty === difficulty) && (!wanted || q.question.toLowerCase().includes(wanted) || q.category.toLowerCase().includes(wanted)),
  );
}

export const rewardTotals = (questions: Question[]) => ({
  coins: questions.reduce((sum, q) => sum + q.coinsReward, 0),
  experience: questions.reduce((sum, q) => sum + q.experienceReward, 0),
});

interface Envelope<T> {
  success: boolean;
  data: T;
  message?: string;
}

export const getQuestions = async () => (await request<Envelope<Question[]>>("/api/Trivia/all")).data;
export const createQuestion = async (question: Omit<Question, "id">) => (await request<Envelope<Question>>("/api/Trivia", sendJson("POST", question))).data;
export const updateQuestion = (id: string, question: Omit<Question, "id">) => request<Envelope<Question>>(`/api/Trivia/${id}`, sendJson("PUT", { ...question, id }));
export const deleteQuestion = (id: string) => request<unknown>(`/api/Trivia/${id}`, { method: "DELETE" });

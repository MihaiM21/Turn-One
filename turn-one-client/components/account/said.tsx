import { cn } from "@/lib/utils";

export interface Answer {
  isProblem: boolean;
  text: string;
}

/** What came of the last thing done, said in place. */
export function Said({ answer, className }: { answer: Answer | null; className?: string }) {
  if (!answer) return null;
  return (
    <p role={answer.isProblem ? "alert" : "status"} className={cn("text-pretty leading-snug", answer.isProblem ? "text-lost" : "text-ink", className)}>
      {answer.text}
    </p>
  );
}

"use client";

import { buttonClass } from "@/components/workbench/button";
import { Choice, Choices } from "@/components/workbench/choices";
import { DataTable, type Column } from "@/components/workbench/data-table";
import { Panel, PanelNote, toolClass } from "@/components/workbench/panel";
import { Select } from "@/components/workbench/select";
import type { useAnswer } from "@/hooks/use-answer";
import { useIsWide } from "@/hooks/use-is-wide";
import { count } from "@/lib/admin/laps";
import { CATEGORIES, DIFFICULTIES, findQuestions, rewardTotals, type Question, type QuestionFilters } from "@/lib/admin/trivia";
import { groupThousands } from "@/lib/lap/format";
import { cn } from "@/lib/utils";
import { ADMIN_TRIVIA_PANELS } from "@/lib/workbench/levels";

import { LoadProblem, Search } from "../panel/parts";

const COLUMNS: Column<Question>[] = [
  { title: "Question", isName: true, value: (q) => q.question, cell: (q) => <span className="inline-block max-w-[24ch] truncate text-left align-middle font-semibold @[640px]:max-w-[46ch] @[900px]:max-w-[64ch]">{q.question}</span> },
  { title: "Category", isName: true, value: (q) => q.category, cell: (q) => q.category, className: "hidden w-full @[520px]:table-cell" },
  { title: "Difficulty", isName: true, value: (q) => DIFFICULTIES.indexOf(q.difficulty), cell: (q) => q.difficulty, className: "hidden @[420px]:table-cell" },
  { title: "Coins", value: (q) => q.coinsReward, cell: (q) => groupThousands(q.coinsReward), className: "hidden @[600px]:table-cell" },
  { title: "XP", value: (q) => q.experienceReward, cell: (q) => groupThousands(q.experienceReward), className: "hidden @[600px]:table-cell" },
];

interface QuestionsPanelProps {
  questions: ReturnType<typeof useAnswer<Question[]>>;
  filters: QuestionFilters;
  write: (changes: Record<string, string | null>) => void;
  picked: string | null;
  onPick: (id: string) => void;
}

export function QuestionsPanel({ questions, filters, write, picked, onPick }: QuestionsPanelProps) {
  const isWide = useIsWide();
  const all = questions.data;
  const found = all ? findQuestions(all, filters) : [];
  const totals = rewardTotals(all ?? []);
  const controls = (
    <>
      <Select label="Category" hideLabel compact value={filters.category} options={[{ value: "", label: "All categories" }, ...CATEGORIES.map((c) => ({ value: c, label: c }))]} onChange={(category) => write({ category })} />
      <Search label="Find a question" placeholder="Question or category" value={filters.search} onSearch={(search) => write({ search })} />
      <button type="button" onClick={() => onPick("new")} className={cn(toolClass, "bg-panel-raised text-ink")}>
        New question
      </button>
    </>
  );
  return (
    <Panel title={ADMIN_TRIVIA_PANELS.questions} className="flex-1" tools={isWide ? controls : undefined}>
      {isWide ? null : <div className="flex flex-wrap gap-1.5 px-edge pb-2">{controls}</div>}
      <LoadProblem error={questions.error} otherwise="The questions didn’t load." onRetry={questions.reload} />
      {!all ? (
        questions.error ? null : <PanelNote>Loading questions…</PanelNote>
      ) : !all.length ? (
        <PanelNote>There is no question yet.</PanelNote>
      ) : (
        <>
          <p className="px-edge pb-2 text-[1.07em] leading-snug text-ink">
            {count(all.length, "question")}, worth {count(totals.coins, "coin")} and {groupThousands(totals.experience)} XP in all.
          </p>
          <Choices label="How hard">
            <Choice isOn={!filters.difficulty} onClick={() => write({ difficulty: null })} name="All" number={all.length} />
            {DIFFICULTIES.map((d) => (
              <Choice key={d} isOn={filters.difficulty === d} onClick={() => write({ difficulty: d })} name={d} number={all.filter((q) => q.difficulty === d).length} />
            ))}
          </Choices>
          {found.length ? (
            <DataTable columns={COLUMNS} rows={found} rowKey={(q) => q.id} isPicked={(q) => q.id === picked} onPick={(q) => onPick(q.id)} pickLabel={(q) => `Change: ${q.question}`} />
          ) : (
            <div className="px-edge pb-3">
              <p className="text-ink-mid">No question matches this.</p>
              <button type="button" onClick={() => write({ search: null, category: null, difficulty: null })} className={cn(buttonClass, "mt-2")}>
                Show all questions
              </button>
            </div>
          )}
        </>
      )}
    </Panel>
  );
}

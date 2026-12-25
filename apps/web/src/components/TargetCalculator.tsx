"use client";

import { useState } from "react";
import { calculateTargetState } from "@/utils/calculators";
import { cn } from "@/utils/cn";

export function TargetCalculator() {
  const [firstInningsScore, setFirstInningsScore] = useState(15);
  const [currentChasingScore, setCurrentChasingScore] = useState(8);
  const [ballsCompleted, setBallsCompleted] = useState(3);
  const [wicketsLost, setWicketsLost] = useState(0);

  const result = calculateTargetState({
    firstInningsScore,
    currentChasingScore,
    ballsCompleted,
    wicketsLost,
  });

  return (
    <div className="border border-[#D6D2C5] bg-[#FCFAF4] p-4 sm:p-5 space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <NumberField
          id="tc-first"
          label="1st Innings Score"
          value={firstInningsScore}
          min={0}
          max={36}
          onChange={setFirstInningsScore}
        />
        <NumberField
          id="tc-chasing"
          label="Chasing Score"
          value={currentChasingScore}
          min={0}
          max={36}
          onChange={setCurrentChasingScore}
        />
        <NumberField
          id="tc-balls"
          label="Balls Bowled"
          value={ballsCompleted}
          min={0}
          max={6}
          onChange={setBallsCompleted}
        />
        <NumberField
          id="tc-wickets"
          label="Wickets Lost"
          value={wicketsLost}
          min={0}
          max={2}
          onChange={setWicketsLost}
        />
      </div>

      {!result.valid ? (
        <p role="alert" className="border-t border-[#D6D2C5] pt-3 text-xs font-medium text-[#AB422B]">
          {result.error}
        </p>
      ) : (
        <div className="border-t border-[#D6D2C5] pt-3 space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#65685F]">
              Match Status
            </span>
            <span
              className={cn(
                "text-sm font-semibold",
                result.status === "won"
                  ? "text-[#185440]"
                  : result.status === "lost"
                    ? "text-[#AB422B]"
                    : "text-[#20251F]",
              )}
            >
              {result.statusLabel}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <Metric label="Target" value={String(result.target)} />
            <Metric label="Required" value={`${result.requiredRuns} runs`} />
            <Metric
              label="Remaining"
              value={`${result.remainingBalls}b · ${result.remainingWickets}w`}
            />
            <Metric label="Max Score" value={String(result.maxAchievableScore)} />
            <Metric
              label="Req. Rate"
              value={result.requiredRunRate !== null ? `${result.requiredRunRate}` : "—"}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function NumberField({
  id,
  label,
  value,
  min,
  max,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (val: number) => void;
}) {
  return (
    <div>
      <label
        htmlFor={id}
        className="block text-[11px] font-semibold uppercase tracking-wider text-[#65685F]"
      >
        {label}
      </label>
      <input
        id={id}
        type="number"
        min={min}
        max={max}
        value={Number.isNaN(value) ? 0 : value}
        onChange={(e) => {
          const parsed = Number.parseInt(e.target.value, 10);
          onChange(Number.isNaN(parsed) ? 0 : parsed);
        }}
        className="mt-1.5 w-full border border-[#D6D2C5] bg-[#F5F2E9] px-2.5 py-1.5 text-sm font-medium text-[#20251F] tabular-nums focus:border-[#185440] focus:outline-none"
      />
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[11px] uppercase tracking-wider text-[#65685F]">{label}</div>
      <div className="mt-0.5 text-sm font-semibold text-[#20251F] tabular-nums">{value}</div>
    </div>
  );
}

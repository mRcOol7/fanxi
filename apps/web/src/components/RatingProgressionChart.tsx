"use client";

import type { RatingProgressionPoint } from "@fanxi/shared";

interface RatingProgressionChartProps {
  points: RatingProgressionPoint[];
  category: string;
}

export function RatingProgressionChart({
  points,
  category,
}: RatingProgressionChartProps) {
  if (points.length === 0) {
    return (
      <div className="py-6 text-center text-xs text-[#65685F]">
        No ranked matches played in {category} yet. Play a ranked match to start tracking rating progression.
      </div>
    );
  }

  const width = 640;
  const height = 180;
  const padLeft = 44;
  const padRight = 18;
  const padTop = 16;
  const padBottom = 26;

  // Include initial pre-match rating of the first visible point
  const series = [
    { label: "Start", rating: points[0]!.oldRating },
    ...points.map((p) => ({ label: `#${p.index}`, rating: p.newRating })),
  ];

  const ratings = series.map((s) => s.rating);
  const rawMin = Math.min(...ratings);
  const rawMax = Math.max(...ratings);
  const span = Math.max(20, rawMax - rawMin);
  const minVal = Math.floor((rawMin - span * 0.15) / 10) * 10;
  const maxVal = Math.ceil((rawMax + span * 0.15) / 10) * 10;
  const range = Math.max(10, maxVal - minVal);

  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const coords = series.map((s, idx) => {
    const x =
      series.length === 1
        ? padLeft + innerW / 2
        : padLeft + (idx / (series.length - 1)) * innerW;
    const y = padTop + ((maxVal - s.rating) / range) * innerH;
    return { x, y, rating: s.rating, label: s.label };
  });

  const pathD = coords
    .map((c, idx) => `${idx === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(" ");

  const yTicks = [minVal, Math.round((minVal + maxVal) / 2), maxVal];

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full min-w-[320px] h-auto"
        role="img"
        aria-label={`${category} rating progression chart`}
      >
        {yTicks.map((tick) => {
          const y = padTop + ((maxVal - tick) / range) * innerH;
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="#D6D2C5"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
              <text
                x={padLeft - 6}
                y={y + 3}
                textAnchor="end"
                fontSize="10"
                fill="#65685F"
              >
                {tick}
              </text>
            </g>
          );
        })}

        <path
          d={pathD}
          fill="none"
          stroke="#185440"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {coords.map((c, idx) => (
          <circle
            key={`${c.label}-${idx}`}
            cx={c.x}
            cy={c.y}
            r={idx === coords.length - 1 ? 3.5 : 2.5}
            fill={idx === coords.length - 1 ? "#185440" : "#FCFAF4"}
            stroke="#185440"
            strokeWidth="1.5"
          >
            <title>{`${c.label}: ${c.rating}`}</title>
          </circle>
        ))}

        <text
          x={padLeft}
          y={height - 6}
          textAnchor="start"
          fontSize="10"
          fill="#65685F"
        >
          {series[0]!.label} ({series[0]!.rating})
        </text>
        <text
          x={width - padRight}
          y={height - 6}
          textAnchor="end"
          fontSize="10"
          fill="#20251F"
          fontWeight="600"
        >
          Latest ({series[series.length - 1]!.rating})
        </text>
      </svg>
    </div>
  );
}

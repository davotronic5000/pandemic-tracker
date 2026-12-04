"use client";

import { CityProbability, CityColor } from "../lib/types";
import { COLOR_CONFIG, COLOR_ORDER } from "../lib/constants";
import { CityRow } from "./CityRow";

interface CityListProps {
  probabilities: CityProbability[];
}

export function CityList({ probabilities }: CityListProps) {
  const hollowMen = probabilities.find((p) => p.isHollowMen);
  const regularCities = probabilities.filter((p) => !p.isHollowMen);

  const sectionCount = probabilities.reduce(
    (max, p) =>
      p.cardsBySection.reduce(
        (m, s) => Math.max(m, s.sectionIndex + 1),
        max
      ),
    0
  );

  // Cities keep the order from the campaign configuration (not sorted by
  // probability) so rows don't reshuffle as probabilities update mid-game.
  const grouped = COLOR_ORDER.reduce(
    (acc, color) => {
      const cities = regularCities.filter((p) => p.color === color);
      if (cities.length > 0) acc[color] = cities;
      return acc;
    },
    {} as Record<CityColor, CityProbability[]>
  );

  return (
    <div className="flex flex-col gap-4 p-4 overflow-y-auto">
      <div className="flex items-center justify-between px-3 border-l-4 border-transparent">
        <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide">
          City
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          {Array.from({ length: sectionCount }, (_, i) => (
            <span
              key={i}
              className="inline-flex items-center justify-center h-6 w-12 text-[10px] font-semibold text-gray-400 uppercase tracking-wide text-center"
              title={`Cards known to be in deck section ${i + 1} (a shuffled block of the deck; section 1 is drawn first)`}
            >
              Sect {i + 1}
            </span>
          ))}
          <span
            className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide w-10 text-right"
            title="Cards left in the deck, out of total copies currently in play"
          >
            In deck
          </span>
          <span
            className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide w-14 text-right"
            title="Chance this city is infected by the next infection draw"
          >
            Chance
          </span>
        </div>
      </div>

      {hollowMen && (
        <div>
          <h3 className="text-sm font-semibold uppercase tracking-wide mb-2 text-violet-700">
            Hollow Men Gather
          </h3>
          <div
            className={`flex items-center justify-between px-3 py-2 min-h-12 border-l-4 border-violet-500 bg-violet-100 rounded-r-lg mb-1`}
          >
            <span className="font-medium text-violet-800 truncate">
              {hollowMen.name}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              {Array.from({ length: sectionCount }, (_, i) => {
                const s = hollowMen.cardsBySection.find(
                  (s) => s.sectionIndex === i
                );
                return (
                  <span
                    key={i}
                    className={`inline-flex items-center justify-center h-6 w-12 rounded-full text-xs font-bold gap-0.5 ${
                      s
                        ? "bg-white/70 text-gray-700 border border-gray-300"
                        : "invisible"
                    }`}
                    title={s ? `${s.count} card(s) in section ${i + 1}` : undefined}
                  >
                    {s && (
                      <>
                        <span className="text-gray-400">S{i + 1}</span>
                        <span>×{s.count}</span>
                      </>
                    )}
                  </span>
                );
              })}
              <span className="text-sm text-gray-600 w-10 text-right">
                {hollowMen.totalCardsInDeck}/{hollowMen.totalCopies}
              </span>
              <span className="text-sm font-bold w-14 text-right text-violet-700">
                {(hollowMen.probability * 100).toFixed(1)}%
              </span>
            </div>
          </div>
        </div>
      )}

      {COLOR_ORDER.filter((c) => grouped[c]).map((color) => {
        const config = COLOR_CONFIG[color];
        const cities = grouped[color];

        return (
          <div key={color}>
            <h3
              className={`text-sm font-semibold uppercase tracking-wide mb-2 ${config.text}`}
            >
              {config.label}
            </h3>
            <div className="flex flex-col">
              {cities.map((city) => (
                <CityRow key={city.cityId} city={city} sectionCount={sectionCount} />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

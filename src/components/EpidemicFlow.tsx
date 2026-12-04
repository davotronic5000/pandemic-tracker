"use client";

import { useState } from "react";
import { GameState, CityColor } from "../lib/types";
import { getBottomSectionCitiesExcluding, getEffectiveCities } from "../lib/deck";
import { COLOR_CONFIG, COLOR_ORDER, HOLLOW_MEN_ID } from "../lib/constants";
import { CampaignConfig } from "../lib/types";

interface EpidemicFlowProps {
  gameState: GameState;
  campaignConfig: CampaignConfig;
  onEpidemic: (
    bottomCardCityId: string,
    cardsToRemove?: string[],
    forsakenBottomCityIds?: string[],
    hollowMenBottomDrawCount?: number
  ) => void;
  onClose: () => void;
}

interface CascadeEntry {
  cityId: string;
  kind: "forsaken" | "hollow-men";
}

export function EpidemicFlow({
  gameState,
  campaignConfig,
  onEpidemic,
  onClose,
}: EpidemicFlowProps) {
  const [step, setStep] = useState<"select" | "review">("select");
  const [selectedCity, setSelectedCity] = useState<string | null>(null);
  const [removedIndices, setRemovedIndices] = useState<Set<number>>(
    new Set()
  );
  const [cascade, setCascade] = useState<CascadeEntry[]>([]);

  const effectiveCities = getEffectiveCities(campaignConfig);
  const cityLookup = Object.fromEntries(
    effectiveCities.map((c) => [c.id, c])
  );

  const cascadeCityIds = cascade.map((c) => c.cityId);
  const forsakenBottomCityIds = cascade
    .filter((c) => c.kind === "forsaken")
    .map((c) => c.cityId);
  const hollowMenBottomDrawCount = cascade.filter(
    (c) => c.kind === "hollow-men"
  ).length;

  const bottomCityIds = getBottomSectionCitiesExcluding(
    gameState,
    cascadeCityIds
  );
  const bottomCities = effectiveCities.filter((c) =>
    bottomCityIds.includes(c.id)
  );
  const bottomHollowMen = bottomCities.find((c) => c.isHollowMen);
  const bottomRegularCities = bottomCities.filter((c) => !c.isHollowMen);

  const grouped = COLOR_ORDER.reduce(
    (acc, color) => {
      const cities = bottomRegularCities.filter((c) => c.color === color);
      if (cities.length > 0) acc[color] = cities;
      return acc;
    },
    {} as Record<CityColor, typeof bottomRegularCities>
  );

  const handleSelect = (cityId: string) => {
    if (cityId === HOLLOW_MEN_ID) {
      setCascade((prev) => [...prev, { cityId, kind: "hollow-men" }]);
      return;
    }
    if (cityLookup[cityId]?.forsaken) {
      setCascade((prev) => [...prev, { cityId, kind: "forsaken" }]);
      return;
    }
    setSelectedCity(cityId);
    setRemovedIndices(new Set());
    setStep("review");
  };

  const handleUndoCascade = (index: number) => {
    setCascade((prev) => prev.filter((_, i) => i !== index));
  };

  const handleBack = () => {
    setSelectedCity(null);
    setRemovedIndices(new Set());
    setStep("select");
  };

  const toggleRemove = (index: number) => {
    setRemovedIndices((prev) => {
      const next = new Set(prev);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
  };

  const pileToShuffle = selectedCity
    ? [
        selectedCity,
        ...Array(hollowMenBottomDrawCount).fill(HOLLOW_MEN_ID),
        ...gameState.discardPile,
      ]
    : [];

  const handleConfirm = () => {
    if (selectedCity) {
      const cardsToRemove = pileToShuffle.filter((_, i) =>
        removedIndices.has(i)
      );
      onEpidemic(
        selectedCity,
        cardsToRemove,
        forsakenBottomCityIds,
        hollowMenBottomDrawCount
      );
      onClose();
    }
  };

  if (step === "review" && selectedCity) {
    const remainingCount = pileToShuffle.length - removedIndices.size;
    return (
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
        <div className="bg-white rounded-2xl w-full max-w-lg max-h-[90vh] flex flex-col m-4">
          <div className="p-4 border-b">
            <div className="flex items-center gap-2 mb-1">
              <span className="text-2xl">☣</span>
              <h2 className="text-lg font-bold text-red-600">
                Epidemic — Review Discard
              </h2>
            </div>
            <p className="text-sm text-gray-500">
              Remove any cards before shuffling. {remainingCount} card
              {remainingCount !== 1 ? "s" : ""} will be placed on top of the
              infection deck.
            </p>
          </div>

          <div className="flex-1 overflow-y-auto p-4">
            {pileToShuffle.map((cityId, index) => {
              const city = cityLookup[cityId];
              if (!city) return null;
              const config = COLOR_CONFIG[city.color];
              const removed = removedIndices.has(index);
              return (
                <div
                  key={index}
                  className={`flex items-center justify-between px-4 py-3 min-h-14 border-l-4 ${config.border} ${
                    removed ? "bg-gray-100" : config.bg
                  } rounded-r-lg mb-1 transition-colors`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`font-medium ${
                        removed ? "text-gray-400 line-through" : config.text
                      }`}
                    >
                      {city.name}
                    </span>
                    {index === 0 && (
                      <span className="text-[10px] uppercase tracking-wide font-semibold text-gray-400 border border-gray-300 rounded px-1.5 py-0.5">
                        Bottom card
                      </span>
                    )}
                  </div>
                  <button
                    onClick={() => toggleRemove(index)}
                    className={`text-xs px-3 py-1.5 rounded font-medium ${
                      removed
                        ? "bg-gray-200 text-gray-600 active:bg-gray-300"
                        : "bg-white border border-gray-300 text-gray-700 active:bg-gray-100"
                    }`}
                  >
                    {removed ? "Undo" : "Remove"}
                  </button>
                </div>
              );
            })}
          </div>

          <div className="flex gap-3 p-4 border-t">
            <button
              onClick={handleBack}
              className="flex-1 py-3 rounded-xl bg-gray-100 font-medium text-gray-700 active:bg-gray-200"
            >
              Back
            </button>
            <button
              onClick={handleConfirm}
              className="flex-1 py-3 rounded-xl bg-red-600 font-medium text-white active:bg-red-700"
            >
              Shuffle Discard Pile
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-2xl w-full max-w-lg max-h-[90vh] flex flex-col m-4">
        <div className="flex items-center justify-between p-4 border-b">
          <div>
            <h2 className="text-lg font-bold text-red-600">
              ☣ Epidemic — Bottom Card
            </h2>
            <p className="text-sm text-gray-500">
              {cascade.length > 0
                ? "Select the next card drawn from the bottom of the infection deck"
                : "Select the card drawn from the bottom of the infection deck"}
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center text-gray-600 hover:bg-gray-200 active:bg-gray-300"
          >
            ✕
          </button>
        </div>

        {cascade.length > 0 && (
          <div className="px-4 pt-3 flex flex-col gap-1">
            {cascade.map((entry, index) => {
              if (entry.kind === "hollow-men") {
                return (
                  <div
                    key={`${entry.cityId}-${index}`}
                    className="flex items-center justify-between px-3 py-1.5 border-l-4 border-violet-500 bg-violet-50 rounded-r-lg"
                  >
                    <span className="text-sm text-violet-800">
                      Hollow Men Gather — doesn&apos;t count, drawing again
                    </span>
                    <button
                      onClick={() => handleUndoCascade(index)}
                      className="text-xs px-2 py-1 rounded bg-gray-200 text-gray-700 active:bg-gray-300"
                    >
                      Undo
                    </button>
                  </div>
                );
              }
              const city = cityLookup[entry.cityId];
              if (!city) return null;
              const config = COLOR_CONFIG[city.color];
              return (
                <div
                  key={`${entry.cityId}-${index}`}
                  className={`flex items-center justify-between px-3 py-1.5 border-l-4 ${config.border} bg-purple-50 rounded-r-lg`}
                >
                  <span className={`text-sm ${config.text}`}>
                    {city.name} — forsaken, set aside, drawing again
                  </span>
                  <button
                    onClick={() => handleUndoCascade(index)}
                    className="text-xs px-2 py-1 rounded bg-gray-200 text-gray-700 active:bg-gray-300"
                  >
                    Undo
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-4">
          {bottomHollowMen && (
            <div className="mb-4">
              <h3 className="text-xs font-semibold uppercase tracking-wide mb-1 text-violet-700">
                Hollow Men Gather
              </h3>
              <button
                onClick={() => handleSelect(bottomHollowMen.id)}
                className="w-full flex items-center justify-between px-4 py-3 min-h-14 border-l-4 border-violet-500 bg-violet-100 rounded-r-lg mb-1 active:brightness-90 transition-colors"
              >
                <span className="font-medium text-violet-800">
                  {bottomHollowMen.name}
                </span>
              </button>
            </div>
          )}

          {COLOR_ORDER.filter((c) => grouped[c]).map((color) => {
            const config = COLOR_CONFIG[color];
            return (
              <div key={color} className="mb-4">
                <h3
                  className={`text-xs font-semibold uppercase tracking-wide mb-1 ${config.text}`}
                >
                  {config.label}
                </h3>
                {grouped[color].map((city) => (
                  <button
                    key={city.id}
                    onClick={() => handleSelect(city.id)}
                    className={`w-full flex items-center justify-between px-4 py-3 min-h-14 border-l-4 ${config.border} ${config.bg} rounded-r-lg mb-1 active:brightness-90 transition-colors`}
                  >
                    <span className={`font-medium ${config.text}`}>
                      {city.name}
                    </span>
                    {city.forsaken && (
                      <span className="text-[10px] uppercase tracking-wide font-semibold text-amber-700 border border-amber-400 bg-amber-100 rounded px-1.5 py-0.5">
                        Forsaken
                      </span>
                    )}
                  </button>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

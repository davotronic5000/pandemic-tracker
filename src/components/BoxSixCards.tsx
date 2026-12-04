"use client";

import { useState } from "react";
import { CampaignConfig } from "../lib/types";
import { COLOR_CONFIG } from "../lib/constants";
import { getEffectiveCities } from "../lib/deck";

interface BoxSixCardsProps {
  boxSixCards: string[];
  campaignConfig: CampaignConfig;
  onReturnCard: (cityId: string, destination: "discard" | "deck") => void;
}

export function BoxSixCards({
  boxSixCards,
  campaignConfig,
  onReturnCard,
}: BoxSixCardsProps) {
  const [expanded, setExpanded] = useState(false);

  if (boxSixCards.length === 0) return null;

  const cityLookup = Object.fromEntries(
    getEffectiveCities(campaignConfig).map((c) => [c.id, c])
  );

  return (
    <div className="bg-amber-50 rounded-xl border border-amber-200">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center justify-between p-3 active:bg-amber-100 rounded-xl"
      >
        <span className="text-sm font-medium text-amber-800">
          Box 6 ({boxSixCards.length})
        </span>
        <span className="text-amber-500 text-sm">{expanded ? "▲" : "▼"}</span>
      </button>

      {expanded && (
        <div className="px-3 pb-3 flex flex-col gap-1">
          {boxSixCards.map((cityId, idx) => {
            const city = cityLookup[cityId];
            if (!city) return null;
            const config = COLOR_CONFIG[city.color];
            return (
              <div
                key={`${cityId}-${idx}`}
                className={`flex items-center justify-between px-3 py-2 border-l-4 ${config.border} bg-white rounded-r-lg`}
              >
                <span className={`text-sm ${config.text}`}>{city.name}</span>
                <div className="flex gap-1">
                  <button
                    onClick={() => onReturnCard(cityId, "discard")}
                    className="text-xs px-2 py-1 rounded bg-gray-200 text-gray-700 active:bg-gray-300"
                    title="Return to discard pile"
                  >
                    → Discard
                  </button>
                  <button
                    onClick={() => onReturnCard(cityId, "deck")}
                    className="text-xs px-2 py-1 rounded bg-blue-200 text-blue-800 active:bg-blue-300"
                    title="Shuffle into deck"
                  >
                    → Deck
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

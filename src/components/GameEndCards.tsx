"use client";

import { useState } from "react";
import { CampaignConfig } from "../lib/types";
import { COLOR_CONFIG } from "../lib/constants";
import { getEffectiveCities } from "../lib/deck";

interface GameEndCardsProps {
  gameEndCards: string[];
  campaignConfig: CampaignConfig;
}

export function GameEndCards({
  gameEndCards,
  campaignConfig,
}: GameEndCardsProps) {
  const [expanded, setExpanded] = useState(false);

  if (gameEndCards.length === 0) return null;

  const cityLookup = Object.fromEntries(
    getEffectiveCities(campaignConfig).map((c) => [c.id, c])
  );

  return (
    <div className="bg-purple-50 rounded-xl border border-purple-200">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center justify-between p-3 active:bg-purple-100 rounded-xl"
      >
        <span className="text-sm font-medium text-purple-800">
          Game End Area ({gameEndCards.length})
        </span>
        <span className="text-purple-500 text-sm">
          {expanded ? "▲" : "▼"}
        </span>
      </button>

      {expanded && (
        <div className="px-3 pb-3 flex flex-col gap-1">
          <p className="text-xs text-purple-700 mb-1">
            Forsaken cards set aside this game. They&apos;ll go back into the
            deck when you start a new game.
          </p>
          {gameEndCards.map((cityId, idx) => {
            const city = cityLookup[cityId];
            if (!city) return null;
            const config = COLOR_CONFIG[city.color];
            return (
              <div
                key={`${cityId}-${idx}`}
                className={`flex items-center px-3 py-2 border-l-4 ${config.border} bg-white rounded-r-lg`}
              >
                <span className={`text-sm ${config.text}`}>{city.name}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

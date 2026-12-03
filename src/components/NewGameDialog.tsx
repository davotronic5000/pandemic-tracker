"use client";

import { useState } from "react";
import { CampaignConfig } from "../lib/types";
import { COLOR_CONFIG, COLOR_ORDER, DEFAULT_CARDS_PER_CITY } from "../lib/constants";

interface NewGameDialogProps {
  campaignConfig: CampaignConfig;
  onConfirm: (initialBoxSixCards: string[]) => void;
  onClose: () => void;
}

export function NewGameDialog({
  campaignConfig,
  onConfirm,
  onClose,
}: NewGameDialogProps) {
  const [showBoxSix, setShowBoxSix] = useState(false);
  const [boxSixCounts, setBoxSixCounts] = useState<Record<string, number>>(
    {}
  );

  const handleCountChange = (cityId: string, value: number, max: number) => {
    const clamped = Math.max(0, Math.min(value, max));
    setBoxSixCounts({ ...boxSixCounts, [cityId]: clamped });
  };

  const handleConfirm = () => {
    const initialBoxSixCards = campaignConfig.cities.flatMap((city) =>
      Array(boxSixCounts[city.id] ?? 0).fill(city.id)
    );
    onConfirm(initialBoxSixCards);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-2xl w-full max-w-sm m-4 p-6 max-h-[90vh] flex flex-col">
        <h2 className="text-lg font-bold mb-2">Start New Game?</h2>
        <p className="text-sm text-gray-600 mb-4">
          This will reset the current game and start the Infect Step of
          setup, where you&apos;ll draw 9 cards from the infection deck. Your
          city configuration will be preserved.
        </p>

        <button
          onClick={() => setShowBoxSix(!showBoxSix)}
          className="w-full flex items-center justify-between py-2 text-sm font-medium text-amber-700"
        >
          <span>Already have cards in Box 6?</span>
          <span>{showBoxSix ? "▲" : "▼"}</span>
        </button>

        {showBoxSix && (
          <div className="mb-2 flex flex-col gap-1 overflow-y-auto">
            <p className="text-xs text-gray-500 mb-1">
              These cards will be removed from the fresh deck and placed
              straight into Box 6.
            </p>
            {COLOR_ORDER.flatMap((color) => {
              const colorCities = campaignConfig.cities.filter(
                (c) => c.color === color
              );
              if (colorCities.length === 0) return [];
              const config = COLOR_CONFIG[color];
              return colorCities.map((city) => {
                const max =
                  campaignConfig.cardsPerCity[city.id] ??
                  DEFAULT_CARDS_PER_CITY;
                return (
                  <div
                    key={city.id}
                    className={`flex items-center justify-between px-3 py-1.5 border-l-4 ${config.border} ${config.bg} rounded-r-lg`}
                  >
                    <span className={`text-sm ${config.text}`}>
                      {city.name}
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={max}
                      value={boxSixCounts[city.id] ?? 0}
                      onChange={(e) =>
                        handleCountChange(
                          city.id,
                          Number(e.target.value),
                          max
                        )
                      }
                      className="w-14 px-2 py-1 border border-gray-300 rounded text-sm text-gray-900 text-center"
                    />
                  </div>
                );
              });
            })}
          </div>
        )}

        <div className="flex gap-3 pt-2">
          <button
            onClick={onClose}
            className="flex-1 py-3 rounded-xl bg-gray-100 font-medium text-gray-700 active:bg-gray-200"
          >
            Cancel
          </button>
          <button
            onClick={handleConfirm}
            className="flex-1 py-3 rounded-xl bg-blue-600 font-medium text-white active:bg-blue-700"
          >
            New Game
          </button>
        </div>
      </div>
    </div>
  );
}

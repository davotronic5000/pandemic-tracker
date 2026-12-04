"use client";

import { useState } from "react";
import { CampaignConfig, CityProbability, GameAction, GameState } from "../lib/types";
import { EpidemicCounter } from "./EpidemicCounter";
import { DrawCardModal } from "./DrawCardModal";
import { EpidemicFlow } from "./EpidemicFlow";
import { DiscardPile } from "./DiscardPile";
import { RemovedCards } from "./RemovedCards";
import { BoxSixCards } from "./BoxSixCards";
import { GameEndCards } from "./GameEndCards";
import { NewGameDialog } from "./NewGameDialog";
import { CityConfigModal } from "./CityConfigModal";
import { getEffectiveCities, getTotalCardsInDeck } from "../lib/deck";
import { HOLLOW_MEN_ID, INITIAL_SETUP_DRAW_COUNT } from "../lib/constants";

interface GameControlsProps {
  gameState: GameState;
  campaignConfig: CampaignConfig;
  probabilities: CityProbability[];
  infectionRate: number;
  canUndo: boolean;
  lastAction: GameAction | null;
  onDrawCard: (cityId: string) => void;
  onEpidemic: (
    bottomCardCityId: string,
    cardsToRemove?: string[],
    forsakenBottomCityIds?: string[],
    hollowMenBottomDrawCount?: number
  ) => void;
  onRemoveCard: (cityId: string) => void;
  onForsakenDraw: (cityId: string) => void;
  onBoxSixCard: (cityId: string) => void;
  onReturnBoxSixCard: (cityId: string, destination: "discard" | "deck") => void;
  onUndo: () => void;
  onNewGame: (initialBoxSixCards?: string[]) => void;
  onSaveCampaign: (config: CampaignConfig) => void;
}

export function GameControls({
  gameState,
  campaignConfig,
  probabilities,
  infectionRate,
  canUndo,
  lastAction,
  onDrawCard,
  onEpidemic,
  onRemoveCard,
  onForsakenDraw,
  onBoxSixCard,
  onReturnBoxSixCard,
  onUndo,
  onNewGame,
  onSaveCampaign,
}: GameControlsProps) {
  const [showDraw, setShowDraw] = useState(false);
  const [showEpidemic, setShowEpidemic] = useState(false);
  const [showNewGame, setShowNewGame] = useState(false);
  const [showConfig, setShowConfig] = useState(false);
  const [showInitialSetup, setShowInitialSetup] = useState(false);
  const [cardsDrawnThisTurn, setCardsDrawnThisTurn] = useState(0);
  const [initialSetupDrawn, setInitialSetupDrawn] = useState(0);

  const totalCards = getTotalCardsInDeck(gameState);

  const isForsaken = (cityId: string): boolean =>
    campaignConfig.cities.find((c) => c.id === cityId)?.forsaken ?? false;

  const handleDraw = (cityId: string) => {
    if (isForsaken(cityId)) {
      // Set aside to the Game End Area; doesn't count towards this turn's
      // draws, so the modal stays open for a replacement draw.
      onForsakenDraw(cityId);
      return;
    }
    onDrawCard(cityId);
    if (cityId === HOLLOW_MEN_ID) {
      // Goes to the discard pile normally, but doesn't count towards this
      // turn's draws — keep drawing until a city card turns up.
      return;
    }
    const newDrawn = cardsDrawnThisTurn + 1;
    if (newDrawn >= infectionRate) {
      setCardsDrawnThisTurn(0);
      setShowDraw(false);
    } else {
      setCardsDrawnThisTurn(newDrawn);
    }
  };

  const handleInitialSetupDraw = (cityId: string) => {
    if (isForsaken(cityId)) {
      onForsakenDraw(cityId);
      return;
    }
    onDrawCard(cityId);
    if (cityId === HOLLOW_MEN_ID) {
      return;
    }
    const newDrawn = initialSetupDrawn + 1;
    if (newDrawn >= INITIAL_SETUP_DRAW_COUNT) {
      setInitialSetupDrawn(0);
      setShowInitialSetup(false);
    } else {
      setInitialSetupDrawn(newDrawn);
    }
  };

  const getUndoLabel = (): string => {
    if (!lastAction) return "Undo";
    const effectiveCities = getEffectiveCities(campaignConfig);
    switch (lastAction.type) {
      case "DRAW_CARD": {
        const city = effectiveCities.find((c) => c.id === lastAction.cityId);
        return `Undo: Drew ${city?.name ?? lastAction.cityId}`;
      }
      case "EPIDEMIC":
        return "Undo: Epidemic";
      case "REMOVE_CARD": {
        const city = effectiveCities.find((c) => c.id === lastAction.cityId);
        return `Undo: Removed ${city?.name ?? lastAction.cityId}`;
      }
      case "BOX_SIX_ADD": {
        const city = effectiveCities.find((c) => c.id === lastAction.cityId);
        return `Undo: Boxed ${city?.name ?? lastAction.cityId}`;
      }
      case "BOX_SIX_RETURN": {
        const city = effectiveCities.find((c) => c.id === lastAction.cityId);
        return `Undo: Returned ${city?.name ?? lastAction.cityId}`;
      }
      case "FORSAKEN_DRAW": {
        const city = effectiveCities.find((c) => c.id === lastAction.cityId);
        return `Undo: Forsook ${city?.name ?? lastAction.cityId}`;
      }
      default:
        return "Undo";
    }
  };

  return (
    <div className="flex flex-col gap-3 p-4 overflow-y-auto">
      <EpidemicCounter
        epidemicCount={gameState.epidemicCount}
        infectionRate={infectionRate}
      />

      <div className="bg-gray-50 rounded-xl p-3 border border-gray-200 text-center">
        <span className="text-sm text-gray-500">Cards in deck: </span>
        <span className="text-lg font-bold text-gray-800">{totalCards}</span>
        <span className="text-sm text-gray-500 ml-2">
          ({gameState.sections.length} section
          {gameState.sections.length !== 1 ? "s" : ""})
        </span>
      </div>

      <div className="flex gap-3">
        <button
          onClick={() => {
            setCardsDrawnThisTurn(0);
            setShowDraw(true);
          }}
          disabled={totalCards === 0}
          className="flex-1 py-4 rounded-xl bg-blue-600 text-white font-bold text-lg active:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Draw Cards
        </button>
        <button
          onClick={() => setShowEpidemic(true)}
          disabled={totalCards === 0}
          className="flex-1 py-4 rounded-xl bg-red-600 text-white font-bold text-lg active:bg-red-700 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          ☣ Epidemic
        </button>
      </div>

      <button
        onClick={onUndo}
        disabled={!canUndo}
        className="w-full py-3 rounded-xl bg-gray-200 text-gray-700 font-medium active:bg-gray-300 disabled:opacity-40 disabled:cursor-not-allowed text-sm"
      >
        {getUndoLabel()}
      </button>

      <DiscardPile
        discardPile={gameState.discardPile}
        campaignConfig={campaignConfig}
        onRemoveCard={onRemoveCard}
        onBoxSixCard={onBoxSixCard}
      />

      <BoxSixCards
        boxSixCards={gameState.boxSixCards}
        campaignConfig={campaignConfig}
        onReturnCard={onReturnBoxSixCard}
      />

      <GameEndCards
        gameEndCards={gameState.gameEndCards}
        campaignConfig={campaignConfig}
      />

      <RemovedCards
        removedCards={gameState.removedCards}
        campaignConfig={campaignConfig}
      />

      <div className="flex gap-3 mt-auto pt-4">
        <button
          onClick={() => setShowNewGame(true)}
          className="flex-1 py-3 rounded-xl bg-gray-100 text-gray-600 font-medium active:bg-gray-200 text-sm"
        >
          New Game
        </button>
        <button
          onClick={() => setShowConfig(true)}
          className="flex-1 py-3 rounded-xl bg-gray-100 text-gray-600 font-medium active:bg-gray-200 text-sm"
        >
          ⚙ Cities
        </button>
      </div>

      {showDraw && (
        <DrawCardModal
          probabilities={probabilities}
          remaining={infectionRate - cardsDrawnThisTurn}
          onDraw={handleDraw}
          onClose={() => {
            setShowDraw(false);
            setCardsDrawnThisTurn(0);
          }}
        />
      )}

      {showInitialSetup && (
        <DrawCardModal
          probabilities={probabilities}
          remaining={INITIAL_SETUP_DRAW_COUNT - initialSetupDrawn}
          title="Infect Step: Initial Setup"
          onDraw={handleInitialSetupDraw}
          onClose={() => {
            setShowInitialSetup(false);
            setInitialSetupDrawn(0);
          }}
        />
      )}

      {showEpidemic && (
        <EpidemicFlow
          gameState={gameState}
          campaignConfig={campaignConfig}
          onEpidemic={onEpidemic}
          onClose={() => setShowEpidemic(false)}
        />
      )}

      {showNewGame && (
        <NewGameDialog
          campaignConfig={campaignConfig}
          onConfirm={(initialBoxSixCards) => {
            onNewGame(initialBoxSixCards);
            setInitialSetupDrawn(0);
            setShowInitialSetup(true);
          }}
          onClose={() => setShowNewGame(false)}
        />
      )}

      {showConfig && (
        <CityConfigModal
          campaignConfig={campaignConfig}
          onSave={onSaveCampaign}
          onClose={() => setShowConfig(false)}
        />
      )}
    </div>
  );
}

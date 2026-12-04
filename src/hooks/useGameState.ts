"use client";

import { useMemo, useCallback } from "react";
import { useLocalStorage } from "./useLocalStorage";
import {
  createInitialDeck,
  drawCard,
  drawForsakenCard,
  epidemic,
  removeCard,
  addCardToBoxSix,
  returnCardFromBoxSix,
  undoLastAction,
  calculateProbabilities,
  getTotalCardsInDeck,
  normalizeGameState,
} from "../lib/deck";
import { getInfectionRate, STORAGE_KEY_GAME, STORAGE_KEY_CAMPAIGN, DEFAULT_CITIES, DEFAULT_CARDS_PER_CITY } from "../lib/constants";
import { CampaignConfig, CityProbability, GameState } from "../lib/types";

const defaultCampaign: CampaignConfig = {
  cities: DEFAULT_CITIES,
  cardsPerCity: Object.fromEntries(
    DEFAULT_CITIES.map((c) => [c.id, DEFAULT_CARDS_PER_CITY])
  ),
};

export function useGameState() {
  const [campaignConfig, setCampaignConfig, campaignHydrated] = useLocalStorage<CampaignConfig>(
    STORAGE_KEY_CAMPAIGN,
    defaultCampaign
  );

  const [rawGameState, setGameState, gameHydrated] = useLocalStorage<GameState>(
    STORAGE_KEY_GAME,
    createInitialDeck(defaultCampaign)
  );

  // Saves made before Box 6 was added lack `boxSixCards`; patch it in so old
  // saves don't crash on load.
  const gameState = useMemo(
    () => normalizeGameState(rawGameState),
    [rawGameState]
  );

  const hydrated = campaignHydrated && gameHydrated;

  const probabilities: CityProbability[] = useMemo(
    () => calculateProbabilities(gameState, campaignConfig),
    [gameState, campaignConfig]
  );

  const infectionRate = useMemo(
    () => getInfectionRate(gameState.epidemicCount),
    [gameState.epidemicCount]
  );

  const totalCardsInDeck = useMemo(
    () => getTotalCardsInDeck(gameState),
    [gameState]
  );

  const handleDrawCard = useCallback(
    (cityId: string) => {
      setGameState((prev) => drawCard(normalizeGameState(prev), cityId));
    },
    [setGameState]
  );

  const handleEpidemic = useCallback(
    (
      bottomCardCityId: string,
      cardsToRemove: string[] = [],
      forsakenBottomCityIds: string[] = [],
      hollowMenBottomDrawCount: number = 0
    ) => {
      setGameState((prev) =>
        epidemic(
          normalizeGameState(prev),
          bottomCardCityId,
          cardsToRemove,
          forsakenBottomCityIds,
          hollowMenBottomDrawCount
        )
      );
    },
    [setGameState]
  );

  const handleForsakenDraw = useCallback(
    (cityId: string) => {
      setGameState((prev) => drawForsakenCard(normalizeGameState(prev), cityId));
    },
    [setGameState]
  );

  const handleRemoveCard = useCallback(
    (cityId: string) => {
      setGameState((prev) => removeCard(normalizeGameState(prev), cityId));
    },
    [setGameState]
  );

  const handleBoxSixCard = useCallback(
    (cityId: string) => {
      setGameState((prev) => addCardToBoxSix(normalizeGameState(prev), cityId));
    },
    [setGameState]
  );

  const handleReturnBoxSixCard = useCallback(
    (cityId: string, destination: "discard" | "deck") => {
      setGameState((prev) =>
        returnCardFromBoxSix(normalizeGameState(prev), cityId, destination)
      );
    },
    [setGameState]
  );

  const handleUndo = useCallback(() => {
    setGameState((prev) => undoLastAction(normalizeGameState(prev)));
  }, [setGameState]);

  const handleNewGame = useCallback(
    (initialBoxSixCards: string[] = []) => {
      setGameState(createInitialDeck(campaignConfig, initialBoxSixCards));
    },
    [setGameState, campaignConfig]
  );

  const canUndo = gameState.history.length > 0;

  const lastAction = canUndo
    ? gameState.history[gameState.history.length - 1]
    : null;

  return {
    hydrated,
    gameState,
    campaignConfig,
    setCampaignConfig,
    probabilities,
    infectionRate,
    totalCardsInDeck,
    drawCard: handleDrawCard,
    triggerEpidemic: handleEpidemic,
    removeCard: handleRemoveCard,
    forsakenDraw: handleForsakenDraw,
    boxSixCard: handleBoxSixCard,
    returnBoxSixCard: handleReturnBoxSixCard,
    undo: handleUndo,
    newGame: handleNewGame,
    canUndo,
    lastAction,
  };
}

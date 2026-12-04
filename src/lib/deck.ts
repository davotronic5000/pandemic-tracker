import {
  CampaignConfig,
  CityCardEntry,
  CityDefinition,
  CityProbability,
  DeckSection,
  GameAction,
  GameState,
} from "./types";
import {
  DEFAULT_CARDS_PER_CITY,
  getInfectionRate,
  HOLLOW_MEN_CARD_COUNT,
  HOLLOW_MEN_ID,
  HOLLOW_MEN_NAME,
} from "./constants";

export function getEffectiveCities(config: CampaignConfig): CityDefinition[] {
  return [
    ...config.cities,
    {
      id: HOLLOW_MEN_ID,
      name: HOLLOW_MEN_NAME,
      color: "black",
      isHollowMen: true,
    },
  ];
}

export function normalizeGameState(state: GameState): GameState {
  if (state.boxSixCards && state.gameEndCards) return state;
  return {
    ...state,
    boxSixCards: state.boxSixCards ?? [],
    gameEndCards: state.gameEndCards ?? [],
  };
}

export function createInitialDeck(
  config: CampaignConfig,
  initialBoxSixCards: string[] = []
): GameState {
  const boxSixCounts: Record<string, number> = {};
  for (const cityId of initialBoxSixCards) {
    boxSixCounts[cityId] = (boxSixCounts[cityId] ?? 0) + 1;
  }

  const cards: CityCardEntry[] = [];
  const boxSixCards: string[] = [];
  for (const city of config.cities) {
    const total = config.cardsPerCity[city.id] ?? DEFAULT_CARDS_PER_CITY;
    const boxed = Math.min(boxSixCounts[city.id] ?? 0, total);
    for (let i = 0; i < boxed; i++) {
      boxSixCards.push(city.id);
    }
    for (let i = 0; i < total - boxed; i++) {
      cards.push({ cityId: city.id });
    }
  }

  const discardPile = Array(HOLLOW_MEN_CARD_COUNT).fill(HOLLOW_MEN_ID);

  return {
    sections: [
      {
        id: crypto.randomUUID(),
        cards,
        drawnFromHere: [],
      },
    ],
    discardPile,
    removedCards: [],
    boxSixCards,
    gameEndCards: [],
    epidemicCount: 0,
    history: [],
  };
}

function getRemainingCards(section: DeckSection): CityCardEntry[] {
  const drawnCounts: Record<string, number> = {};
  for (const cityId of section.drawnFromHere) {
    drawnCounts[cityId] = (drawnCounts[cityId] ?? 0) + 1;
  }

  const remaining: CityCardEntry[] = [];
  const usedCounts: Record<string, number> = {};
  for (const card of section.cards) {
    usedCounts[card.cityId] = (usedCounts[card.cityId] ?? 0) + 1;
    if ((usedCounts[card.cityId] ?? 0) <= (drawnCounts[card.cityId] ?? 0)) {
      continue;
    }
    remaining.push(card);
  }
  return remaining;
}

export function getSectionRemainingCount(section: DeckSection): number {
  return getRemainingCards(section).length;
}

export function getCityCountInSection(
  section: DeckSection,
  cityId: string
): number {
  const remaining = getRemainingCards(section);
  return remaining.filter((c) => c.cityId === cityId).length;
}

function removeCardFromSections(
  state: GameState,
  cityId: string
): { sections: DeckSection[]; sectionId: string } | null {
  let targetSectionIndex = -1;
  for (let i = 0; i < state.sections.length; i++) {
    if (getCityCountInSection(state.sections[i], cityId) > 0) {
      targetSectionIndex = i;
      break;
    }
  }

  if (targetSectionIndex === -1) {
    return null;
  }

  const targetSection = state.sections[targetSectionIndex];
  const newSections = state.sections.map((s, i) => {
    if (i !== targetSectionIndex) return s;
    return {
      ...s,
      drawnFromHere: [...s.drawnFromHere, cityId],
    };
  });

  const updatedSections = newSections.filter(
    (s) => getSectionRemainingCount(s) > 0
  );

  return { sections: updatedSections, sectionId: targetSection.id };
}

export function drawCard(state: GameState, cityId: string): GameState {
  const result = removeCardFromSections(state, cityId);
  if (!result) return state;

  const action: GameAction = {
    type: "DRAW_CARD",
    cityId,
    sectionId: result.sectionId,
  };

  return {
    ...state,
    sections: result.sections,
    discardPile: [cityId, ...state.discardPile],
    history: [...state.history, action],
  };
}

export function drawForsakenCard(state: GameState, cityId: string): GameState {
  const result = removeCardFromSections(state, cityId);
  if (!result) return state;

  const action: GameAction = {
    type: "FORSAKEN_DRAW",
    cityId,
    sectionId: result.sectionId,
  };

  return {
    ...state,
    sections: result.sections,
    gameEndCards: [...state.gameEndCards, cityId],
    history: [...state.history, action],
  };
}

export function epidemic(
  state: GameState,
  bottomCardCityId: string,
  cardsToRemove: string[] = [],
  forsakenBottomCityIds: string[] = [],
  hollowMenBottomDrawCount: number = 0
): GameState {
  const bottomSectionIndex = state.sections.length - 1;
  if (bottomSectionIndex < 0) return state;

  let bottomSection = state.sections[bottomSectionIndex];
  for (const cityId of forsakenBottomCityIds) {
    if (getCityCountInSection(bottomSection, cityId) === 0) return state;
    bottomSection = {
      ...bottomSection,
      drawnFromHere: [...bottomSection.drawnFromHere, cityId],
    };
  }

  for (let i = 0; i < hollowMenBottomDrawCount; i++) {
    if (getCityCountInSection(bottomSection, HOLLOW_MEN_ID) === 0) return state;
    bottomSection = {
      ...bottomSection,
      drawnFromHere: [...bottomSection.drawnFromHere, HOLLOW_MEN_ID],
    };
  }

  if (getCityCountInSection(bottomSection, bottomCardCityId) === 0) {
    return state;
  }

  const updatedBottomSection: DeckSection = {
    ...bottomSection,
    drawnFromHere: [...bottomSection.drawnFromHere, bottomCardCityId],
  };

  const hollowMenDrawnCards = Array(hollowMenBottomDrawCount).fill(
    HOLLOW_MEN_ID
  );
  const discardWithBottom = [
    bottomCardCityId,
    ...hollowMenDrawnCards,
    ...state.discardPile,
  ];

  const stillToRemove = [...cardsToRemove];
  const keptDiscard: string[] = [];
  const removedCardIds: string[] = [];
  for (const cityId of discardWithBottom) {
    const idx = stillToRemove.indexOf(cityId);
    if (idx !== -1) {
      stillToRemove.splice(idx, 1);
      removedCardIds.push(cityId);
    } else {
      keptDiscard.push(cityId);
    }
  }

  const newSectionId = crypto.randomUUID();
  const newTopSection: DeckSection = {
    id: newSectionId,
    cards: keptDiscard.map((cityId) => ({ cityId })),
    drawnFromHere: [],
  };

  const middleSections = state.sections.slice(0, bottomSectionIndex);
  const newSections = [
    newTopSection,
    ...middleSections,
    updatedBottomSection,
  ].filter((s) => getSectionRemainingCount(s) > 0);

  const action: GameAction = {
    type: "EPIDEMIC",
    bottomCardCityId,
    newSectionId,
    previousDiscardPile: [...state.discardPile],
    removedCardIds,
    forsakenBottomCityIds,
    hollowMenBottomDrawCount,
  };

  return {
    ...state,
    sections: newSections,
    discardPile: [],
    removedCards: [...state.removedCards, ...removedCardIds],
    gameEndCards: [...state.gameEndCards, ...forsakenBottomCityIds],
    epidemicCount: state.epidemicCount + 1,
    history: [...state.history, action],
  };
}

export function removeCard(state: GameState, cityId: string): GameState {
  const idx = state.discardPile.indexOf(cityId);
  if (idx === -1) return state;

  const newDiscard = [...state.discardPile];
  newDiscard.splice(idx, 1);

  const action: GameAction = { type: "REMOVE_CARD", cityId };

  return {
    ...state,
    discardPile: newDiscard,
    removedCards: [...state.removedCards, cityId],
    history: [...state.history, action],
  };
}

export function addCardToBoxSix(state: GameState, cityId: string): GameState {
  const idx = state.discardPile.indexOf(cityId);
  if (idx === -1) return state;

  const newDiscard = [...state.discardPile];
  newDiscard.splice(idx, 1);

  const action: GameAction = { type: "BOX_SIX_ADD", cityId };

  return {
    ...state,
    discardPile: newDiscard,
    boxSixCards: [...state.boxSixCards, cityId],
    history: [...state.history, action],
  };
}

export function returnCardFromBoxSix(
  state: GameState,
  cityId: string,
  destination: "discard" | "deck"
): GameState {
  const idx = state.boxSixCards.indexOf(cityId);
  if (idx === -1) return state;

  const newBoxSix = [...state.boxSixCards];
  newBoxSix.splice(idx, 1);

  if (destination === "discard") {
    const action: GameAction = {
      type: "BOX_SIX_RETURN",
      cityId,
      destination,
    };

    return {
      ...state,
      boxSixCards: newBoxSix,
      discardPile: [cityId, ...state.discardPile],
      history: [...state.history, action],
    };
  }

  const addedNewSection = state.sections.length === 0;
  let sectionId: string;
  let newSections: DeckSection[];

  if (addedNewSection) {
    const newSection: DeckSection = {
      id: crypto.randomUUID(),
      cards: [{ cityId }],
      drawnFromHere: [],
    };
    sectionId = newSection.id;
    newSections = [newSection];
  } else {
    sectionId = state.sections[0].id;
    newSections = state.sections.map((s, i) =>
      i === 0 ? { ...s, cards: [...s.cards, { cityId }] } : s
    );
  }

  const action: GameAction = {
    type: "BOX_SIX_RETURN",
    cityId,
    destination,
    sectionId,
    addedNewSection,
  };

  return {
    ...state,
    boxSixCards: newBoxSix,
    sections: newSections,
    history: [...state.history, action],
  };
}

function isSectionRemovalAction(
  action: GameAction
): action is
  | { type: "DRAW_CARD"; cityId: string; sectionId: string }
  | { type: "FORSAKEN_DRAW"; cityId: string; sectionId: string } {
  return action.type === "DRAW_CARD" || action.type === "FORSAKEN_DRAW";
}

function undoSectionRemoval(
  state: GameState,
  cityId: string,
  sectionId: string,
  newHistory: GameAction[]
): DeckSection[] {
  let sectionFound = false;
  const newSections = state.sections.map((s) => {
    if (s.id !== sectionId) return s;
    sectionFound = true;
    const drawnIdx = s.drawnFromHere.lastIndexOf(cityId);
    const newDrawn = [...s.drawnFromHere];
    if (drawnIdx !== -1) newDrawn.splice(drawnIdx, 1);
    return { ...s, drawnFromHere: newDrawn };
  });

  if (!sectionFound) {
    const restoredSection: DeckSection = {
      id: sectionId,
      cards: [{ cityId }],
      drawnFromHere: [],
    };

    for (let i = 0; i < state.history.length - 1; i++) {
      const h = state.history[i];
      if (h.type === "EPIDEMIC" && h.newSectionId === sectionId) {
        break;
      }
      if (isSectionRemovalAction(h) && h.sectionId === sectionId) {
        restoredSection.cards.push({ cityId: h.cityId });
      }
    }
    for (const h of newHistory) {
      if (isSectionRemovalAction(h) && h.sectionId === sectionId) {
        restoredSection.drawnFromHere.push(h.cityId);
      }
    }

    const sectionOrder = buildSectionOrder(newHistory);
    const insertIndex = findSectionInsertIndex(
      newSections,
      sectionId,
      sectionOrder
    );
    newSections.splice(insertIndex, 0, restoredSection);
  }

  return newSections;
}

export function undoLastAction(state: GameState): GameState {
  if (state.history.length === 0) return state;

  const lastAction = state.history[state.history.length - 1];
  const newHistory = state.history.slice(0, -1);

  switch (lastAction.type) {
    case "DRAW_CARD": {
      const { cityId, sectionId } = lastAction;
      const discardIdx = state.discardPile.indexOf(cityId);
      const newDiscard = [...state.discardPile];
      if (discardIdx !== -1) newDiscard.splice(discardIdx, 1);

      const newSections = undoSectionRemoval(
        state,
        cityId,
        sectionId,
        newHistory
      );

      return {
        ...state,
        sections: newSections,
        discardPile: newDiscard,
        history: newHistory,
      };
    }

    case "FORSAKEN_DRAW": {
      const { cityId, sectionId } = lastAction;
      const gameEndIdx = state.gameEndCards.lastIndexOf(cityId);
      const newGameEnd = [...state.gameEndCards];
      if (gameEndIdx !== -1) newGameEnd.splice(gameEndIdx, 1);

      const newSections = undoSectionRemoval(
        state,
        cityId,
        sectionId,
        newHistory
      );

      return {
        ...state,
        sections: newSections,
        gameEndCards: newGameEnd,
        history: newHistory,
      };
    }

    case "EPIDEMIC": {
      const {
        bottomCardCityId,
        newSectionId,
        previousDiscardPile,
        removedCardIds,
        forsakenBottomCityIds = [],
        hollowMenBottomDrawCount = 0,
      } = lastAction;

      const hollowMenDraws = Array(hollowMenBottomDrawCount).fill(
        HOLLOW_MEN_ID
      );
      const allBottomDraws = [
        ...forsakenBottomCityIds,
        ...hollowMenDraws,
        bottomCardCityId,
      ];

      const newSections = state.sections
        .filter((s) => s.id !== newSectionId)
        .map((s, _i, arr) => {
          const isBottom = s === arr[arr.length - 1];
          if (!isBottom) return s;
          const newDrawn = [...s.drawnFromHere];
          for (const cityId of allBottomDraws) {
            const drawnIdx = newDrawn.lastIndexOf(cityId);
            if (drawnIdx !== -1) newDrawn.splice(drawnIdx, 1);
          }
          return { ...s, drawnFromHere: newDrawn };
        });

      let restoredBottomSection = false;
      const finalSections = [...newSections];
      if (newSections.length === 0 || !restoredBottomSection) {
        const bottomNeedsRestore = !newSections.some((s) => {
          const remaining = getRemainingCards(s);
          return remaining.length > 0;
        });
        if (bottomNeedsRestore && newSections.length === 0) {
          const restoredSection: DeckSection = {
            id: "restored-" + crypto.randomUUID(),
            cards: allBottomDraws.map((cityId) => ({ cityId })),
            drawnFromHere: [],
          };
          finalSections.push(restoredSection);
          restoredBottomSection = true;
        }
      }

      const newRemoved = [...state.removedCards];
      for (const cityId of removedCardIds) {
        const idx = newRemoved.lastIndexOf(cityId);
        if (idx !== -1) newRemoved.splice(idx, 1);
      }

      const newGameEnd = [...state.gameEndCards];
      for (const cityId of forsakenBottomCityIds) {
        const idx = newGameEnd.lastIndexOf(cityId);
        if (idx !== -1) newGameEnd.splice(idx, 1);
      }

      return {
        ...state,
        sections: finalSections.length > 0 ? finalSections : newSections,
        discardPile: previousDiscardPile,
        removedCards: newRemoved,
        gameEndCards: newGameEnd,
        epidemicCount: state.epidemicCount - 1,
        history: newHistory,
      };
    }

    case "REMOVE_CARD": {
      const { cityId } = lastAction;
      const removedIdx = state.removedCards.lastIndexOf(cityId);
      const newRemoved = [...state.removedCards];
      if (removedIdx !== -1) newRemoved.splice(removedIdx, 1);

      return {
        ...state,
        discardPile: [...state.discardPile, cityId],
        removedCards: newRemoved,
        history: newHistory,
      };
    }

    case "BOX_SIX_ADD": {
      const { cityId } = lastAction;
      const boxIdx = state.boxSixCards.lastIndexOf(cityId);
      const newBoxSix = [...state.boxSixCards];
      if (boxIdx !== -1) newBoxSix.splice(boxIdx, 1);

      return {
        ...state,
        boxSixCards: newBoxSix,
        discardPile: [...state.discardPile, cityId],
        history: newHistory,
      };
    }

    case "BOX_SIX_RETURN": {
      const { cityId, destination } = lastAction;

      if (destination === "discard") {
        const discardIdx = state.discardPile.indexOf(cityId);
        const newDiscard = [...state.discardPile];
        if (discardIdx !== -1) newDiscard.splice(discardIdx, 1);

        return {
          ...state,
          discardPile: newDiscard,
          boxSixCards: [...state.boxSixCards, cityId],
          history: newHistory,
        };
      }

      const { sectionId, addedNewSection } = lastAction;
      const newSections = addedNewSection
        ? state.sections.filter((s) => s.id !== sectionId)
        : state.sections.map((s) => {
            if (s.id !== sectionId) return s;
            const cardIdx = s.cards.findIndex((c) => c.cityId === cityId);
            if (cardIdx === -1) return s;
            const newCards = [...s.cards];
            newCards.splice(cardIdx, 1);
            return { ...s, cards: newCards };
          });

      return {
        ...state,
        sections: newSections,
        boxSixCards: [...state.boxSixCards, cityId],
        history: newHistory,
      };
    }

    default:
      return state;
  }
}

function buildSectionOrder(history: GameAction[]): string[] {
  const order: string[] = [];
  for (const h of history) {
    if (h.type === "EPIDEMIC") {
      order.unshift(h.newSectionId);
    }
  }
  return order;
}

function findSectionInsertIndex(
  sections: DeckSection[],
  sectionId: string,
  sectionOrder: string[]
): number {
  const targetOrderIdx = sectionOrder.indexOf(sectionId);
  if (targetOrderIdx === -1) return sections.length;

  for (let i = 0; i < sections.length; i++) {
    const sIdx = sectionOrder.indexOf(sections[i].id);
    if (sIdx > targetOrderIdx) {
      return i;
    }
  }
  return sections.length;
}

function binomialCoefficient(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  if (k === 0 || k === n) return 1;
  if (k > n - k) k = n - k;

  let result = 1;
  for (let i = 0; i < k; i++) {
    result = (result * (n - i)) / (i + 1);
  }
  return result;
}

function probMissFromSection(
  sectionSize: number,
  cityCount: number,
  draws: number
): number {
  if (draws <= 0 || cityCount <= 0) return 1;
  if (draws >= sectionSize) return cityCount > 0 ? 0 : 1;
  return (
    binomialCoefficient(sectionSize - cityCount, draws) /
    binomialCoefficient(sectionSize, draws)
  );
}

export function calculateProbabilities(
  state: GameState,
  config: CampaignConfig
): CityProbability[] {
  const infectionRate = getInfectionRate(state.epidemicCount);

  return getEffectiveCities(config).map((city) => {
    const cardsBySection: { sectionIndex: number; count: number }[] = [];
    let totalCardsInDeck = 0;
    let firstSectionIndex: number | null = null;

    for (let i = 0; i < state.sections.length; i++) {
      const count = getCityCountInSection(state.sections[i], city.id);
      if (count > 0) {
        cardsBySection.push({ sectionIndex: i, count });
        totalCardsInDeck += count;
        if (firstSectionIndex === null) firstSectionIndex = i;
      }
    }

    const cardsInDiscard = state.discardPile.filter(
      (id) => id === city.id
    ).length;
    const cardsRemoved = state.removedCards.filter(
      (id) => id === city.id
    ).length;

    let drawsRemaining = infectionRate;
    let probMiss = 1;

    for (let i = 0; i < state.sections.length && drawsRemaining > 0; i++) {
      const section = state.sections[i];
      const sectionSize = getSectionRemainingCount(section);
      if (sectionSize === 0) continue;

      const cityCount = getCityCountInSection(section, city.id);
      const drawsFromSection = Math.min(drawsRemaining, sectionSize);

      probMiss *= probMissFromSection(sectionSize, cityCount, drawsFromSection);
      drawsRemaining -= drawsFromSection;
    }

    return {
      cityId: city.id,
      name: city.name,
      color: city.color,
      forsaken: city.forsaken ?? false,
      isHollowMen: city.isHollowMen ?? false,
      totalCopies: city.isHollowMen
        ? HOLLOW_MEN_CARD_COUNT
        : config.cardsPerCity[city.id] ?? DEFAULT_CARDS_PER_CITY,
      totalCardsInDeck,
      cardsInDiscard,
      cardsRemoved,
      probability: 1 - probMiss,
      sectionIndex: firstSectionIndex,
      cardsBySection,
    };
  });
}

export function getBottomSectionCities(state: GameState): string[] {
  return getBottomSectionCitiesExcluding(state, []);
}

export function getBottomSectionCitiesExcluding(
  state: GameState,
  excludedCityIds: string[]
): string[] {
  if (state.sections.length === 0) return [];
  const bottomSection = state.sections[state.sections.length - 1];
  const updatedSection: DeckSection = {
    ...bottomSection,
    drawnFromHere: [...bottomSection.drawnFromHere, ...excludedCityIds],
  };
  const remaining = getRemainingCards(updatedSection);
  const uniqueCities = [...new Set(remaining.map((c) => c.cityId))];
  return uniqueCities;
}

export function getDrawableCities(state: GameState): string[] {
  const allCities = new Set<string>();
  for (const section of state.sections) {
    const remaining = getRemainingCards(section);
    for (const card of remaining) {
      allCities.add(card.cityId);
    }
  }
  return [...allCities];
}

export function getTotalCardsInDeck(state: GameState): number {
  return state.sections.reduce(
    (sum, s) => sum + getSectionRemainingCount(s),
    0
  );
}

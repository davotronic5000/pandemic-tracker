import {
  createInitialDeck,
  drawCard,
  drawForsakenCard,
  epidemic,
  removeCard,
  addCardToBoxSix,
  returnCardFromBoxSix,
  normalizeGameState,
  undoLastAction,
  calculateProbabilities,
  getSectionRemainingCount,
  getCityCountInSection,
  getBottomSectionCities,
  getBottomSectionCitiesExcluding,
  getDrawableCities,
  getTotalCardsInDeck,
  getEffectiveCities,
} from "../lib/deck";
import {
  getInfectionRate,
  HOLLOW_MEN_CARD_COUNT,
  HOLLOW_MEN_ID,
} from "../lib/constants";
import { CampaignConfig, GameState } from "../lib/types";

const HOLLOW_MEN_SEED = Array(HOLLOW_MEN_CARD_COUNT).fill(HOLLOW_MEN_ID);

const testConfig: CampaignConfig = {
  cities: [
    { id: "new-york", name: "New York", color: "blue" },
    { id: "washington", name: "Washington", color: "blue" },
    { id: "london", name: "London", color: "blue" },
    { id: "jacksonville", name: "Jacksonville", color: "yellow" },
    { id: "sao-paulo", name: "São Paulo", color: "yellow" },
    { id: "lagos", name: "Lagos", color: "yellow" },
    { id: "tripoli", name: "Tripoli", color: "black" },
    { id: "cairo", name: "Cairo", color: "black" },
    { id: "istanbul", name: "Istanbul", color: "black" },
  ],
  cardsPerCity: {},
};

function binom(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  if (k === 0 || k === n) return 1;
  if (k > n - k) k = n - k;
  let result = 1;
  for (let i = 0; i < k; i++) {
    result = (result * (n - i)) / (i + 1);
  }
  return result;
}

describe("createInitialDeck", () => {
  it("creates a deck with 27 cards in 1 section", () => {
    const state = createInitialDeck(testConfig);
    expect(state.sections).toHaveLength(1);
    expect(state.sections[0].cards).toHaveLength(27);
    expect(state.sections[0].drawnFromHere).toHaveLength(0);
    expect(state.discardPile).toEqual(HOLLOW_MEN_SEED);
    expect(state.removedCards).toHaveLength(0);
    expect(state.epidemicCount).toBe(0);
    expect(state.history).toHaveLength(0);
  });

  it("creates 3 cards per city by default", () => {
    const state = createInitialDeck(testConfig);
    const nyCards = state.sections[0].cards.filter(
      (c) => c.cityId === "new-york"
    );
    expect(nyCards).toHaveLength(3);
  });

  it("respects custom card counts", () => {
    const config: CampaignConfig = {
      cities: [{ id: "test-city", name: "Test City", color: "red" }],
      cardsPerCity: { "test-city": 5 },
    };
    const state = createInitialDeck(config);
    expect(state.sections[0].cards).toHaveLength(5);
  });

  it("seeds Box 6 with pre-existing cards, removing them from the fresh deck", () => {
    const state = createInitialDeck(testConfig, [
      "new-york",
      "new-york",
      "london",
    ]);

    expect(state.boxSixCards).toEqual(["new-york", "new-york", "london"]);
    expect(getTotalCardsInDeck(state)).toBe(24);

    const nyCards = state.sections[0].cards.filter(
      (c) => c.cityId === "new-york"
    );
    expect(nyCards).toHaveLength(1);
    const londonCards = state.sections[0].cards.filter(
      (c) => c.cityId === "london"
    );
    expect(londonCards).toHaveLength(2);
  });

  it("clamps seeded Box 6 cards to the available count per city", () => {
    const config: CampaignConfig = {
      cities: [{ id: "test-city", name: "Test City", color: "red" }],
      cardsPerCity: { "test-city": 2 },
    };
    const state = createInitialDeck(config, [
      "test-city",
      "test-city",
      "test-city",
      "test-city",
    ]);

    expect(state.boxSixCards).toEqual(["test-city", "test-city"]);
    expect(state.sections[0].cards).toHaveLength(0);
  });
});

describe("drawCard", () => {
  it("draws a card from the top section and adds to discard", () => {
    const state = createInitialDeck(testConfig);
    const newState = drawCard(state, "new-york");

    expect(newState.discardPile).toEqual(["new-york", ...HOLLOW_MEN_SEED]);
    expect(getCityCountInSection(newState.sections[0], "new-york")).toBe(2);
    expect(getSectionRemainingCount(newState.sections[0])).toBe(26);
  });

  it("records the action in history", () => {
    const state = createInitialDeck(testConfig);
    const newState = drawCard(state, "new-york");

    expect(newState.history).toHaveLength(1);
    expect(newState.history[0].type).toBe("DRAW_CARD");
  });

  it("removes exhausted sections", () => {
    const config: CampaignConfig = {
      cities: [{ id: "only-city", name: "Only", color: "blue" }],
      cardsPerCity: { "only-city": 1 },
    };
    let state = createInitialDeck(config);
    state = drawCard(state, "only-city");

    expect(state.sections).toHaveLength(0);
    expect(state.discardPile).toEqual(["only-city", ...HOLLOW_MEN_SEED]);
  });

  it("returns unchanged state if city not in deck", () => {
    const state = createInitialDeck(testConfig);
    const newState = drawCard(state, "nonexistent");
    expect(newState).toBe(state);
  });

  it("draws from the topmost section containing the city", () => {
    let state = createInitialDeck(testConfig);
    state = drawCard(state, "new-york");
    state = drawCard(state, "london");

    state = epidemic(state, "cairo");

    expect(state.sections.length).toBeGreaterThanOrEqual(2);
    const topSection = state.sections[0];
    expect(
      getCityCountInSection(topSection, "new-york")
    ).toBe(1);

    state = drawCard(state, "new-york");
    expect(getCityCountInSection(state.sections[0], "new-york")).toBe(0);
  });
});

describe("epidemic", () => {
  it("creates a new top section from discard + bottom card", () => {
    let state = createInitialDeck(testConfig);
    state = drawCard(state, "new-york");
    state = drawCard(state, "london");

    const discardBefore = [...state.discardPile];
    state = epidemic(state, "cairo");

    expect(state.epidemicCount).toBe(1);
    expect(state.discardPile).toHaveLength(0);

    const topSection = state.sections[0];
    const topCityIds = topSection.cards.map((c) => c.cityId).sort();
    const expectedIds = ["cairo", ...discardBefore].sort();
    expect(topCityIds).toEqual(expectedIds);
  });

  it("draws from the bottom section", () => {
    let state = createInitialDeck(testConfig);
    state = drawCard(state, "new-york");

    state = epidemic(state, "cairo");

    const bottomSection = state.sections[state.sections.length - 1];
    expect(getCityCountInSection(bottomSection, "cairo")).toBe(2);
  });

  it("increments epidemic count", () => {
    let state = createInitialDeck(testConfig);
    state = drawCard(state, "new-york");
    state = epidemic(state, "cairo");
    expect(state.epidemicCount).toBe(1);

    state = drawCard(state, "new-york");
    state = epidemic(state, "london");
    expect(state.epidemicCount).toBe(2);
  });

  it("returns unchanged state if bottom city not available", () => {
    const state = createInitialDeck(testConfig);
    const newState = epidemic(state, "nonexistent");
    expect(newState).toBe(state);
  });

  it("removes specified cards from the discard pile before shuffling", () => {
    let state = createInitialDeck(testConfig);
    state = drawCard(state, "new-york");
    state = drawCard(state, "london");

    state = epidemic(state, "cairo", ["new-york"]);

    expect(state.removedCards).toEqual(["new-york"]);
    const topSection = state.sections[0];
    const topCityIds = topSection.cards.map((c) => c.cityId).sort();
    expect(topCityIds).toEqual(["cairo", "london", ...HOLLOW_MEN_SEED].sort());
  });

  it("can remove the newly drawn bottom card itself", () => {
    let state = createInitialDeck(testConfig);
    state = drawCard(state, "new-york");

    state = epidemic(state, "cairo", ["cairo"]);

    expect(state.removedCards).toEqual(["cairo"]);
    const topSection = state.sections[0];
    const topCityIds = topSection.cards.map((c) => c.cityId);
    expect(topCityIds).toEqual(["new-york", ...HOLLOW_MEN_SEED]);
  });

  it("undo restores discard pile and removed cards", () => {
    let state = createInitialDeck(testConfig);
    state = drawCard(state, "new-york");
    state = drawCard(state, "london");
    const beforeEpidemic = state;

    state = epidemic(state, "cairo", ["new-york"]);
    state = undoLastAction(state);

    expect(state.discardPile).toEqual(beforeEpidemic.discardPile);
    expect(state.removedCards).toEqual(beforeEpidemic.removedCards);
    expect(state.epidemicCount).toBe(beforeEpidemic.epidemicCount);
  });
});

describe("removeCard", () => {
  it("moves a card from discard to removed", () => {
    let state = createInitialDeck(testConfig);
    state = drawCard(state, "new-york");

    state = removeCard(state, "new-york");

    expect(state.discardPile).toEqual(HOLLOW_MEN_SEED);
    expect(state.removedCards).toEqual(["new-york"]);
  });

  it("records the action in history", () => {
    let state = createInitialDeck(testConfig);
    state = drawCard(state, "new-york");
    state = removeCard(state, "new-york");

    const lastAction = state.history[state.history.length - 1];
    expect(lastAction.type).toBe("REMOVE_CARD");
  });

  it("returns unchanged state if city not in discard", () => {
    const state = createInitialDeck(testConfig);
    const newState = removeCard(state, "new-york");
    expect(newState).toBe(state);
  });
});

describe("undoLastAction", () => {
  it("undoes a draw card", () => {
    let state = createInitialDeck(testConfig);
    state = drawCard(state, "new-york");
    state = undoLastAction(state);

    expect(state.discardPile).toEqual(HOLLOW_MEN_SEED);
    expect(getSectionRemainingCount(state.sections[0])).toBe(27);
    expect(getCityCountInSection(state.sections[0], "new-york")).toBe(3);
    expect(state.history).toHaveLength(0);
  });

  it("undoes an epidemic", () => {
    let state = createInitialDeck(testConfig);
    state = drawCard(state, "new-york");
    state = drawCard(state, "london");
    const beforeEpidemic = state;

    state = epidemic(state, "cairo");
    expect(state.epidemicCount).toBe(1);

    state = undoLastAction(state);
    expect(state.epidemicCount).toBe(0);
    expect(state.discardPile).toEqual(beforeEpidemic.discardPile);
    expect(state.sections.length).toBe(beforeEpidemic.sections.length);
  });

  it("undoes a remove card", () => {
    let state = createInitialDeck(testConfig);
    state = drawCard(state, "new-york");
    state = removeCard(state, "new-york");

    state = undoLastAction(state);
    expect(state.removedCards).toHaveLength(0);
    expect(state.discardPile).toContain("new-york");
  });

  it("returns unchanged state if no history", () => {
    const state = createInitialDeck(testConfig);
    const newState = undoLastAction(state);
    expect(newState).toBe(state);
  });
});

describe("getInfectionRate", () => {
  it("returns 2 for 0-2 epidemics", () => {
    expect(getInfectionRate(0)).toBe(2);
    expect(getInfectionRate(1)).toBe(2);
    expect(getInfectionRate(2)).toBe(2);
  });

  it("returns 3 for 3-4 epidemics", () => {
    expect(getInfectionRate(3)).toBe(3);
    expect(getInfectionRate(4)).toBe(3);
  });

  it("returns 4 for 5-6 epidemics", () => {
    expect(getInfectionRate(5)).toBe(4);
    expect(getInfectionRate(6)).toBe(4);
  });

  it("returns 5 for 7+ epidemics", () => {
    expect(getInfectionRate(7)).toBe(5);
    expect(getInfectionRate(10)).toBe(5);
  });
});

describe("calculateProbabilities", () => {
  it("calculates correct initial probabilities", () => {
    const state = createInitialDeck(testConfig);
    const probs = calculateProbabilities(state, testConfig);

    const nyProb = probs.find((p) => p.cityId === "new-york")!;
    expect(nyProb.totalCardsInDeck).toBe(3);
    expect(nyProb.totalCopies).toBe(3);
    expect(nyProb.sectionIndex).toBe(0);

    // P(drawing at least one NY) = 1 - C(24,2)/C(27,2)
    const expected = 1 - binom(24, 2) / binom(27, 2);
    expect(nyProb.probability).toBeCloseTo(expected, 10);
  });

  it("reports totalCopies per city, not the color group's max", () => {
    const config: CampaignConfig = {
      cities: [
        { id: "a", name: "A", color: "blue" },
        { id: "b", name: "B", color: "blue" },
      ],
      cardsPerCity: { a: 2, b: 5 },
    };
    const state = createInitialDeck(config);
    const probs = calculateProbabilities(state, config);

    const aProb = probs.find((p) => p.cityId === "a")!;
    const bProb = probs.find((p) => p.cityId === "b")!;
    expect(aProb.totalCopies).toBe(2);
    expect(aProb.totalCardsInDeck).toBe(2);
    expect(bProb.totalCopies).toBe(5);
    expect(bProb.totalCardsInDeck).toBe(5);
  });

  it("shows 0 probability for cities not in deck", () => {
    const config: CampaignConfig = {
      cities: [
        { id: "a", name: "A", color: "blue" },
        { id: "b", name: "B", color: "red" },
      ],
      cardsPerCity: { a: 3, b: 3 },
    };
    let state = createInitialDeck(config);
    state = drawCard(state, "a");
    state = drawCard(state, "a");
    state = drawCard(state, "a");

    const probs = calculateProbabilities(state, config);
    const aProb = probs.find((p) => p.cityId === "a")!;
    expect(aProb.totalCardsInDeck).toBe(0);
    expect(aProb.probability).toBe(0);
  });

  it("updates probabilities after epidemic", () => {
    let state = createInitialDeck(testConfig);
    state = drawCard(state, "new-york");
    state = drawCard(state, "london");
    state = epidemic(state, "cairo");

    const probs = calculateProbabilities(state, testConfig);

    // After epidemic: top section has 7 cards (new-york, london, cairo,
    // and the 4 Hollow Men Gather cards swept in from the discard pile)
    // Drawing 2 from 7 cards, P(new-york) = 1 - C(6,2)/C(7,2) = 1 - 15/21 = 2/7
    const nyProb = probs.find((p) => p.cityId === "new-york")!;
    expect(nyProb.probability).toBeCloseTo(2 / 7, 10);
    expect(nyProb.sectionIndex).toBe(0);

    // Washington is NOT in the top section, it's in section 1 (original)
    const waProb = probs.find((p) => p.cityId === "washington")!;
    expect(waProb.sectionIndex).toBe(1);
    // P(washington) from top section = miss (no washington in top)
    // But we only draw 2, and top has 7 cards, so we don't reach section 1
    expect(waProb.probability).toBe(0);
  });

  it("calculates cross-section probabilities", () => {
    const config: CampaignConfig = {
      cities: [
        { id: "a", name: "A", color: "blue" },
        { id: "b", name: "B", color: "red" },
      ],
      cardsPerCity: { a: 2, b: 2 },
    };
    let state = createInitialDeck(config);
    // Draw a, then epidemic with b from bottom
    state = drawCard(state, "a");
    state = epidemic(state, "b");

    // Initial: section0 = [a, a, b, b]
    // Draw a: section0 = [a(drawn), a, b, b], discard = [a, ...4 Hollow Men]
    // Epidemic: bottom draw b from section0 → remaining in section0 = [a, b]
    //   new top section = [b, a, ...4 Hollow Men] (6 cards)
    //   section0 remaining = [a, b] (2 cards)
    // infection rate = 2 (1 epidemic)
    // Draw 2 cards from the 6-card top section (doesn't reach section0)
    // P(miss a) = C(5,2)/C(6,2) = 10/15 = 2/3, P(a) = 1/3
    const probs = calculateProbabilities(state, config);
    const aProb = probs.find((p) => p.cityId === "a")!;
    expect(aProb.probability).toBeCloseTo(1 / 3, 10);
  });
});

describe("normalizeGameState", () => {
  it("patches boxSixCards onto a save made before Box 6 existed", () => {
    const state = createInitialDeck(testConfig);
    const oldSave = { ...state } as Partial<typeof state>;
    delete oldSave.boxSixCards;

    const normalized = normalizeGameState(oldSave as typeof state);
    expect(normalized.boxSixCards).toEqual([]);
  });

  it("leaves an already-current state untouched", () => {
    const state = createInitialDeck(testConfig);
    expect(normalizeGameState(state)).toBe(state);
  });
});

describe("box six", () => {
  it("moves a card from the discard pile into box six", () => {
    let state = createInitialDeck(testConfig);
    state = drawCard(state, "new-york");
    expect(state.discardPile).toEqual(["new-york", ...HOLLOW_MEN_SEED]);

    state = addCardToBoxSix(state, "new-york");
    expect(state.discardPile).toEqual(HOLLOW_MEN_SEED);
    expect(state.boxSixCards).toEqual(["new-york"]);
  });

  it("does nothing if the card isn't in the discard pile", () => {
    const state = createInitialDeck(testConfig);
    const next = addCardToBoxSix(state, "new-york");
    expect(next).toBe(state);
  });

  it("excludes boxed cards from drawable cities and probabilities", () => {
    let state = createInitialDeck(testConfig);
    // Remove all new-york cards from the deck into the discard pile, then box them.
    state = drawCard(state, "new-york");
    state = drawCard(state, "new-york");
    state = drawCard(state, "new-york");
    state = addCardToBoxSix(state, "new-york");
    state = addCardToBoxSix(state, "new-york");
    state = addCardToBoxSix(state, "new-york");

    expect(state.boxSixCards).toHaveLength(3);
    expect(getDrawableCities(state)).not.toContain("new-york");

    const probs = calculateProbabilities(state, testConfig);
    const nyProb = probs.find((p) => p.cityId === "new-york")!;
    expect(nyProb.probability).toBe(0);
    expect(nyProb.totalCardsInDeck).toBe(0);
    expect(nyProb.cardsInDiscard).toBe(0);
  });

  it("returns a boxed card to the discard pile", () => {
    let state = createInitialDeck(testConfig);
    state = drawCard(state, "new-york");
    state = addCardToBoxSix(state, "new-york");

    state = returnCardFromBoxSix(state, "new-york", "discard");
    expect(state.boxSixCards).toHaveLength(0);
    expect(state.discardPile).toEqual(["new-york", ...HOLLOW_MEN_SEED]);
  });

  it("returns a boxed card into the deck as a new top section", () => {
    let state = createInitialDeck(testConfig);
    const sectionCountBefore = state.sections.length;
    state = drawCard(state, "new-york");
    state = addCardToBoxSix(state, "new-york");

    state = returnCardFromBoxSix(state, "new-york", "deck");
    expect(state.boxSixCards).toHaveLength(0);
    expect(getTotalCardsInDeck(state)).toBe(27);
    expect(getDrawableCities(state)).toContain("new-york");
    expect(state.sections).toHaveLength(sectionCountBefore);
  });

  it("does nothing if the card isn't in box six", () => {
    const state = createInitialDeck(testConfig);
    const next = returnCardFromBoxSix(state, "new-york", "deck");
    expect(next).toBe(state);
  });

  it("undoes adding a card to box six", () => {
    let state = createInitialDeck(testConfig);
    state = drawCard(state, "new-york");
    state = addCardToBoxSix(state, "new-york");

    state = undoLastAction(state);
    expect(state.boxSixCards).toHaveLength(0);
    expect(state.discardPile).toEqual([...HOLLOW_MEN_SEED, "new-york"]);
  });

  it("undoes returning a card to the discard pile", () => {
    let state = createInitialDeck(testConfig);
    state = drawCard(state, "new-york");
    state = addCardToBoxSix(state, "new-york");
    state = returnCardFromBoxSix(state, "new-york", "discard");

    state = undoLastAction(state);
    expect(state.discardPile).toEqual(HOLLOW_MEN_SEED);
    expect(state.boxSixCards).toEqual(["new-york"]);
  });

  it("undoes returning a card to the deck", () => {
    let state = createInitialDeck(testConfig);
    const sectionCountBefore = state.sections.length;
    state = drawCard(state, "new-york");
    state = addCardToBoxSix(state, "new-york");
    state = returnCardFromBoxSix(state, "new-york", "deck");

    state = undoLastAction(state);
    expect(state.boxSixCards).toEqual(["new-york"]);
    expect(state.sections).toHaveLength(sectionCountBefore);
    expect(getTotalCardsInDeck(state)).toBe(26);
  });

  it("undoes a deck return that created a brand new section", () => {
    const config: CampaignConfig = {
      cities: [{ id: "a", name: "A", color: "blue" }],
      cardsPerCity: { a: 1 },
    };
    let state = createInitialDeck(config);
    state = drawCard(state, "a");
    state = addCardToBoxSix(state, "a");
    expect(state.sections).toHaveLength(0);

    state = returnCardFromBoxSix(state, "a", "deck");
    expect(state.sections).toHaveLength(1);

    state = undoLastAction(state);
    expect(state.sections).toHaveLength(0);
    expect(state.boxSixCards).toEqual(["a"]);
  });
});

describe("forsaken cities", () => {
  const forsakenConfig: CampaignConfig = {
    cities: testConfig.cities.map((c) =>
      c.id === "new-york" ? { ...c, forsaken: true } : c
    ),
    cardsPerCity: {},
  };

  it("marks forsaken status in calculateProbabilities", () => {
    const state = createInitialDeck(forsakenConfig);
    const probs = calculateProbabilities(state, forsakenConfig);
    const ny = probs.find((p) => p.cityId === "new-york")!;
    const wa = probs.find((p) => p.cityId === "washington")!;
    expect(ny.forsaken).toBe(true);
    expect(wa.forsaken).toBe(false);
  });

  it("moves a drawn forsaken card to the game end area instead of discard", () => {
    let state = createInitialDeck(forsakenConfig);
    state = drawForsakenCard(state, "new-york");

    expect(state.gameEndCards).toEqual(["new-york"]);
    expect(state.discardPile).toEqual(HOLLOW_MEN_SEED);
    expect(getTotalCardsInDeck(state)).toBe(26);
  });

  it("does nothing if the forsaken city has no cards left in the deck", () => {
    const state = createInitialDeck(forsakenConfig);
    const empty = { ...state, sections: [] };
    const next = drawForsakenCard(empty, "new-york");
    expect(next).toBe(empty);
  });

  it("undoes a forsaken draw", () => {
    let state = createInitialDeck(forsakenConfig);
    state = drawForsakenCard(state, "new-york");
    state = undoLastAction(state);

    expect(state.gameEndCards).toHaveLength(0);
    expect(getTotalCardsInDeck(state)).toBe(27);
    expect(getCityCountInSection(state.sections[0], "new-york")).toBe(3);
  });

  it("excludes cities from getBottomSectionCitiesExcluding", () => {
    const state = createInitialDeck(testConfig);
    const all = getBottomSectionCities(state);
    const filtered = getBottomSectionCitiesExcluding(state, [
      "new-york",
      "new-york",
      "new-york",
    ]);
    expect(all).toContain("new-york");
    expect(filtered).not.toContain("new-york");
  });

  it("sets aside forsaken bottom cards during an epidemic and infects the real one", () => {
    let state = createInitialDeck(forsakenConfig);
    state = epidemic(state, "washington", [], ["new-york"]);

    expect(state.gameEndCards).toEqual(["new-york"]);
    expect(state.discardPile).toHaveLength(0);
    expect(state.epidemicCount).toBe(1);

    const topSection = state.sections[0];
    expect(getCityCountInSection(topSection, "washington")).toBe(1);
  });

  it("undoes an epidemic with forsaken bottom cards", () => {
    let state = createInitialDeck(forsakenConfig);
    const before = state;
    state = epidemic(state, "washington", [], ["new-york"]);
    state = undoLastAction(state);

    expect(state.gameEndCards).toHaveLength(0);
    expect(state.epidemicCount).toBe(0);
    expect(state.discardPile).toEqual(before.discardPile);
    expect(getTotalCardsInDeck(state)).toBe(getTotalCardsInDeck(before));
  });

  it("resets gameEndCards for a fresh game", () => {
    const state = createInitialDeck(forsakenConfig);
    expect(state.gameEndCards).toEqual([]);
  });

  it("normalizes an old save missing gameEndCards", () => {
    const state = createInitialDeck(testConfig);
    const oldSave = { ...state } as Partial<typeof state>;
    delete oldSave.gameEndCards;

    const normalized = normalizeGameState(oldSave as typeof state);
    expect(normalized.gameEndCards).toEqual([]);
  });
});

describe("hollow men gather", () => {
  it("getEffectiveCities appends a synthetic Hollow Men Gather entry", () => {
    const effective = getEffectiveCities(testConfig);
    expect(effective).toHaveLength(testConfig.cities.length + 1);

    const hollowMen = effective.find((c) => c.id === HOLLOW_MEN_ID)!;
    expect(hollowMen.isHollowMen).toBe(true);
    expect(hollowMen.name).toBe("Hollow Men Gather");
  });

  it("seeds 4 Hollow Men Gather cards into the discard pile for every new game", () => {
    const state = createInitialDeck(testConfig);
    const hollowMenInDiscard = state.discardPile.filter(
      (id) => id === HOLLOW_MEN_ID
    );
    expect(hollowMenInDiscard).toHaveLength(HOLLOW_MEN_CARD_COUNT);
    // Not part of any deck section yet, so they don't inflate the deck count.
    expect(getTotalCardsInDeck(state)).toBe(27);
  });

  it("includes a Hollow Men Gather entry in calculateProbabilities", () => {
    const state = createInitialDeck(testConfig);
    const probs = calculateProbabilities(state, testConfig);

    const hollowMen = probs.find((p) => p.isHollowMen)!;
    expect(hollowMen).toBeDefined();
    expect(hollowMen.totalCopies).toBe(HOLLOW_MEN_CARD_COUNT);
    // Sitting in the discard pile, not yet shuffled into any section.
    expect(hollowMen.totalCardsInDeck).toBe(0);
    expect(hollowMen.probability).toBe(0);
  });

  it("cascades Hollow Men bottom draws into the reshuffled discard pile, not the game end area", () => {
    const state: GameState = {
      sections: [
        {
          id: "bottom-section",
          cards: [
            { cityId: HOLLOW_MEN_ID },
            { cityId: HOLLOW_MEN_ID },
            { cityId: "cairo" },
          ],
          drawnFromHere: [],
        },
      ],
      discardPile: [],
      removedCards: [],
      boxSixCards: [],
      gameEndCards: [],
      epidemicCount: 0,
      history: [],
    };

    const next = epidemic(state, "cairo", [], [], 2);

    expect(next.epidemicCount).toBe(1);
    expect(next.gameEndCards).toHaveLength(0);
    expect(next.discardPile).toHaveLength(0);

    const topCityIds = next.sections[0].cards.map((c) => c.cityId).sort();
    expect(topCityIds).toEqual(["cairo", HOLLOW_MEN_ID, HOLLOW_MEN_ID].sort());
  });

  it("undoes an epidemic with Hollow Men bottom draws", () => {
    const state: GameState = {
      sections: [
        {
          id: "bottom-section",
          cards: [
            { cityId: HOLLOW_MEN_ID },
            { cityId: HOLLOW_MEN_ID },
            { cityId: "cairo" },
          ],
          drawnFromHere: [],
        },
      ],
      discardPile: [],
      removedCards: [],
      boxSixCards: [],
      gameEndCards: [],
      epidemicCount: 0,
      history: [],
    };

    const afterEpidemic = epidemic(state, "cairo", [], [], 2);
    const undone = undoLastAction(afterEpidemic);

    expect(undone.epidemicCount).toBe(0);
    expect(undone.discardPile).toEqual([]);
    expect(getCityCountInSection(undone.sections[0], "cairo")).toBe(1);
    expect(getCityCountInSection(undone.sections[0], HOLLOW_MEN_ID)).toBe(2);
  });

  it("cascades a mix of forsaken and Hollow Men bottom draws in one epidemic, and undoes cleanly", () => {
    const state: GameState = {
      sections: [
        {
          id: "bottom-section",
          cards: [
            { cityId: "cairo" },
            { cityId: HOLLOW_MEN_ID },
            { cityId: "washington" },
          ],
          drawnFromHere: [],
        },
      ],
      discardPile: [],
      removedCards: [],
      boxSixCards: [],
      gameEndCards: [],
      epidemicCount: 0,
      history: [],
    };

    const next = epidemic(state, "washington", [], ["cairo"], 1);

    expect(next.gameEndCards).toEqual(["cairo"]);
    expect(next.epidemicCount).toBe(1);
    const topCityIds = next.sections[0].cards.map((c) => c.cityId).sort();
    expect(topCityIds).toEqual(["washington", HOLLOW_MEN_ID].sort());

    const undone = undoLastAction(next);
    expect(undone.gameEndCards).toHaveLength(0);
    expect(undone.epidemicCount).toBe(0);
    expect(getCityCountInSection(undone.sections[0], "cairo")).toBe(1);
    expect(getCityCountInSection(undone.sections[0], HOLLOW_MEN_ID)).toBe(1);
    expect(getCityCountInSection(undone.sections[0], "washington")).toBe(1);
  });
});

describe("utility functions", () => {
  it("getBottomSectionCities returns cities in bottom section", () => {
    const state = createInitialDeck(testConfig);
    const cities = getBottomSectionCities(state);
    expect(cities).toHaveLength(9);
  });

  it("getDrawableCities returns all cities with cards in deck", () => {
    const state = createInitialDeck(testConfig);
    const cities = getDrawableCities(state);
    expect(cities).toHaveLength(9);
  });

  it("getTotalCardsInDeck returns correct count", () => {
    let state = createInitialDeck(testConfig);
    expect(getTotalCardsInDeck(state)).toBe(27);

    state = drawCard(state, "new-york");
    expect(getTotalCardsInDeck(state)).toBe(26);
  });
});

/** Demo economy values are configuration, not monetary promises. */
export const rewards = { activity: 10, dailyGoal: 5, achievement: 20, arcadeWin: 15 } as const;
export const shopPrices: Record<string, number> = { "gift-box": 12, "paper-lantern": 15, bouquet: 12, hat: 20, scarf: 20, glasses: 20, bag: 25, outfit: 40, bookmark: 10, plane: 10, souvenir: 30 };
export const coinPacks: Record<string, { coins: number; cents: number }> = { small: { coins: 100, cents: 199 }, large: { coins: 300, cents: 499 } };

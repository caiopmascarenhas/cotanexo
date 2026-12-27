import { describe, expect, it } from "vitest";
import { key, contestMode, gameSchema, drawSchema, assess, type Game, type Draw } from "./lotteries";
import { nextVirada, viradaResultCandidates, previousRegularContest } from "./megaVirada";
import { contestHistory, contestMatchesMode, upcomingForMode } from "./contests";

const game: Game = { id: "g", mode: "megasena", contest: 3100, numbers: [1, 2, 3, 4, 5, 6], cost: 6, date: "2026-12-24", note: "", extra: "", source: "manual", createdAt: "2026-12-24" };
const draw: Draw = { mode: "megasena", contest: 3100, date: "2027-01-01", numbers: [1,2,3,4,5,6], second: [], prizes: [{ description: "6 acertos", amount: 100, winners: 1 }], nextDate: "", nextPrize: 0, accumulated: false, extra: "", source: "caixa", updatedAt: "2027-01-01" };

describe("Mega da Virada", () => {
  it("migrates saved special tickets and draws without losing identifiers", () => {
    const ticket = gameSchema.parse({ ...game, mode: "megadavirada" });
    const result = drawSchema.parse({ ...draw, mode: "megadavirada" });
    expect(ticket.mode).toBe("megasena");
    expect(ticket.id).toBe(game.id);
    expect(result.mode).toBe("megasena");
    expect(assess(ticket, result).status).toBe("won");
    expect(assess(ticket, { ...result, mode: "megadavirada" }).status).toBe("won");
    expect(assess(ticket, { ...result, contest: 3099 }).status).toBe("pending");
    expect(key("megadavirada", 3100)).toBe(key("megasena", 3100));
  });
  it("excludes special contests from the regular selection history", () => {
    expect(contestMode("megasena", 3099)).toBe("megasena");
    expect(previousRegularContest(3101)).toBe(3099);
    expect(contestHistory("megasena", { ...draw, contest: 3101 }, 1)).toEqual([3101,3099,3098,3097,3096]);
  });
  it("separates regular and Virada selection, including upcoming and history", () => {
    expect(contestMatchesMode("megasena",3100)).toBe(false);
    expect(contestMatchesMode("megadavirada",3099)).toBe(false);
    expect(contestMatchesMode("megadavirada",3100)).toBe(true);
    expect(contestMatchesMode("megasena",3099)).toBe(true);
    expect(contestMatchesMode("quina",3100)).toBe(true);
    expect(upcomingForMode("megasena",{...draw,contest:3099,nextContest:3100,nextDate:"2027-01-01"})).toBeUndefined();
    expect(upcomingForMode("megasena",{...draw,nextContest:3101,nextDate:"2027-01-05"})?.contest).toBe(3101);
    expect(contestHistory("megasena",{...draw,contest:3101},2)).toEqual([3095,3094,3093,3092,3091]);
  });
  it("identifies the published 2026 schedule without treating it as a result", () => {
    expect(nextVirada(2955, "2026-12-24")).toEqual({ year: 2026, contest: 3100, date: "2027-01-01" });
    expect(viradaResultCandidates("2026-12-24")[0].contest).toBe(2955);
  });
});

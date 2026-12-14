import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  REVIEW_CLEAR_STREAK,
  applyWeakAnswers,
  countKnownWeakWords,
  parseWeakWords,
  reviewAgainLabel,
  type WeakWord,
} from "./weakWords";

const wrong = { id: "net-1", outcome: "incorrect" as const };
const giveUp = { id: "net-2", outcome: "giveup" as const };
const correct = (id: string) => ({ id, outcome: "correct" as const });

describe("parseWeakWords", () => {
  it("returns nothing for empty or broken data", () => {
    assert.deepEqual(parseWeakWords(""), []);
    assert.deepEqual(parseWeakWords("nope"), []);
    assert.deepEqual(parseWeakWords("{}"), []);
    assert.deepEqual(parseWeakWords(JSON.stringify([{ id: "", correctStreak: 0 }])), []);
    assert.deepEqual(parseWeakWords(JSON.stringify([{ id: "a", correctStreak: REVIEW_CLEAR_STREAK }])), []);
  });

  it("keeps valid entries and drops duplicates", () => {
    const raw = JSON.stringify([
      { id: "a", correctStreak: 1 },
      { id: "a", correctStreak: 0 },
      { id: "b", correctStreak: 0 },
      { nope: true },
    ]);
    assert.deepEqual(parseWeakWords(raw), [
      { id: "a", correctStreak: 1 },
      { id: "b", correctStreak: 0 },
    ]);
  });
});

describe("applyWeakAnswers", () => {
  it("adds incorrect and give-up answers, without duplicating a word", () => {
    const once = applyWeakAnswers([], [wrong, giveUp, wrong], false);
    assert.deepEqual(once, [
      { id: "net-1", correctStreak: 0 },
      { id: "net-2", correctStreak: 0 },
    ]);
  });

  it("does not add or remove a word when it is correct outside review", () => {
    const start: WeakWord[] = [{ id: "net-1", correctStreak: 1 }];
    assert.deepEqual(applyWeakAnswers(start, [correct("net-1"), correct("other")], false), start);
  });

  it("clears a word after two correct answers in a row during review", () => {
    const start: WeakWord[] = [{ id: "net-1", correctStreak: 0 }];
    const once = applyWeakAnswers(start, [correct("net-1")], true);
    assert.deepEqual(once, [{ id: "net-1", correctStreak: 1 }]);
    const twice = applyWeakAnswers(once, [correct("net-1")], true);
    assert.deepEqual(twice, []);
  });

  it("resets the streak when the word is missed again in review", () => {
    const start: WeakWord[] = [{ id: "net-1", correctStreak: 1 }];
    assert.deepEqual(applyWeakAnswers(start, [wrong], true), [{ id: "net-1", correctStreak: 0 }]);
  });

  it("hides the review restart when none remain and shows the count otherwise", () => {
    assert.equal(reviewAgainLabel(0), null);
    assert.equal(reviewAgainLabel(2), "残りの苦手をもう一度（2語）");
  });

  it("counts only words that still exist", () => {
    const entries: WeakWord[] = [
      { id: "kept", correctStreak: 0 },
      { id: "gone", correctStreak: 1 },
    ];
    assert.equal(countKnownWeakWords(entries, new Set(["kept"])), 1);
  });
});

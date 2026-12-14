import type { QuestionOutcome } from "./types";

/** 壊れた古いデータと区別するためのキー */
export const WEAK_WORDS_STORAGE_KEY = "fi-test-app.weak-words.v1";

/** 復習でこの回数だけ連続正解すると、苦手リストから外す */
export const REVIEW_CLEAR_STREAK = 2;

const CHANGE_EVENT = "fi-weak-words-change";

export type WeakWord = {
  id: string;
  correctStreak: number;
};

export type WeakAnswer = {
  id: string;
  outcome: QuestionOutcome;
};

function notifyWeakWordsChange() {
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function subscribeWeakWords(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function readWeakWordsSnapshot(): string {
  try {
    return window.localStorage.getItem(WEAK_WORDS_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

function isWeakWord(value: unknown): value is WeakWord {
  if (!value || typeof value !== "object") return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.id === "string" &&
    entry.id.length > 0 &&
    typeof entry.correctStreak === "number" &&
    Number.isInteger(entry.correctStreak) &&
    entry.correctStreak >= 0 &&
    entry.correctStreak < REVIEW_CLEAR_STREAK
  );
}

export function parseWeakWords(raw: string): WeakWord[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const entries: WeakWord[] = [];
    for (const item of parsed) {
      if (!isWeakWord(item) || seen.has(item.id)) continue;
      seen.add(item.id);
      entries.push({ id: item.id, correctStreak: item.correctStreak });
    }
    return entries;
  } catch {
    return [];
  }
}

/**
 * 不正解とギブアップは苦手リストに入れる（連続正解は0に戻す）。
 * 復習中の正解だけ連続回数を足し、2回続いたら外す。
 * 通常の学習での正解ではリストを変えない。
 */
export function applyWeakAnswers(
  entries: readonly WeakWord[],
  records: readonly WeakAnswer[],
  inReview: boolean,
): WeakWord[] {
  const order: string[] = [];
  const streaks = new Map<string, number>();
  for (const entry of entries) {
    if (streaks.has(entry.id)) continue;
    streaks.set(entry.id, entry.correctStreak);
    order.push(entry.id);
  }

  for (const record of records) {
    if (!record.id) continue;
    if (record.outcome === "incorrect" || record.outcome === "giveup") {
      if (!streaks.has(record.id)) order.push(record.id);
      streaks.set(record.id, 0);
      continue;
    }
    if (record.outcome !== "correct" || !inReview || !streaks.has(record.id)) continue;
    const streak = (streaks.get(record.id) ?? 0) + 1;
    if (streak >= REVIEW_CLEAR_STREAK) {
      streaks.delete(record.id);
      const at = order.indexOf(record.id);
      if (at >= 0) order.splice(at, 1);
    } else {
      streaks.set(record.id, streak);
    }
  }

  return order
    .filter((id) => streaks.has(id))
    .map((id) => ({ id, correctStreak: streaks.get(id) ?? 0 }));
}

/** 復習のやり直し。残っていなければボタンを出さない */
export function reviewAgainLabel(remaining: number): string | null {
  if (remaining <= 0) return null;
  return `残りの苦手をもう一度（${remaining}語）`;
}

export function countKnownWeakWords(entries: readonly WeakWord[], knownIds: ReadonlySet<string>): number {
  let count = 0;
  const seen = new Set<string>();
  for (const entry of entries) {
    if (seen.has(entry.id) || !knownIds.has(entry.id)) continue;
    seen.add(entry.id);
    count += 1;
  }
  return count;
}

export function loadWeakWords(): WeakWord[] {
  return parseWeakWords(readWeakWordsSnapshot());
}

function saveWeakWords(entries: readonly WeakWord[]): boolean {
  try {
    window.localStorage.setItem(WEAK_WORDS_STORAGE_KEY, JSON.stringify(entries));
    notifyWeakWordsChange();
    return true;
  } catch {
    return false;
  }
}

export function recordWeakQuiz(records: readonly WeakAnswer[], inReview: boolean): boolean {
  return saveWeakWords(applyWeakAnswers(loadWeakWords(), records, inReview));
}

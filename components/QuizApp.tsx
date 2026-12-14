"use client";

import { useCallback, useState } from "react";
import type { AnsweredRecord, QuizSettings, QuizStats, WordEntry } from "@/lib/types";
import { ALL_WORDS } from "@/lib/words";
import { filterWords, pickQuizWords } from "@/lib/quiz";
import { categoryResults, saveHistoryEntry, shouldSaveFinishedSession } from "@/lib/history";
import { countKnownWeakWords, loadWeakWords, recordWeakQuiz } from "@/lib/weakWords";
import SetupScreen from "./SetupScreen";
import QuizScreen from "./QuizScreen";
import ResultScreen from "./ResultScreen";

type Screen = "setup" | "quiz" | "result";

interface RunState {
  settings: QuizSettings;
  sourcePool: WordEntry[];
  quizWords: WordEntry[];
  isRetry: boolean;
  isReview: boolean;
}

export default function QuizApp() {
  const [screen, setScreen] = useState<Screen>("setup");
  const [run, setRun] = useState<RunState | null>(null);
  const [resultData, setResultData] = useState<{
    stats: QuizStats;
    history: AnsweredRecord[];
    isReview: boolean;
    remainingWeakCount: number;
  } | null>(null);
  // key を変えて QuizScreen を強制的に再マウントし、内部状態をリセットする
  const [runKey, setRunKey] = useState(0);

  const startWithSettings = useCallback((settings: QuizSettings) => {
    const sourcePool = filterWords(ALL_WORDS, settings.difficulties, settings.categoryIds);
    const quizWords = pickQuizWords(sourcePool, settings.questionCount);
    if (quizWords.length === 0) return;
    setRun({ settings, sourcePool, quizWords, isRetry: false, isReview: false });
    setRunKey((k) => k + 1);
    setScreen("quiz");
  }, []);

  const handleFinish = useCallback((stats: QuizStats, history: AnsweredRecord[]) => {
    if (run) {
      recordWeakQuiz(
        history.map((record) => ({ id: record.word.id, outcome: record.outcome })),
        run.isReview,
      );
    }
    if (run && shouldSaveFinishedSession(history.length, run.isRetry)) {
      saveHistoryEntry({
        finishedAt: new Date().toISOString(),
        questionCount: history.length,
        correctCount: stats.correctFree + stats.correctChoice,
        incorrectCount: stats.incorrect,
        giveUpCount: stats.giveUp,
        difficulties: [...run.settings.difficulties],
        categoryCount: run.settings.categoryIds.size,
        categories: categoryResults(history),
      });
    }
    const knownIds = new Set(ALL_WORDS.map((word) => word.id));
    setResultData({
      stats,
      history,
      isReview: run?.isReview ?? false,
      remainingWeakCount: countKnownWeakWords(loadWeakWords(), knownIds),
    });
    setScreen("result");
  }, [run]);

  const handleBackToSetup = useCallback(() => {
    setScreen("setup");
  }, []);

  const handleRetryMistakes = useCallback((words: WordEntry[]) => {
    if (!run || words.length === 0) return;
    setRun({ ...run, quizWords: pickQuizWords(words, words.length), isRetry: true });
    setRunKey((k) => k + 1);
    setScreen("quiz");
  }, [run]);

  const startReview = useCallback(() => {
    const ids = new Set(loadWeakWords().map((entry) => entry.id));
    const words = ALL_WORDS.filter((word) => ids.has(word.id));
    if (words.length === 0) return;
    const categoryIds = new Set(words.map((word) => word.categoryId));
    setRun({
      settings: {
        difficulties: new Set(["easy", "medium", "hard"]),
        categoryIds,
        questionCount: words.length,
      },
      sourcePool: words,
      quizWords: pickQuizWords(words, words.length),
      isRetry: false,
      isReview: true,
    });
    setRunKey((k) => k + 1);
    setScreen("quiz");
  }, []);

  const handleRestartSame = useCallback(() => {
    if (!run) return;
    if (run.isReview) {
      startReview();
      return;
    }
    startWithSettings(run.settings);
  }, [run, startReview, startWithSettings]);

  return (
    <div className="min-h-full">
      {screen === "setup" && <SetupScreen onStart={startWithSettings} onReview={startReview} />}
      {screen === "quiz" && run && (
        <QuizScreen
          key={runKey}
          words={run.quizWords}
          sourcePool={run.sourcePool}
          onFinish={handleFinish}
          onAbort={handleBackToSetup}
          isReview={run.isReview}
        />
      )}
      {screen === "result" && resultData && (
        <ResultScreen
          stats={resultData.stats}
          history={resultData.history}
          onRestartSame={handleRestartSame}
          onRetryMistakes={handleRetryMistakes}
          onBackToSetup={handleBackToSetup}
          isRetry={run?.isRetry ?? false}
          isReview={resultData.isReview}
          remainingWeakCount={resultData.remainingWeakCount}
        />
      )}
    </div>
  );
}

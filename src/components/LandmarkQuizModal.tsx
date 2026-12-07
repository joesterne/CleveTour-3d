import React, { useEffect, useState } from 'react';
import { Award, CheckCircle2, HelpCircle, Sparkles, X, XCircle } from 'lucide-react';
import {
  LANDMARK_HISTORICAL_QUIZZES,
  LandmarkBlueprint,
} from '../data/clevelandLandmarks';
import {
  LandmarkQuizAttemptResult,
  scoreLandmarkQuizAttempt,
} from '../utils/tourLogic';

interface LandmarkQuizModalProps {
  landmark: LandmarkBlueprint | null;
  isOpen: boolean;
  existingResult?: LandmarkQuizAttemptResult;
  onClose: () => void;
  onCompleteQuiz: (result: LandmarkQuizAttemptResult) => void;
  onViewBadges?: () => void;
}

export const LandmarkQuizModal: React.FC<LandmarkQuizModalProps> = ({
  landmark,
  isOpen,
  existingResult,
  onClose,
  onCompleteQuiz,
  onViewBadges,
}) => {
  const [questionIdx, setQuestionIdx] = useState(0);
  const [selectedOptions, setSelectedOptions] = useState<number[]>([]);
  const [revealedCurrent, setRevealedCurrent] = useState(false);
  const [submittedResult, setSubmittedResult] =
    useState<LandmarkQuizAttemptResult | null>(null);

  useEffect(() => {
    if (isOpen && landmark) {
      setQuestionIdx(0);
      setSelectedOptions([]);
      setRevealedCurrent(false);
      setSubmittedResult(null);
    }
  }, [isOpen, landmark]);

  const onCloseRef = React.useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen]);

  if (!isOpen || !landmark) return null;

  const questions = LANDMARK_HISTORICAL_QUIZZES[landmark.id] || [];
  if (questions.length === 0) return null;

  const currentQuestion = questions[questionIdx];
  const currentChoice = selectedOptions[questionIdx];
  const isFinalQuestion = questionIdx === questions.length - 1;

  const handleSelectOption = (optionIdx: number) => {
    if (revealedCurrent) return;
    setSelectedOptions((prev) => {
      const next = [...prev];
      next[questionIdx] = optionIdx;
      return next;
    });
    setRevealedCurrent(true);
  };

  const handleAdvance = () => {
    if (!isFinalQuestion) {
      setQuestionIdx((idx) => idx + 1);
      setRevealedCurrent(false);
      return;
    }

    const result = scoreLandmarkQuizAttempt(
      landmark.id,
      selectedOptions,
      questions
    );
    setSubmittedResult(result);
    onCompleteQuiz(result);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Historical Arrival Quiz: ${landmark.shortTitle}`}
      data-testid="landmark-arrival-quiz-modal"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl bg-slate-900 border border-amber-500/60 rounded-2xl shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 flex items-start justify-between gap-4">
          <div>
            <div className="text-xs font-mono text-amber-400">
              Arrival Bonus Challenge · Stop 0{landmark.walkingOrder} ·{' '}
              {landmark.districtName}
            </div>
            <h3 className="text-lg font-bold text-white mt-0.5 flex items-center gap-2">
              <HelpCircle className="w-5 h-5 text-amber-400 shrink-0" />
              <span>{landmark.shortTitle} Historical Quiz</span>
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close landmark historical quiz"
            data-testid="close-quiz-modal-btn"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {submittedResult ? (
            <div
              data-testid="landmark-quiz-results-view"
              className="space-y-4 text-center py-2"
            >
              <div className="inline-flex p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300">
                <Award className="w-8 h-8" />
              </div>

              <div>
                <div className="text-xs font-mono text-emerald-400">
                  Quiz Complete · {submittedResult.correctCount} of{' '}
                  {submittedResult.totalQuestions} Correct
                </div>
                <h4 className="text-xl font-bold text-white mt-1">
                  +{submittedResult.bonusProgressPercent}% District Badge Progress
                  Earned!
                </h4>
                <p className="text-xs text-slate-300 mt-1.5 max-w-md mx-auto leading-relaxed">
                  {submittedResult.correctCount > 0
                    ? `Your historical insights for ${landmark.shortTitle} boosted your ${landmark.districtName} Passport Badge progress by +${submittedResult.bonusProgressPercent}%.`
                    : `You explored ${landmark.shortTitle}. Retake anytime to earn up to +25% bonus progress toward your district badge!`}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                {onViewBadges && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onViewBadges();
                    }}
                    data-testid="quiz-view-passport-badges-btn"
                    className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>View District Badge Progress</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  data-testid="quiz-continue-tour-btn"
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs transition-colors cursor-pointer whitespace-nowrap"
                >
                  Continue 3D Tour
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Step Indicator & Prior Attempt Note */}
              <div className="flex items-center justify-between gap-2 text-xs font-mono">
                <span className="text-sky-400">
                  Question {questionIdx + 1} of {questions.length} ·{' '}
                  {currentQuestion.eraTag}
                </span>
                {existingResult && (
                  <span className="text-emerald-400">
                    Best: {existingResult.correctCount}/
                    {existingResult.totalQuestions} (+
                    {existingResult.bonusProgressPercent}% Badge Bonus)
                  </span>
                )}
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {questions.map((q, idx) => (
                  <div
                    key={q.id}
                    className={`h-1.5 rounded-full transition-colors ${
                      idx < questionIdx
                        ? selectedOptions[idx] === q.correctIndex
                          ? 'bg-emerald-400'
                          : 'bg-rose-400'
                        : idx === questionIdx
                        ? 'bg-amber-400'
                        : 'bg-slate-800'
                    }`}
                  />
                ))}
              </div>

              <h4 className="text-base font-bold text-white leading-snug">
                {currentQuestion.question}
              </h4>

              <div className="space-y-2">
                {currentQuestion.options.map((optionText, optIdx) => {
                  const isChosen = currentChoice === optIdx;
                  const isCorrectOpt = optIdx === currentQuestion.correctIndex;

                  let btnClasses =
                    'bg-slate-950/90 border-slate-800 text-slate-200 hover:border-amber-500/60 hover:bg-slate-800/80';
                  if (revealedCurrent) {
                    if (isCorrectOpt) {
                      btnClasses =
                        'bg-emerald-500/15 border-emerald-400 text-emerald-200 font-semibold';
                    } else if (isChosen) {
                      btnClasses =
                        'bg-rose-500/15 border-rose-400 text-rose-200';
                    } else {
                      btnClasses =
                        'bg-slate-950/50 border-slate-800/80 text-slate-500';
                    }
                  }

                  return (
                    <button
                      key={optionText}
                      type="button"
                      onClick={() => handleSelectOption(optIdx)}
                      disabled={revealedCurrent}
                      data-testid={`quiz-option-${questionIdx}-${optIdx}`}
                      className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm flex items-center justify-between gap-3 transition-colors cursor-pointer ${btnClasses}`}
                    >
                      <span>{optionText}</span>
                      {revealedCurrent && isCorrectOpt && (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      )}
                      {revealedCurrent && isChosen && !isCorrectOpt && (
                        <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>

              {revealedCurrent && (
                <div
                  data-testid="quiz-answer-feedback"
                  className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200 leading-relaxed"
                >
                  <span className="font-mono font-semibold text-amber-300">
                    {currentChoice === currentQuestion.correctIndex
                      ? 'Correct (+District Bonus): '
                      : 'Historical Note: '}
                  </span>
                  {currentQuestion.explanation}
                </div>
              )}

              <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="text-xs font-medium text-slate-400 hover:text-white cursor-pointer"
                >
                  Skip Quiz
                </button>
                <button
                  type="button"
                  disabled={!revealedCurrent}
                  onClick={handleAdvance}
                  data-testid="quiz-next-btn"
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-semibold text-xs transition-colors cursor-pointer whitespace-nowrap"
                >
                  {isFinalQuestion ? 'Finish & Claim Bonus' : 'Next Question →'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

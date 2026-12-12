// frontend/src/components/WellnessCard.js
import { useState } from "react";
import {
  FaShieldAlt,
  FaCalendarCheck,
  FaSync,
  FaPlusCircle,
  FaCheck,
  FaLayerGroup,
} from "react-icons/fa";

const RISK_STYLES = {
  low: {
    badge: "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60",
    bar: "bg-emerald-500 dark:bg-emerald-400",
    label: "Low Burnout Risk",
  },
  moderate: {
    badge: "bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/60",
    bar: "bg-energetic-orange-400 dark:bg-amber-400",
    label: "Moderate Burnout Risk",
  },
  high: {
    badge: "bg-red-100 dark:bg-red-950/60 text-red-800 dark:text-red-300 border-red-200 dark:border-red-800/60",
    bar: "bg-red-500 dark:bg-red-400",
    label: "High Burnout Risk",
  },
};

export default function WellnessCard({
  wellness,
  weeklyReview,
  loading,
  onRefresh,
  onExecuteRecovery,
  onAddStackedHabit,
  hideHeader = false,
}) {
  const [busyActionId, setBusyActionId] = useState(null);
  const [appliedActions, setAppliedActions] = useState({});
  const [addingStack, setAddingStack] = useState(false);
  const [stackAdded, setStackAdded] = useState(false);

  const handleRecoveryClick = async (recovery) => {
    if (!onExecuteRecovery || appliedActions[recovery.id]) return;
    setBusyActionId(recovery.id);
    try {
      const ok = await onExecuteRecovery(recovery);
      if (ok) {
        setAppliedActions((prev) => ({ ...prev, [recovery.id]: true }));
      }
    } finally {
      setBusyActionId(null);
    }
  };

  const handleAddStackClick = async () => {
    if (!onAddStackedHabit || !weeklyReview?.habitStacking || stackAdded) return;
    setAddingStack(true);
    try {
      const ok = await onAddStackedHabit(weeklyReview.habitStacking);
      if (ok) setStackAdded(true);
    } finally {
      setAddingStack(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-blue-100/60 dark:border-slate-800 bg-white/70 dark:bg-slate-900 shadow-sm p-5">
        <div className="flex items-center gap-3 text-gray-500 dark:text-slate-300 py-8 justify-center">
          <div className="animate-spin rounded-full h-7 w-7 border-b-2 border-mint-green dark:border-mint-green-400" />
          <span className="text-sm font-medium">Running wellness &amp; weekly habit audit...</span>
        </div>
      </div>
    );
  }

  if (!wellness && !weeklyReview) return null;

  const risk = RISK_STYLES[wellness?.riskLevel] || RISK_STYLES.low;

  return (
    <div className={hideHeader ? "space-y-4" : "rounded-2xl border border-blue-100/60 dark:border-slate-800 bg-white/70 dark:bg-slate-900 shadow-sm p-5 space-y-5"}>
      {/* Header */}
      {!hideHeader && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold text-gray-800 dark:text-slate-100 flex items-center gap-2">
              <FaShieldAlt className="text-mint-green dark:text-mint-green-400" />
              Proactive Wellness &amp; Weekly Review
            </h2>
            <p className="text-sm text-gray-600 dark:text-slate-300 mt-0.5">
              Burnout shield signals, decompression blocks, and Atomic Habits stacking insights
            </p>
          </div>

          {onRefresh && (
            <button
              type="button"
              onClick={() => {
                setAppliedActions({});
                setStackAdded(false);
                onRefresh();
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white bg-mint-green hover:bg-mint-green-600 transition shadow-sm self-start sm:self-auto"
            >
              <FaSync className="w-3.5 h-3.5" />
              Refresh Audit
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Left: Burnout Shield */}
        {wellness && (
          <div className="bg-white dark:bg-slate-800/70 rounded-xl border border-teal-100 dark:border-slate-700 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-bold text-gray-800 dark:text-slate-100 text-lg">Burnout Shield</h3>
              <span
                className={`px-3 py-1 rounded-full text-xs font-semibold border ${risk.badge}`}
              >
                {risk.label}
              </span>
            </div>

            {/* Score Gauge */}
            <div>
              <div className="flex justify-between text-xs font-medium text-gray-600 dark:text-slate-300 mb-1">
                <span>Load &amp; Fatigue Index</span>
                <span>{wellness.burnoutScore}/100</span>
              </div>
              <div className="w-full h-2.5 bg-gray-100 dark:bg-slate-900 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${risk.bar}`}
                  style={{ width: `${wellness.burnoutScore}%` }}
                />
              </div>
            </div>

            <p className="text-sm text-gray-700 dark:text-slate-300 leading-relaxed">{wellness.summary}</p>

            {/* Signals */}
            {Array.isArray(wellness.signals) && wellness.signals.length > 0 && (
              <ul className="space-y-1.5 text-xs text-gray-600 dark:text-slate-300 bg-gray-50 dark:bg-slate-900/70 rounded-lg p-3">
                {wellness.signals.map((sig, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="text-teal-600 dark:text-teal-400 font-bold">•</span>
                    <span>{sig}</span>
                  </li>
                ))}
              </ul>
            )}

            {/* One-Click Recovery Actions */}
            {Array.isArray(wellness.recoveryActions) && wellness.recoveryActions.length > 0 && (
              <div className="space-y-2 pt-1">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-slate-400">
                  One-Click Recovery
                </p>
                {wellness.recoveryActions.map((rec) => {
                  const isApplied = !!appliedActions[rec.id];
                  const isBusy = busyActionId === rec.id;
                  return (
                    <button
                      key={rec.id}
                      type="button"
                      disabled={isApplied || busyActionId !== null}
                      onClick={() => handleRecoveryClick(rec)}
                      className={`w-full text-left p-3 rounded-lg border transition flex items-start justify-between gap-3 ${
                        isApplied
                          ? "border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300"
                          : "border-teal-200 dark:border-teal-800/60 bg-teal-50/40 dark:bg-teal-950/30 hover:bg-teal-50 dark:hover:bg-teal-950/50 text-gray-800 dark:text-slate-100"
                      } disabled:opacity-70`}
                    >
                      <div>
                        <div className="text-sm font-semibold">{rec.title}</div>
                        <p className="text-xs text-gray-600 dark:text-slate-300 mt-0.5">{rec.description}</p>
                      </div>
                      <span className="text-xs font-semibold px-2.5 py-1 rounded-md bg-white dark:bg-slate-900 border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-300 whitespace-nowrap">
                        {isApplied ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
                            <FaCheck /> Applied
                          </span>
                        ) : isBusy ? (
                          "Applying..."
                        ) : (
                          "Apply"
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Right: Weekly Review & Habit Stacking */}
        {weeklyReview && (
          <div className="bg-white dark:bg-slate-800/70 rounded-xl border border-blue-100 dark:border-slate-700 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-bold text-gray-800 dark:text-slate-100 text-lg flex items-center gap-2">
                <FaCalendarCheck className="text-blue-600 dark:text-blue-400" />
                7-Day Review
              </h3>
              <span className="px-3 py-1 rounded-full text-xs font-semibold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/60">
                {weeklyReview.consistencyScore}% Consistency
              </span>
            </div>

            {/* Compact Weekly Metrics */}
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2.5 rounded-lg bg-teal-50/70 dark:bg-teal-950/40">
                <div className="text-lg font-bold text-teal-700 dark:text-teal-300">
                  {weeklyReview.stats?.completedInLast7Days ?? 0}/{weeklyReview.stats?.totalHabits ?? 0}
                </div>
                <div className="text-[11px] text-gray-600 dark:text-slate-400">Habits Active</div>
              </div>
              <div className="p-2.5 rounded-lg bg-blue-50/70 dark:bg-blue-950/40">
                <div className="text-lg font-bold text-blue-700 dark:text-blue-300">
                  {weeklyReview.stats?.eventsNext7Days ?? 0}
                </div>
                <div className="text-[11px] text-gray-600 dark:text-slate-400">Events Ahead</div>
              </div>
              <div className="p-2.5 rounded-lg bg-amber-50/70 dark:bg-amber-950/40">
                <div className="text-lg font-bold text-amber-700 dark:text-amber-300">
                  {weeklyReview.stats?.avgGoalProgress ?? 0}%
                </div>
                <div className="text-[11px] text-gray-600 dark:text-slate-400">Goal Avg</div>
              </div>
            </div>

            {/* Highlights */}
            {Array.isArray(weeklyReview.highlights) && weeklyReview.highlights.length > 0 && (
              <ul className="space-y-1.5 text-sm text-gray-700 dark:text-slate-300">
                {weeklyReview.highlights.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="text-blue-500 dark:text-blue-400 font-bold">•</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            )}

            {/* Habit Stacking Audit */}
            {weeklyReview.habitStacking && (
              <div className="rounded-xl border border-mint-green-200 dark:border-teal-800/60 bg-mint-green-50/60 dark:bg-teal-950/40 p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-mint-green-800 dark:text-teal-300 flex items-center gap-1.5">
                    <FaLayerGroup />
                    Habit-Stacking Recommendation
                  </span>
                </div>
                <p className="text-sm font-semibold text-gray-800 dark:text-slate-100">
                  {weeklyReview.habitStacking.cueFormula}
                </p>
                <p className="text-xs text-gray-600 dark:text-slate-300">
                  {weeklyReview.habitStacking.rationale}
                </p>
                <button
                  type="button"
                  disabled={addingStack || stackAdded}
                  onClick={handleAddStackClick}
                  className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                    stackAdded
                      ? "bg-emerald-700 dark:bg-emerald-600 text-white"
                      : "bg-mint-green hover:bg-mint-green-600 dark:hover:bg-mint-green-500 text-white"
                  } disabled:opacity-75`}
                >
                  {stackAdded ? (
                    <>
                      <FaCheck /> Added &ldquo;{weeklyReview.habitStacking.newMicroHabit}&rdquo;
                    </>
                  ) : addingStack ? (
                    "Adding habit..."
                  ) : (
                    <>
                      <FaPlusCircle /> Add Stacked Habit ({weeklyReview.habitStacking.newMicroHabit})
                    </>
                  )}
                </button>
              </div>
            )}

            {weeklyReview.focusTheme && (
              <p className="text-xs text-gray-500 dark:text-slate-400 italic">
                Next week&apos;s theme: {weeklyReview.focusTheme}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

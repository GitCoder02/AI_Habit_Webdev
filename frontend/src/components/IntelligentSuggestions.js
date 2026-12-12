// frontend/src/components/IntelligentSuggestions.js
import React, { useState } from "react";
import {
  FaLightbulb,
  FaRunning,
  FaBullseye,
  FaCalendarAlt,
  FaHeart,
  FaChevronDown,
  FaChevronUp,
  FaSync,
  FaArrowRight,
  FaTimes,
} from "react-icons/fa";

const PriorityBadge = ({ priority }) => {
  const styles = {
    high: "bg-teal-100 dark:bg-teal-950/70 text-teal-900 dark:text-teal-300 border border-teal-300 dark:border-teal-800/60",
    medium: "bg-blue-50 dark:bg-blue-950/60 text-blue-900 dark:text-blue-300 border border-blue-200 dark:border-blue-800/50",
    low: "bg-gray-100 dark:bg-slate-800 text-gray-800 dark:text-slate-300 border border-gray-300 dark:border-slate-700",
  };

  const labels = {
    high: "High Priority",
    medium: "Medium",
    low: "Low",
  };

  return (
    <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${styles[priority] || styles.medium}`}>
      {labels[priority] || "Medium"}
    </span>
  );
};

const TypeIcon = ({ type }) => {
  const iconStyles = {
    habit: { icon: FaRunning, color: "bg-teal-50 dark:bg-teal-950/70 text-teal-800 dark:text-teal-300" },
    goal: { icon: FaBullseye, color: "bg-blue-50 dark:bg-blue-950/70 text-blue-800 dark:text-blue-300" },
    schedule: { icon: FaCalendarAlt, color: "bg-amber-50 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300" },
    motivation: { icon: FaHeart, color: "bg-emerald-50 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300" },
  };

  const { icon: Icon, color } = iconStyles[type] || iconStyles.habit;

  return (
    <div className={`flex items-center justify-center w-9 h-9 rounded-full flex-shrink-0 ${color}`}>
      <Icon className="w-4 h-4" />
    </div>
  );
};

const ACTION_LABELS = {
  habit: "Open Habits",
  goal: "Review Goals",
  schedule: "Open Calendar",
  motivation: "Open Habits",
};

const SuggestionCard = ({ suggestion, onAction, onDismiss }) => {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="bg-white dark:bg-slate-800/70 rounded-xl shadow-sm hover:shadow-md transition-shadow duration-200 p-4 border border-gray-200 dark:border-slate-700 flex flex-col justify-between gap-3">
      <div className="space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-3">
            <TypeIcon type={suggestion.type} />
            <div>
              <h3 className="text-base font-bold text-gray-900 dark:text-slate-100 leading-snug">
                {suggestion.title}
              </h3>
              <div className="mt-1 flex items-center gap-2">
                <PriorityBadge priority={suggestion.priority} />
                <span className="text-xs text-gray-500 dark:text-slate-400 capitalize">{suggestion.type}</span>
              </div>
            </div>
          </div>

          {onDismiss && (
            <button
              type="button"
              onClick={() => onDismiss(suggestion.id)}
              className="text-gray-400 dark:text-slate-400 hover:text-gray-700 dark:hover:text-slate-100 p-1 rounded-md hover:bg-gray-100 dark:hover:bg-slate-700"
              aria-label={`Dismiss ${suggestion.title}`}
              title="Dismiss suggestion"
            >
              <FaTimes className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <p className="text-sm text-gray-700 dark:text-slate-300 leading-relaxed">{suggestion.description}</p>

        {suggestion.rationale && (
          <p className="text-xs text-teal-900 dark:text-teal-200 bg-teal-50/70 dark:bg-teal-950/50 border border-transparent dark:border-teal-800/50 rounded-lg px-3 py-2">
            <span className="font-semibold">Why it helps:</span> {suggestion.rationale}
          </p>
        )}

        {suggestion.actionableSteps && suggestion.actionableSteps.length > 0 && (
          <div>
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-mint-green dark:text-mint-green-400 hover:text-mint-green-600"
            >
              <span>{expanded ? "Hide steps" : `View ${suggestion.actionableSteps.length} steps`}</span>
              {expanded ? <FaChevronUp className="w-3 h-3" /> : <FaChevronDown className="w-3 h-3" />}
            </button>

            {expanded && (
              <ol className="mt-2 space-y-1.5 list-decimal list-inside bg-gray-50 dark:bg-slate-900/70 rounded-lg p-3">
                {suggestion.actionableSteps.map((step, idx) => (
                  <li key={idx} className="text-xs text-gray-700 dark:text-slate-300">
                    {step}
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}
      </div>

      {/* Clear Action Footer */}
      <div className="pt-2 border-t border-gray-100 dark:border-slate-700 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onAction && onAction(suggestion)}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-mint-green hover:bg-mint-green-600 dark:hover:bg-mint-green-500 text-white text-xs font-semibold transition-colors"
        >
          <span>{ACTION_LABELS[suggestion.type] || "Take Action"}</span>
          <FaArrowRight className="w-3 h-3" />
        </button>

        {onDismiss && (
          <button
            type="button"
            onClick={() => onDismiss(suggestion.id)}
            className="px-3 py-1.5 rounded-lg text-xs font-medium text-gray-600 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-700"
          >
            Dismiss
          </button>
        )}
      </div>
    </div>
  );
};

export default function IntelligentSuggestions({
  suggestions = [],
  loading = false,
  onRefresh,
  onAction,
  onDismiss,
  hideHeader = false,
}) {
  const [filter, setFilter] = useState("all");

  const filteredSuggestions = suggestions.filter(
    (s) => filter === "all" || s.type === filter
  );

  const availableTypes = ["all", ...Array.from(new Set(suggestions.map((s) => s.type).filter(Boolean)))];

  if (loading) {
    return (
      <div className="flex items-center justify-center py-10 gap-3 text-gray-600 dark:text-slate-300">
        <div className="animate-spin rounded-full h-7 w-7 border-b-2 border-mint-green dark:border-mint-green-400" />
        <span className="text-sm font-medium">Preparing personalized suggestions...</span>
      </div>
    );
  }

  if (!suggestions || suggestions.length === 0) {
    return (
      <div className="text-center p-8 bg-teal-50/50 dark:bg-teal-950/30 rounded-xl border border-teal-100 dark:border-teal-800/50">
        <FaLightbulb className="w-10 h-10 text-mint-green dark:text-mint-green-400 mx-auto mb-3" />
        <p className="text-gray-800 dark:text-slate-100 font-semibold">You&apos;re all caught up!</p>
        <p className="text-gray-600 dark:text-slate-300 text-sm mt-1">
          Keep checking off your daily habits and your coach will surface fresh ideas here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {!hideHeader && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-gray-800 dark:text-slate-100 flex items-center gap-2">
              <FaLightbulb className="text-energetic-orange-400" />
              Coach Suggestions
            </h2>
            <p className="text-gray-600 dark:text-slate-300 text-sm">
              Next small moves tailored to your habits, goals, and calendar
            </p>
          </div>

          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex items-center gap-2 px-4 py-2 bg-mint-green hover:bg-mint-green-600 text-white rounded-lg text-sm font-semibold self-start sm:self-auto"
            >
              <FaSync className="w-3.5 h-3.5" />
              Refresh
            </button>
          )}
        </div>
      )}

      {/* Lightweight Pill Filter */}
      {availableTypes.length > 2 && (
        <div className="flex flex-wrap gap-2">
          {availableTypes.map((typeKey) => {
            const active = filter === typeKey;
            return (
              <button
                key={typeKey}
                type="button"
                onClick={() => setFilter(typeKey)}
                className={`px-3 py-1 rounded-full text-xs font-semibold capitalize transition-colors ${
                  active
                    ? "bg-mint-green text-white"
                    : "bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-slate-300 hover:bg-gray-200 dark:hover:bg-slate-700"
                }`}
              >
                {typeKey === "all" ? `All (${suggestions.length})` : typeKey}
              </button>
            );
          })}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {filteredSuggestions.map((suggestion) => (
          <SuggestionCard
            key={suggestion.id}
            suggestion={suggestion}
            onAction={onAction}
            onDismiss={onDismiss}
          />
        ))}
      </div>
    </div>
  );
}
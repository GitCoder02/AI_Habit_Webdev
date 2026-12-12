// frontend/src/pages/Dashboard.js
import { useEffect, useState, useCallback, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { isSameDay } from "date-fns";
import {
  FaCheck,
  FaCheckCircle,
  FaClock,
  FaFire,
  FaLightbulb,
  FaMagic,
  FaShieldAlt,
  FaSync,
  FaTimes,
} from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { useTheme } from "../context/ThemeContext";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { eventsApi, goalsApi, habitsApi, aiApi } from "../api";
import IntelligentSuggestions from "../components/IntelligentSuggestions";
import WellnessCard from "../components/WellnessCard";
import FadeIn from "../components/FadeIn";
import Modal from "../components/Modal";
import { Skeleton, SkeletonRow } from "../components/Skeleton";

const BRAND = {
  blue: "#2563EB",
  teal: "#1C7A6E",
};

const RISK_PILL = {
  low: "bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300",
  moderate: "bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300",
  high: "bg-red-100 dark:bg-red-950/70 text-red-800 dark:text-red-300",
};

function computeWeeklyTrend(habitsList = [], eventsList = []) {
  const now = new Date();
  return Array.from({ length: 7 }).map((_, i) => {
    const dayDate = new Date(now);
    dayDate.setDate(now.getDate() - (6 - i));
    dayDate.setHours(0, 0, 0, 0);
    const label = dayDate.toLocaleDateString(undefined, { weekday: "short" });

    const eventCount = eventsList.filter((ev) => {
      const evDate = new Date(ev.start);
      return evDate.toDateString() === dayDate.toDateString();
    }).length;

    const habitCount = habitsList.filter((h) => {
      if (!h.lastCompleted) return false;
      const last = new Date(h.lastCompleted);
      last.setHours(0, 0, 0, 0);
      if (dayDate > last) return false;
      const span = Math.max(1, Math.min(h.streak || 1, 7));
      const earliest = new Date(last);
      earliest.setDate(last.getDate() - (span - 1));
      return dayDate >= earliest && dayDate <= last;
    }).length;

    return {
      day: label,
      habitsCompleted: habitCount,
      events: eventCount,
    };
  });
}

export default function Dashboard() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const { isDark } = useTheme();
  const navigate = useNavigate();

  const [habits, setHabits] = useState([]);
  const [goals, setGoals] = useState([]);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [completingId, setCompletingId] = useState(null);

  // Unified Coach Hub state
  const [coachTab, setCoachTab] = useState("suggestions");
  const [intelligentSuggestions, setIntelligentSuggestions] = useState([]);
  const [dismissedIds, setDismissedIds] = useState([]);
  const [intelligentLoading, setIntelligentLoading] = useState(false);

  const [wellness, setWellness] = useState(null);
  const [weeklyReview, setWeeklyReview] = useState(null);
  const [wellnessLoading, setWellnessLoading] = useState(false);

  // Phase 2 Adaptive Schedule Conflict Resolver
  const [conflictData, setConflictData] = useState(null);
  const [conflictBannerDismissed, setConflictBannerDismissed] = useState(false);
  const [isConflictModalOpen, setIsConflictModalOpen] = useState(false);
  const [resolvingSolutionId, setResolvingSolutionId] = useState(null);

  const hasLocalConflict = (habitsList, eventsList) => {
    const today = new Date();
    const todaysEvents = (eventsList || []).filter((ev) => {
      const start = new Date(ev.start);
      const end = new Date(ev.end);
      const dayStart = new Date(today);
      dayStart.setHours(0, 0, 0, 0);
      const dayEnd = new Date(today);
      dayEnd.setHours(23, 59, 59, 999);
      return start <= dayEnd && end >= dayStart;
    });

    if (todaysEvents.length === 0) return false;

    return (habitsList || []).some((h) => {
      if (!h.preferredTime) return false;
      if (h.lastCompleted && isSameDay(new Date(h.lastCompleted), today)) return false;
      const [hh, mm] = String(h.preferredTime).split(":").map((n) => parseInt(n, 10));
      if (Number.isNaN(hh) || Number.isNaN(mm)) return false;
      const hStart = new Date(today);
      hStart.setHours(hh, mm, 0, 0);
      const hEnd = new Date(hStart.getTime() + (h.durationMinutes || 30) * 60 * 1000);
      return todaysEvents.some((ev) => hStart < new Date(ev.end) && hEnd > new Date(ev.start));
    });
  };

  const checkScheduleConflicts = useCallback(async (habitsList, eventsList) => {
    if (!hasLocalConflict(habitsList, eventsList)) {
      setConflictData(null);
      return;
    }
    try {
      const res = await aiApi.adaptSchedule({});
      if (res.data?.hasConflict) {
        setConflictData(res.data);
        setConflictBannerDismissed(false);
      } else {
        setConflictData(null);
      }
    } catch (err) {
      console.error("Failed to check schedule conflicts:", err);
    }
  }, []);

  useEffect(() => {
    if (!user) return;

    const fetchAll = async () => {
      setLoading(true);
      try {
        const [hRes, gRes, eRes] = await Promise.all([
          habitsApi.list(),
          goalsApi.list(),
          eventsApi.list(),
        ]);

        const habitsData = hRes?.data || [];
        const goalsData = gRes?.data || [];
        const eventsData = eRes?.data || [];

        setHabits(habitsData);
        setGoals(goalsData);
        setEvents(eventsData);

        // Calm conflict detection (surfaces banner without popping modal)
        checkScheduleConflicts(habitsData, eventsData);
      } catch (err) {
        console.error("Dashboard load failed:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchAll();
  }, [user, checkScheduleConflicts]);

  const fetchIntelligentSuggestionsData = useCallback(async (refresh = false) => {
    setIntelligentLoading(true);
    try {
      const response = await aiApi.intelligentSuggestions(refresh);
      const suggestions = response?.data?.suggestions || [];
      setIntelligentSuggestions(suggestions);
      if (refresh) setDismissedIds([]);
    } catch (err) {
      console.error("Failed to fetch intelligent suggestions:", err);
      setIntelligentSuggestions([]);
    } finally {
      setIntelligentLoading(false);
    }
  }, []);

  const fetchWellnessAndReview = useCallback(async (refresh = false) => {
    setWellnessLoading(true);
    try {
      const [wRes, rRes] = await Promise.all([
        aiApi.wellnessCheck(),
        aiApi.weeklyReview(refresh),
      ]);
      setWellness(wRes?.data || null);
      setWeeklyReview(rRes?.data || null);
    } catch (err) {
      console.error("Failed to fetch wellness/weekly review:", err);
    } finally {
      setWellnessLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    fetchIntelligentSuggestionsData(false);
    fetchWellnessAndReview(false);
  }, [user, fetchIntelligentSuggestionsData, fetchWellnessAndReview]);

  const handleRefreshCoach = () => {
    fetchIntelligentSuggestionsData(true);
    fetchWellnessAndReview(true);
  };

  const handleCompleteHabit = async (habit) => {
    const alreadyDone =
      habit.lastCompleted && isSameDay(new Date(habit.lastCompleted), new Date());
    if (alreadyDone || completingId) return;

    setCompletingId(habit._id);
    try {
      const res = await habitsApi.toggle(habit._id);
      const updatedHabit = res.data;
      const nextHabits = habits.map((h) => (h._id === habit._id ? updatedHabit : h));
      setHabits(nextHabits);

      const completedTodayCount = nextHabits.filter(
        (h) => h.lastCompleted && isSameDay(new Date(h.lastCompleted), new Date())
      ).length;

      let feedbackMsg = `Nice! "${updatedHabit.name}" completed (${updatedHabit.streak}-day streak)`;
      let feedbackType = "success";

      try {
        const fbRes = await aiApi.generateFeedback({
          habitName: updatedHabit.name,
          streak: updatedHabit.streak,
          bestStreak: updatedHabit.bestStreak,
          category: updatedHabit.category,
          completedTodayCount,
          totalHabits: nextHabits.length,
        });
        feedbackMsg = fbRes.data?.feedback || fbRes.data?.message || feedbackMsg;
        feedbackType = fbRes.data?.type || "success";
      } catch (fbErr) {
        console.warn("SDT feedback fallback:", fbErr);
      }

      showToast(feedbackMsg, feedbackType);
      checkScheduleConflicts(nextHabits, events);
    } catch (err) {
      console.error("Failed to complete habit:", err);
      showToast("Could not mark habit complete. Try again.", "error");
    } finally {
      setCompletingId(null);
    }
  };

  const handleApplySolution = async (solution) => {
    if (!solution?.action) return;
    setResolvingSolutionId(solution.id);
    try {
      const res = await aiApi.execute(solution.action);
      const details = res.data?.details || {};

      let updatedHabits = habits;
      let updatedEvents = events;

      if (details.habit) {
        updatedHabits = habits.map((h) =>
          h._id === details.habit._id ? details.habit : h
        );
        setHabits(updatedHabits);
      }
      if (details.event) {
        updatedEvents = [...events, details.event];
        setEvents(updatedEvents);
      }

      setIsConflictModalOpen(false);
      showToast(details.message || `Applied: ${solution.title}`, "success");

      checkScheduleConflicts(updatedHabits, updatedEvents);
    } catch (err) {
      console.error("Failed to apply conflict resolution:", err);
      showToast("Could not apply schedule recovery. Please try again.", "error");
    } finally {
      setResolvingSolutionId(null);
    }
  };

  const handleExecuteWellnessRecovery = async (recovery) => {
    if (!recovery?.action) return false;
    try {
      const res = await aiApi.execute(recovery.action);
      const details = res.data?.details || {};

      if (details.habit) {
        setHabits((prev) =>
          prev.map((h) => (h._id === details.habit._id ? details.habit : h))
        );
      }
      if (details.event) {
        setEvents((prev) => [...prev, details.event]);
      }

      showToast(details.message || `Applied: ${recovery.title}`, "success");
      return true;
    } catch (err) {
      console.error("Failed to execute wellness recovery:", err);
      showToast("Could not apply recovery action. Please try again.", "error");
      return false;
    }
  };

  const handleAddStackedHabit = async (habitStacking) => {
    if (!habitStacking?.newMicroHabit) return false;
    try {
      const res = await habitsApi.create({
        name: habitStacking.newMicroHabit,
        description: habitStacking.cueFormula || habitStacking.rationale || "",
        category: habitStacking.category || "Productivity",
        preferredTime: habitStacking.preferredTime || undefined,
        durationMinutes: 5,
      });
      setHabits((prev) => [...prev, res.data]);
      showToast(`Added stacked habit "${habitStacking.newMicroHabit}"!`, "success");
      return true;
    } catch (err) {
      console.error("Failed to add stacked habit:", err);
      showToast("Could not add stacked habit. Please try again.", "error");
      return false;
    }
  };

  const handleSuggestionAction = (suggestion) => {
    if (suggestion.type === "goal") {
      navigate("/goals");
    } else if (suggestion.type === "schedule") {
      navigate("/calendar");
    } else {
      navigate("/habits");
    }
  };

  const handleDismissSuggestion = (id) => {
    setDismissedIds((prev) => [...prev, id]);
  };

  // Derived daily metrics
  const today = new Date();
  const completedToday = habits.filter(
    (h) => h.lastCompleted && isSameDay(new Date(h.lastCompleted), today)
  ).length;
  const remainingToday = Math.max(0, habits.length - completedToday);
  const topStreak = habits.length > 0 ? Math.max(...habits.map((h) => h.streak || 0)) : 0;
  const totalGoals = goals.length;
  const upcomingEvents = events.filter((e) => new Date(e.start) > new Date()).length;
  const avgGoalProgress =
    goals.length > 0
      ? Math.round(goals.reduce((sum, g) => sum + (g.progress || 0), 0) / goals.length)
      : 0;

  const sortedHabits = useMemo(() => {
    const now = new Date();
    return [...habits].sort((a, b) => {
      const aDone = a.lastCompleted && isSameDay(new Date(a.lastCompleted), now);
      const bDone = b.lastCompleted && isSameDay(new Date(b.lastCompleted), now);
      if (aDone === bDone) return 0;
      return aDone ? 1 : -1;
    });
  }, [habits]);

  const trendData = useMemo(
    () => computeWeeklyTrend(habits, events),
    [habits, events]
  );

  const visibleSuggestions = useMemo(
    () => intelligentSuggestions.filter((s) => !dismissedIds.includes(s.id)),
    [intelligentSuggestions, dismissedIds]
  );

  const isCoachRefreshing = intelligentLoading || wellnessLoading;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6 pb-16">
      {/* Calm Welcome Header */}
      <FadeIn>
        <div
          className="rounded-2xl border border-blue-100/80 dark:border-slate-800 shadow-sm p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
          style={{
            background: isDark
              ? `
                radial-gradient(1100px 500px at 0% 0%,
                  rgba(46,196,182,0.14) 0%,
                  rgba(59,130,246,0.10) 50%,
                  rgba(15,23,42,1) 100%
                )
              `
              : `
                radial-gradient(1100px 500px at 0% 0%,
                  rgba(28,122,110,0.10) 0%,
                  rgba(37,99,235,0.06) 50%,
                  rgba(255,255,255,1) 100%
                )
              `,
          }}
        >
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-slate-100">
              Welcome back, {user?.name || "Friend"}!
            </h1>
            <p className="text-sm sm:text-base text-gray-600 dark:text-slate-300 mt-1">
              {habits.length === 0
                ? "Ready to build your first tiny daily habit?"
                : remainingToday === 0
                ? "All of today's habits are done. Great consistency!"
                : `${completedToday} of ${habits.length} habits completed today — ${remainingToday} left.`}
            </p>
          </div>
          <Link
            to="/habits"
            className="inline-flex items-center justify-center px-4 py-2.5 rounded-lg bg-mint-green hover:bg-mint-green-600 dark:hover:bg-mint-green-500 text-white text-sm font-semibold shadow-sm self-start sm:self-auto"
          >
            + Add Habit
          </Link>
        </div>
      </FadeIn>

      {/* Calm, Dismissible Schedule Conflict Banner */}
      {conflictData?.hasConflict && !conflictBannerDismissed && (
        <FadeIn>
          <div className="rounded-xl border border-amber-300 dark:border-amber-800/60 bg-energetic-orange-50 dark:bg-amber-950/40 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <p className="font-semibold text-energetic-orange-700 dark:text-amber-300 text-sm">
                Schedule heads-up for today
              </p>
              <p className="text-sm text-gray-700 dark:text-slate-200 mt-0.5">
                {conflictData.conflictDetails}
              </p>
            </div>
            <div className="flex items-center gap-2 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setIsConflictModalOpen(true)}
                className="bg-energetic-orange dark:bg-amber-600 hover:bg-energetic-orange-500 dark:hover:bg-amber-500 text-white px-4 py-2 rounded-lg text-sm font-semibold whitespace-nowrap"
              >
                Resolve Conflict
              </button>
              <button
                type="button"
                onClick={() => setConflictBannerDismissed(true)}
                className="p-2 rounded-lg text-gray-500 dark:text-slate-400 hover:text-gray-800 dark:hover:text-slate-100 hover:bg-amber-100/70 dark:hover:bg-amber-900/40"
                aria-label="Dismiss conflict notice"
              >
                <FaTimes />
              </button>
            </div>
          </div>
        </FadeIn>
      )}

      {loading ? (
        <FadeIn>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800">
              <Skeleton className="h-6 w-44 mb-4" />
              <SkeletonRow />
              <SkeletonRow />
            </div>
            <div className="grid grid-cols-2 gap-4">
              {[...Array(4)].map((_, idx) => (
                <div key={idx} className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800">
                  <Skeleton className="h-4 w-20 mb-3" />
                  <Skeleton className="h-8 w-14" />
                </div>
              ))}
            </div>
          </div>
        </FadeIn>
      ) : (
        <>
          {/* Hero Row: Today's Checkable Habits + Snapshot Tiles */}
          <FadeIn>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
              {/* Today's Habits Checklist */}
              <div className="lg:col-span-2 rounded-2xl border border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm p-5 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-xl font-bold text-gray-900 dark:text-slate-100">Today&apos;s Habits</h2>
                    {habits.length > 0 && (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-mint-green-100 dark:bg-teal-950/70 text-mint-green-800 dark:text-teal-300 border border-transparent dark:border-teal-800/60">
                        {completedToday}/{habits.length} done
                      </span>
                    )}
                  </div>
                  <Link
                    to="/habits"
                    className="text-sm font-semibold text-mint-green dark:text-mint-green-400 hover:underline"
                  >
                    Manage all &rarr;
                  </Link>
                </div>

                {sortedHabits.length === 0 ? (
                  <div className="text-center py-8 px-4 rounded-xl bg-gray-50 dark:bg-slate-800/50 border border-dashed border-gray-200 dark:border-slate-700 space-y-3">
                    <p className="text-gray-800 dark:text-slate-100 font-semibold">No daily habits yet</p>
                    <p className="text-sm text-gray-600 dark:text-slate-300 max-w-md mx-auto">
                      Start with one tiny 2-minute habit or let your AI Coach build a starter plan for you.
                    </p>
                    <div className="flex flex-wrap justify-center gap-3">
                      <Link
                        to="/onboarding"
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-mint-green hover:bg-mint-green-600 text-white text-sm font-semibold"
                      >
                        <FaMagic />
                        AI Habit Plan
                      </Link>
                      <Link
                        to="/habits"
                        className="inline-flex items-center px-4 py-2 rounded-lg bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 hover:bg-gray-100 dark:hover:bg-slate-700 text-gray-800 dark:text-slate-200 text-sm font-semibold"
                      >
                        Add Manually
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="divide-y divide-gray-100 dark:divide-slate-800">
                    {sortedHabits.map((habit) => {
                      const done =
                        habit.lastCompleted &&
                        isSameDay(new Date(habit.lastCompleted), today);
                      const isBusy = completingId === habit._id;

                      return (
                        <div
                          key={habit._id}
                          className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <button
                              type="button"
                              disabled={done || isBusy}
                              onClick={() => handleCompleteHabit(habit)}
                              aria-label={
                                done
                                  ? `${habit.name} completed today`
                                  : `Mark ${habit.name} complete`
                              }
                              className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 border transition ${
                                done
                                  ? "bg-emerald-700 dark:bg-emerald-600 border-emerald-700 dark:border-emerald-600 text-white cursor-default"
                                  : "bg-white dark:bg-slate-800 border-gray-300 dark:border-slate-600 hover:border-mint-green dark:hover:border-mint-green-400 hover:bg-mint-green-50 dark:hover:bg-teal-950/50 text-transparent hover:text-mint-green dark:hover:text-mint-green-400"
                              } disabled:opacity-80`}
                            >
                              <FaCheck className="w-3.5 h-3.5" />
                            </button>

                            <div className="min-w-0">
                              <p
                                className={`font-semibold text-sm sm:text-base truncate ${
                                  done
                                    ? "line-through text-gray-400 dark:text-slate-500"
                                    : "text-gray-900 dark:text-slate-100"
                                }`}
                              >
                                {habit.name}
                              </p>
                              <div className="flex flex-wrap items-center gap-2 mt-0.5">
                                {habit.category && (
                                  <span className="text-xs text-gray-500 dark:text-slate-400">
                                    {habit.category}
                                  </span>
                                )}
                                {habit.preferredTime && (
                                  <span className="inline-flex items-center gap-1 text-xs text-energetic-orange-700 dark:text-amber-300 bg-energetic-orange-50 dark:bg-amber-950/50 px-2 py-0.5 rounded-full">
                                    <FaClock className="w-2.5 h-2.5" />
                                    {habit.preferredTime}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 flex-shrink-0">
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                              <FaFire className="text-energetic-orange-400" />
                              {habit.streak || 0}d
                            </span>
                            {!done ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleCompleteHabit(habit)}
                                className="px-3 py-1.5 rounded-lg bg-mint-green hover:bg-mint-green-600 dark:hover:bg-mint-green-500 text-white text-xs font-semibold disabled:opacity-60"
                              >
                                {isBusy ? "Saving..." : "Done"}
                              </button>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 px-2">
                                <FaCheckCircle />
                                Done
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 2x2 Snapshot Tiles */}
              <div className="grid grid-cols-2 gap-4">
                <div className="rounded-xl border border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm p-4">
                  <h3 className="text-gray-500 dark:text-slate-400 text-xs font-semibold uppercase tracking-wide">
                    Completed Today
                  </h3>
                  <p className="text-3xl font-bold mt-2 text-mint-green dark:text-teal-400">
                    {completedToday}
                    <span className="text-lg font-medium text-gray-400 dark:text-slate-500">
                      /{habits.length}
                    </span>
                  </p>
                  <p className="text-xs text-gray-600 dark:text-slate-400 mt-1">
                    {remainingToday === 0 && habits.length > 0
                      ? "All done today"
                      : `${remainingToday} left today`}
                  </p>
                </div>

                <div className="rounded-xl border border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm p-4">
                  <h3 className="text-gray-500 dark:text-slate-400 text-xs font-semibold uppercase tracking-wide">
                    Top Streak
                  </h3>
                  <p className="text-3xl font-bold mt-2 text-energetic-orange dark:text-amber-400">
                    {topStreak}d
                  </p>
                  <p className="text-xs text-gray-600 dark:text-slate-400 mt-1">longest active</p>
                </div>

                <div className="rounded-xl border border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm p-4">
                  <h3 className="text-gray-500 dark:text-slate-400 text-xs font-semibold uppercase tracking-wide">
                    Goals Progress
                  </h3>
                  <p className="text-3xl font-bold mt-2 text-blue-600 dark:text-blue-400">
                    {avgGoalProgress}%
                  </p>
                  <p className="text-xs text-gray-600 dark:text-slate-400 mt-1">
                    {totalGoals} {totalGoals === 1 ? "goal" : "goals"}
                  </p>
                </div>

                <div className="rounded-xl border border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm p-4">
                  <h3 className="text-gray-500 dark:text-slate-400 text-xs font-semibold uppercase tracking-wide">
                    Upcoming Events
                  </h3>
                  <p className="text-3xl font-bold mt-2 text-indigo-700 dark:text-indigo-400">
                    {upcomingEvents}
                  </p>
                  <p className="text-xs text-gray-600 dark:text-slate-400 mt-1">on calendar</p>
                </div>
              </div>
            </div>
          </FadeIn>

          {/* Unified AI Coach Hub */}
          <FadeIn>
            <div className="rounded-2xl border border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm p-5 space-y-4">
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 border-b border-gray-100 dark:border-slate-800 pb-4">
                <div>
                  <h2 className="text-xl font-bold text-gray-900 dark:text-slate-100">Your AI Coach</h2>
                  <p className="text-sm text-gray-600 dark:text-slate-300">
                    Actionable coaching ideas, burnout protection, and weekly habit stacking
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCoachTab("suggestions")}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
                      coachTab === "suggestions"
                        ? "bg-mint-green text-white"
                        : "bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-slate-300 hover:bg-gray-200 dark:hover:bg-slate-700"
                    }`}
                  >
                    <FaLightbulb />
                    Suggestions ({visibleSuggestions.length})
                  </button>

                  <button
                    type="button"
                    onClick={() => setCoachTab("wellness")}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
                      coachTab === "wellness"
                        ? "bg-mint-green text-white"
                        : "bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-slate-300 hover:bg-gray-200 dark:hover:bg-slate-700"
                    }`}
                  >
                    <FaShieldAlt />
                    Wellness &amp; Weekly Audit
                    {wellness?.riskLevel && (
                      <span
                        className={`ml-1 px-2 py-0.5 rounded-full text-[11px] font-semibold capitalize ${
                          coachTab === "wellness"
                            ? "bg-white/20 text-white"
                            : RISK_PILL[wellness.riskLevel] || RISK_PILL.low
                        }`}
                      >
                        {wellness.riskLevel}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={isCoachRefreshing}
                    onClick={handleRefreshCoach}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-gray-50 dark:hover:bg-slate-700 text-gray-800 dark:text-slate-200 text-xs sm:text-sm font-semibold disabled:opacity-60"
                    aria-label="Refresh AI Coach"
                  >
                    <FaSync className={`w-3.5 h-3.5 ${isCoachRefreshing ? "animate-spin" : ""}`} />
                    Refresh
                  </button>
                </div>
              </div>

              {coachTab === "suggestions" ? (
                <IntelligentSuggestions
                  hideHeader
                  suggestions={visibleSuggestions}
                  loading={intelligentLoading}
                  onAction={handleSuggestionAction}
                  onDismiss={handleDismissSuggestion}
                />
              ) : (
                <WellnessCard
                  hideHeader
                  wellness={wellness}
                  weeklyReview={weeklyReview}
                  loading={wellnessLoading}
                  onExecuteRecovery={handleExecuteWellnessRecovery}
                  onAddStackedHabit={handleAddStackedHabit}
                />
              )}
            </div>
          </FadeIn>

          {/* 7-Day Consistency & Schedule Chart */}
          <FadeIn>
            <div className="rounded-2xl border border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm p-5">
              <div className="mb-4">
                <h2 className="text-xl font-bold text-gray-900 dark:text-slate-100">
                  Weekly Consistency &amp; Schedule
                </h2>
                <p className="text-sm text-gray-600 dark:text-slate-300">
                  Daily habit completions alongside calendar events over the last 7 days
                </p>
              </div>
              <ResponsiveContainer width="100%" height={260}>
                <LineChart data={trendData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke={isDark ? "#1e293b" : "#e5e7eb"} strokeDasharray="3 3" />
                  <XAxis
                    dataKey="day"
                    tick={{ fill: isDark ? "#94a3b8" : "#4b5563" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: isDark ? "#94a3b8" : "#4b5563" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? "#0f172a" : "#ffffff",
                      borderRadius: 12,
                      border: isDark ? "1px solid #334155" : "1px solid #e5e7eb",
                      boxShadow: "0 4px 14px rgba(0,0,0,0.12)",
                      color: isDark ? "#f1f5f9" : "#111827",
                    }}
                    labelStyle={{ color: isDark ? "#f1f5f9" : "#111827", fontWeight: 600 }}
                  />
                  <Legend wrapperStyle={{ color: isDark ? "#cbd5e1" : "#374151" }} />
                  <Line
                    name="Habits Completed"
                    type="monotone"
                    dataKey="habitsCompleted"
                    stroke={isDark ? "#2EC4B6" : BRAND.teal}
                    strokeWidth={3}
                    dot={{ r: 3, fill: isDark ? "#2EC4B6" : BRAND.teal }}
                    activeDot={{
                      r: 5,
                      fill: isDark ? "#2EC4B6" : BRAND.teal,
                      stroke: isDark ? "#0f172a" : "#ffffff",
                      strokeWidth: 2,
                    }}
                  />
                  <Line
                    name="Calendar Events"
                    type="monotone"
                    dataKey="events"
                    stroke={isDark ? "#60A5FA" : BRAND.blue}
                    strokeWidth={2.5}
                    dot={{ r: 2.5, fill: isDark ? "#60A5FA" : BRAND.blue }}
                    activeDot={{
                      r: 5,
                      fill: isDark ? "#60A5FA" : BRAND.blue,
                      stroke: isDark ? "#0f172a" : "#ffffff",
                      strokeWidth: 2,
                    }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </FadeIn>
        </>
      )}

      {/* Phase 2: Adaptive Schedule Conflict Resolver Modal (User-Triggered) */}
      <Modal
        isOpen={isConflictModalOpen && !!conflictData?.hasConflict}
        onClose={() => setIsConflictModalOpen(false)}
        ariaLabel="Resolve schedule conflict"
      >
        {conflictData && (
          <div className="space-y-4">
            <div>
              <span className="inline-block px-2.5 py-0.5 rounded-full bg-energetic-orange-100 dark:bg-amber-950/60 text-energetic-orange-700 dark:text-amber-300 text-xs font-semibold">
                Adaptive Schedule Coach
              </span>
              <h2 className="text-xl font-bold text-gray-800 dark:text-slate-100 mt-2">
                Keep Your Streak Without Burnout
              </h2>
              <p className="text-sm text-gray-600 dark:text-slate-300 mt-1">
                {conflictData.conflictDetails}
              </p>
            </div>

            <div className="space-y-3">
              {(conflictData.solutions || []).map((sol) => (
                <button
                  key={sol.id}
                  type="button"
                  disabled={resolvingSolutionId !== null}
                  onClick={() => handleApplySolution(sol)}
                  className="w-full text-left p-3.5 rounded-xl border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800/70 hover:border-mint-green dark:hover:border-mint-green-400 hover:bg-mint-green-50 dark:hover:bg-teal-950/40 transition disabled:opacity-60"
                >
                  <div className="font-semibold text-gray-800 dark:text-slate-100 text-sm">
                    {resolvingSolutionId === sol.id ? "Applying..." : sol.title}
                  </div>
                  <p className="text-xs text-gray-600 dark:text-slate-300 mt-1">{sol.description}</p>
                </button>
              ))}
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setIsConflictModalOpen(false)}
                className="px-4 py-2 text-sm rounded-lg bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-700 dark:text-slate-200 font-medium"
              >
                Decide Later
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

// backend/services/wellnessService.js
// Phase 4: Proactive Wellness, Burnout Shield & Weekly Habit-Stacking Audit

const Habit = require("../models/Habit");
const Goal = require("../models/Goal");
const Event = require("../models/Event");
const { generateText } = require("./geminiClient");
const cache = require("../utils/cache");

const USE_GEMINI = process.env.USE_GEMINI === "true";

function startOfDay(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function parseJsonSafe(rawText) {
  if (!rawText || typeof rawText !== "string") return null;
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    return null;
  }
}

/**
 * Find the earliest open decompression window (default 45 min) today or tomorrow (09:00-20:00).
 */
function findDecompressionSlot(events = [], durationMinutes = 45) {
  const now = new Date();

  for (let dayOffset = 0; dayOffset < 2; dayOffset++) {
    const day = new Date(now);
    day.setDate(now.getDate() + dayOffset);

    const windowStart = new Date(day);
    windowStart.setHours(9, 0, 0, 0);
    const windowEnd = new Date(day);
    windowEnd.setHours(20, 0, 0, 0);

    let cursor = new Date(windowStart);
    if (dayOffset === 0 && now > cursor) {
      const rounded = new Date(now);
      const mins = rounded.getMinutes();
      rounded.setMinutes(mins < 30 ? 30 : 0, 0, 0);
      if (mins >= 30) rounded.setHours(rounded.getHours() + 1);
      cursor = rounded;
    }

    while (cursor.getTime() + durationMinutes * 60 * 1000 <= windowEnd.getTime()) {
      const slotEnd = new Date(cursor.getTime() + durationMinutes * 60 * 1000);
      const overlaps = events.some((ev) => {
        const s = new Date(ev.start);
        const e = new Date(ev.end);
        return cursor < e && slotEnd > s;
      });

      if (!overlaps) {
        const dayLabel = dayOffset === 0 ? "Today" : "Tomorrow";
        const timeLabel = `${cursor.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} - ${slotEnd.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
        return {
          startIso: cursor.toISOString(),
          endIso: slotEnd.toISOString(),
          label: `${dayLabel}, ${timeLabel}`,
        };
      }

      cursor = new Date(cursor.getTime() + 30 * 60 * 1000);
    }
  }

  // Fallback tomorrow evening if completely packed
  const fallbackStart = new Date(now);
  fallbackStart.setDate(now.getDate() + 1);
  fallbackStart.setHours(19, 0, 0, 0);
  const fallbackEnd = new Date(fallbackStart.getTime() + durationMinutes * 60 * 1000);
  return {
    startIso: fallbackStart.toISOString(),
    endIso: fallbackEnd.toISOString(),
    label: "Tomorrow, 7:00 PM - 7:45 PM",
  };
}

/**
 * Analyze burnout risk from dense calendar days, broken streaks, and high-pressure goals.
 */
async function runWellnessCheck(userId) {
  const now = new Date();
  const todayStart = startOfDay(now);
  const sevenDaysAhead = new Date(todayStart.getTime() + 7 * 24 * 60 * 60 * 1000);
  const fourDaysAgo = new Date(now.getTime() - 4 * 24 * 60 * 60 * 1000);

  const [habits, goals, events] = await Promise.all([
    Habit.find({ user: userId }).lean(),
    Goal.find({ userId, isCompleted: { $ne: true }, status: { $ne: "Completed" } }).lean(),
    Event.find({
      user: userId,
      start: { $lte: sevenDaysAhead },
      end: { $gte: todayStart },
    }).lean(),
  ]);

  // 1. Dense calendar days (>= 4 events or >= 5 hours scheduled)
  const dayBuckets = {};
  for (const ev of events) {
    const start = new Date(ev.start);
    const end = new Date(ev.end);
    const key = start.toDateString();
    if (!dayBuckets[key]) {
      dayBuckets[key] = { date: start.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }), count: 0, hours: 0 };
    }
    dayBuckets[key].count += 1;
    const durHrs = Math.max(0.5, (end - start) / (1000 * 60 * 60));
    dayBuckets[key].hours += durHrs;
  }
  const denseDays = Object.values(dayBuckets).filter((d) => d.count >= 4 || d.hours >= 5);

  // 2. Broken / struggling streaks
  const strugglingHabits = habits.filter((h) => {
    const last = h.lastCompleted ? new Date(h.lastCompleted) : null;
    const lostStreak = (h.streak || 0) === 0 && (h.bestStreak || 0) > 0;
    const stale = last && last < fourDaysAgo;
    return lostStreak || stale;
  });

  // 3. Overdue / high-pressure goals
  const pressuredGoals = goals.filter((g) => {
    if (!g.targetDate) return false;
    const daysLeft = Math.ceil((new Date(g.targetDate) - now) / (1000 * 60 * 60 * 24));
    return daysLeft <= 3 && (g.progress || 0) < 60;
  });

  // Compute burnout score (0-100)
  let burnoutScore = 12; // baseline load
  burnoutScore += Math.min(35, denseDays.length * 14);
  burnoutScore += Math.min(30, strugglingHabits.length * 12);
  burnoutScore += Math.min(25, pressuredGoals.length * 13);
  if (habits.length >= 7) burnoutScore += 8;
  burnoutScore = Math.max(5, Math.min(100, Math.round(burnoutScore)));

  const riskLevel =
    burnoutScore >= 70 ? "high" : burnoutScore >= 35 ? "moderate" : "low";

  const signals = [];
  if (denseDays.length > 0) {
    signals.push(
      `${denseDays.length} high-load day(s) ahead (e.g., ${denseDays[0].date}: ${denseDays[0].count} events, ${denseDays[0].hours.toFixed(1)}h)`
    );
  }
  if (strugglingHabits.length > 0) {
    signals.push(
      `${strugglingHabits.length} habit(s) showing streak fatigue (e.g., "${strugglingHabits[0].name}")`
    );
  }
  if (pressuredGoals.length > 0) {
    signals.push(
      `${pressuredGoals.length} urgent goal(s) with <60% progress due within 3 days`
    );
  }
  if (signals.length === 0) {
    signals.push("Workload and habit cadence look balanced over the next 7 days.");
  }

  const decompressionSlot = findDecompressionSlot(events, 45);
  const recoveryActions = [
    {
      id: "block_decompression",
      title: `Block 45m Decompression (${decompressionSlot.label})`,
      description:
        "Protect an unscheduled recovery block on your calendar to reset focus and lower cognitive load.",
      action: {
        action: "block_decompression",
        payload: decompressionSlot,
      },
    },
  ];

  if (strugglingHabits.length > 0) {
    const targetHabit = strugglingHabits[0];
    recoveryActions.push({
      id: "lighten_habit",
      title: `Lighten "${targetHabit.name}" to 3x/week`,
      description:
        "Reduce frequency temporarily so consistency stays sustainable while energy recovers.",
      action: {
        action: "reduce_frequency",
        payload: { habitId: targetHabit._id, to: "3/week" },
      },
    });
  }

  let summary =
    riskLevel === "high"
      ? "Your schedule and streak pressure signal elevated burnout risk. Protecting a decompression block today will help restore momentum."
      : riskLevel === "moderate"
      ? "A few pressure points are building up. Taking one small proactive reset will keep your habits sustainable."
      : "Your energy and schedule look well-paced. Keep protecting small recovery windows to stay ahead of fatigue.";

  if (USE_GEMINI) {
    try {
      const prompt = `You are a proactive burnout-prevention coach.
User wellness signals:
- Burnout Score: ${burnoutScore}/100 (${riskLevel} risk)
- Signals: ${signals.join(" | ")}
- Proposed decompression slot: ${decompressionSlot.label}

Write a warm, grounded 1-2 sentence wellness summary explaining what to prioritize to prevent burnout.
Return ONLY valid JSON: { "summary": "..." }`;

      const resp = await generateText(prompt, {
        temperature: 0.55,
        maxOutputTokens: 180,
        response_mime_type: "application/json",
      });
      const parsed = parseJsonSafe(resp?.text);
      if (parsed && typeof parsed.summary === "string" && parsed.summary.trim()) {
        summary = parsed.summary.trim();
      }
    } catch (err) {
      console.warn("[wellnessService] Gemini wellness summary failed, using fallback:", err.message);
    }
  }

  return {
    burnoutScore,
    riskLevel,
    signals,
    summary,
    recoveryActions,
    checkedAt: new Date().toISOString(),
  };
}

/**
 * Generate a 7-day consistency summary and an Atomic Habits habit-stacking recommendation.
 */
async function generateWeeklyReview(userId, options = {}) {
  const cacheKey = `weekly-review:${userId}`;
  if (!options.skipCache && cache.has(cacheKey)) {
    return cache.get(cacheKey);
  }

  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const sevenDaysAhead = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  const [habits, goals, events] = await Promise.all([
    Habit.find({ user: userId }).lean(),
    Goal.find({ userId }).lean(),
    Event.find({
      user: userId,
      start: { $gte: sevenDaysAgo, $lte: sevenDaysAhead },
    }).lean(),
  ]);

  const totalHabits = habits.length;
  const activeHabits = habits.filter((h) => (h.streak || 0) > 0).length;
  const completedInLast7Days = habits.filter(
    (h) => h.lastCompleted && new Date(h.lastCompleted) >= sevenDaysAgo
  ).length;

  const eventsLast7Days = events.filter((e) => new Date(e.start) < now).length;
  const eventsNext7Days = events.filter((e) => new Date(e.start) >= now).length;

  const avgGoalProgress =
    goals.length > 0
      ? Math.round(goals.reduce((sum, g) => sum + (g.progress || 0), 0) / goals.length)
      : 0;
  const completedGoals = goals.filter((g) => g.isCompleted).length;

  const consistencyScore =
    totalHabits > 0
      ? Math.min(
          100,
          Math.round(
            (completedInLast7Days / totalHabits) * 65 +
              (activeHabits / totalHabits) * 35
          )
        )
      : 0;

  const sortedByStreak = [...habits].sort(
    (a, b) => (b.streak || 0) - (a.streak || 0) || (b.bestStreak || 0) - (a.bestStreak || 0)
  );
  const anchorHabit = sortedByStreak[0];
  const anchorName = anchorHabit ? anchorHabit.name : "Morning Coffee / Water";

  let review = {
    consistencyScore,
    stats: {
      totalHabits,
      activeHabits,
      completedInLast7Days,
      eventsLast7Days,
      eventsNext7Days,
      avgGoalProgress,
      completedGoals,
    },
    highlights: [
      totalHabits > 0
        ? `You stayed active on ${activeHabits} of ${totalHabits} habits (${consistencyScore}% weekly consistency).`
        : "No habits tracked yet—add 1 starter habit to anchor your weekly rhythm.",
      `You have ${eventsNext7Days} calendar event(s) upcoming vs. ${eventsLast7Days} in the past 7 days.`,
      goals.length > 0
        ? `Goals are averaging ${avgGoalProgress}% progress (${completedGoals} completed).`
        : "Set a 30-day goal to align your daily habits with a clear milestone.",
    ],
    habitStacking: {
      anchorHabit: anchorName,
      newMicroHabit: "2-Minute Priority Reset",
      category: "Productivity",
      preferredTime: anchorHabit?.preferredTime || "08:30",
      cueFormula: `After I finish "${anchorName}", I will spend 2 minutes writing my #1 priority for the day.`,
      rationale:
        "Stacking a 2-minute action onto an already-consistent habit uses existing neural cues instead of willpower.",
    },
    focusTheme:
      consistencyScore >= 70
        ? "Protect your strongest anchor streak and layer one tiny 2-minute upgrade onto it."
        : "Shrink friction this week: focus on completing just one anchor habit daily.",
    generatedAt: new Date().toISOString(),
  };

  if (USE_GEMINI) {
    try {
      const habitSummary =
        habits.length > 0
          ? habits
              .slice(0, 6)
              .map((h) => `${h.name} (streak:${h.streak || 0}, best:${h.bestStreak || 0})`)
              .join(", ")
          : "None yet";

      const prompt = `You are an Atomic Habits strategist running a Weekly Review & Habit-Stacking Audit.
Stats:
- Habits (${totalHabits} total, ${activeHabits} active, ${completedInLast7Days} done this week): ${habitSummary}
- Consistency score: ${consistencyScore}%
- Calendar events: ${eventsLast7Days} last 7d, ${eventsNext7Days} next 7d
- Goals avg progress: ${avgGoalProgress}%
- Best anchor habit: "${anchorName}"

Return ONLY valid JSON:
{
  "highlights": ["Concise win or observation 1", "Concise observation 2", "Concise observation 3"],
  "habitStacking": {
    "anchorHabit": "${anchorName}",
    "newMicroHabit": "Short 2-4 word micro-habit name",
    "category": "One of: Health, Fitness, Mindfulness, Learning, Work, Productivity, Other",
    "cueFormula": "After I [anchor habit], I will [2-minute new micro-habit].",
    "rationale": "One sentence explaining why this stack fits their week."
  },
  "focusTheme": "One motivating sentence for next week's focus."
}`;

      const resp = await generateText(prompt, {
        temperature: 0.65,
        maxOutputTokens: 550,
        response_mime_type: "application/json",
      });

      const parsed = parseJsonSafe(resp?.text);
      if (parsed) {
        if (Array.isArray(parsed.highlights) && parsed.highlights.length > 0) {
          review.highlights = parsed.highlights.slice(0, 3);
        }
        if (parsed.habitStacking && parsed.habitStacking.newMicroHabit && parsed.habitStacking.cueFormula) {
          review.habitStacking = {
            ...review.habitStacking,
            ...parsed.habitStacking,
          };
        }
        if (typeof parsed.focusTheme === "string" && parsed.focusTheme.trim()) {
          review.focusTheme = parsed.focusTheme.trim();
        }
      }
    } catch (err) {
      console.warn("[wellnessService] Gemini weekly review failed, using fallback:", err.message);
    }
  }

  cache.set(cacheKey, review, { ttl: 1000 * 60 * 15 }); // 15 min cache
  return review;
}

module.exports = {
  runWellnessCheck,
  generateWeeklyReview,
};

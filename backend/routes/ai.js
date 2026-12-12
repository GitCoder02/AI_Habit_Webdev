// backend/routes/ai.js
const express = require("express");
const path = require("path");
const router = express.Router();

// Auth middleware
let requireAuth;
try {
  requireAuth = require(path.join(__dirname, "..", "middleware", "authMiddleware"));
  if (requireAuth && requireAuth.default && typeof requireAuth.default === "function") {
    requireAuth = requireAuth.default;
  }
} catch (e) {
  console.warn("[routes/ai] auth middleware not found, falling back to no-auth for dev:", e.message);
  requireAuth = (req, res, next) => next();
}

// Models (may throw if not present; we handle gracefully later)
let Habit, Goal, Event;
try { Habit = require("../models/Habit"); } catch (e) { Habit = null; }
try { Goal = require("../models/Goal"); } catch (e) { Goal = null; }
try { Event = require("../models/Event"); } catch (e) { Event = null; }

const geminiClient = require("../services/geminiClient");
const { LRUCache } = require("lru-cache");

// NEW: Import Phase 1 AI Coach Service
const aiCoachService = require("../services/aiCoachService");
const wellnessService = require("../services/wellnessService");

// Feature flag and cache
const USE_GEMINI = process.env.USE_GEMINI === "true";
const geminiCache = new LRUCache({
  max: 500,
  ttl: 1000 * 60 * 60, // 1h cache
});

/**
 * Helpers
 */
const startOfDay = (d) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};

const isSameDay = (d1, d2) => {
  if (!d1 || !d2) return false;
  const a = new Date(d1);
  const b = new Date(d2);
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
};

const wasYesterday = (d) => {
  if (!d) return false;
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  return isSameDay(d, yesterday);
};

const daysUntil = (d) => {
  if (!d) return Infinity;
  const now = startOfDay(new Date());
  const target = startOfDay(new Date(d));
  const ms = target - now;
  return Math.ceil(ms / (1000 * 60 * 60 * 24));
};

/**
 * Use Gemini to generate explanation + score.
 * Returns { explanation, score }
 */
async function generateSuggestionWithLLM(shortContext, suggestionTitle) {
  if (!USE_GEMINI) {
    return {
      explanation: "Quick tip: stay consistent and start small.",
      score: 0.6,
    };
  }

  try {
    const rawKey = `${suggestionTitle} | ${shortContext}`.slice(0, 800);
    const cacheKey = `gemini:${rawKey}`;
    if (geminiCache.has(cacheKey)) return geminiCache.get(cacheKey);

    const prompt = `
You are a supportive productivity coach.
Context: ${shortContext}
Task: Write a concise, positive explanation (1-2 sentences) for the suggestion "${suggestionTitle}".
Also include a priority score between 0.5 (low) and 1.0 (high), e.g. {"explanation":"...", "score":0.72}.
Return either a short JSON object or plain text (we will parse both).
`;

    const resp = await geminiClient.generateText(prompt, {
      temperature: 0.5,
      maxOutputTokens: 150,
      response_mime_type: "application/json",
    });

    let textOut = "";
    if (resp && typeof resp === "object" && typeof resp.text === "string") {
      textOut = resp.text;
    } else if (typeof resp === "string") {
      textOut = resp;
    } else if (resp && resp.raw && typeof resp.raw === "object") {
      try {
        const cand = resp.raw.candidates?.[0]?.content?.parts?.[0]?.text;
        if (cand) textOut = cand;
      } catch (e) {
        textOut = "";
      }
    }

    let out;
    try {
      out = JSON.parse(textOut);
    } catch {
      const lines = textOut.split("\n").map((l) => l.trim()).filter(Boolean);
      out = { explanation: lines.slice(0, 2).join(" "), score: 0.65 };
    }

    const result = {
      explanation: out.explanation || (textOut ? textOut.trim() : "Quick tip: keep going!"),
      score: typeof out.score === "number" ? out.score : 0.65,
    };

    geminiCache.set(cacheKey, result);
    return result;
  } catch (err) {
    console.warn("Gemini LLM call failed:", err?.message || err);
    return {
      explanation: "Quick tip: keep going, you're doing well!",
      score: 0.6,
    };
  }
}

/**
 * GET /api/ai/suggestions
 * Your existing endpoint - unchanged
 */
router.get("/suggestions", requireAuth, async (req, res) => {
  try {
    const userId = (req.user && (req.user.id || req.user._id)) || req.query.userId;
    if (!userId) {
      return res.status(400).json({ error: "userId required (auth or ?userId=... for dev)" });
    }

    // fetch data
    const [habits, goals, events] = await Promise.all([
      Habit ? Habit.find({ user: userId }).lean() : Promise.resolve([]),
      Goal ? Goal.find({ userId: userId }).lean() : Promise.resolve([]),
      Event ? Event.find({ user: userId }).lean() : Promise.resolve([]),
    ]);

    const suggestions = [];
    const today = new Date();

    // 1) Habit suggestions
    for (const h of habits) {
      const last = h.lastCompleted ? new Date(h.lastCompleted) : null;
      if (!last) {
        const title = `Start small: make '${h.name}' easier to start`;
        const { explanation, score } = await generateSuggestionWithLLM(
          `habit: ${h.name}, streak:${h.streak || 0}, best:${h.bestStreak || 0}`,
          title
        );
        suggestions.push({
          id: `habit-never-${h._id}`,
          type: "habit",
          habitId: h._id,
          score,
          title,
          explanation,
          actions: [
            {
              action: "reduce_frequency",
              payload: { habitId: h._id, to: "3/week" },
            },
            {
              action: "reschedule",
              payload: { habitId: h._id, suggestedTime: "18:00" },
            },
          ],
          tags: ["start-small", "motivation"],
        });
      } else if (!isSameDay(last, today) && !wasYesterday(last)) {
        const title = `Streak broken for '${h.name}' — try a smaller step`;
        const { explanation, score } = await generateSuggestionWithLLM(
          `habit: ${h.name}, streak:${h.streak || 0}, lastCompleted:${h.lastCompleted}`,
          title
        );
        suggestions.push({
          id: `habit-broken-${h._id}`,
          type: "habit",
          habitId: h._id,
          score,
          title,
          explanation,
          actions: [
            {
              action: "reduce_frequency",
              payload: { habitId: h._id, to: "3/week" },
            },
            {
              action: "reschedule",
              payload: { habitId: h._id, suggestedTime: "19:00" },
            },
          ],
          tags: ["streak", "reschedule"],
        });
      }
    }

    // 2) Goal suggestions
    for (const g of goals) {
      const dUntil = daysUntil(g.targetDate || g.dueDate || g.target);
      const progress = typeof g.progress === "number" ? g.progress : (g.progressPercent ? g.progressPercent : 0);
      if (dUntil <= 7 && (progress === undefined || progress < 50)) {
        const title = `Urgent: focus on '${g.title || g.name}' (deadline approaching)`;
        const { explanation, score } = await generateSuggestionWithLLM(
          `goal: ${g.title || g.name}, progress:${progress || 0}, targetDate:${g.targetDate || g.dueDate || ""}`,
          title
        );
        suggestions.push({
          id: `goal-urgent-${g._id}`,
          type: "goal",
          goalId: g._id,
          score,
          title,
          explanation,
          actions: [
            {
              action: "create_microtask",
              payload: {
                goalId: g._id,
                text: "Do the first subtask for this goal",
              },
            },
            { action: "prioritize_goal", payload: { goalId: g._id } },
          ],
          tags: ["goal", "deadline"],
        });
      }
    }

    // 3) Focus window suggestions
    const now = new Date();
    const lookDays = 7;
    const busyByDayHour = {};

    for (let i = 0; i < lookDays; i++) {
      const d = new Date(now);
      d.setDate(now.getDate() + i);
      const key = d.toISOString().substring(0, 10);
      busyByDayHour[key] = Array(24).fill(0);
    }

    for (const ev of events) {
      try {
        const s = new Date(ev.start);
        const e = new Date(ev.end);
        let cur = new Date(s);
        while (cur < e) {
          const key = cur.toISOString().substring(0, 10);
          const hr = cur.getHours();
          if (busyByDayHour[key] && Number.isInteger(hr) && hr >= 0 && hr < 24)
            busyByDayHour[key][hr] = busyByDayHour[key][hr] + 1;
          cur.setHours(cur.getHours() + 1);
        }
      } catch (e) {
        console.warn("Invalid event date skipped:", ev);
      }
    }

    const peakHours = [];
    for (let i = 0; i < lookDays; i++) {
      const d = new Date(now);
      d.setDate(now.getDate() + i);
      const key = d.toISOString().substring(0, 10);
      const counts = busyByDayHour[key];
      if (!counts) continue;

      const candidateBlocks = [];
      for (let h = 8; h <= 18; h++) {
        const next = (h + 1) < 24 ? counts[h + 1] : 0;
        const score = (counts[h] || 0) + next;
        candidateBlocks.push({ hour: h, score });
      }

      candidateBlocks.sort((a, b) => a.score - b.score);
      const best = candidateBlocks[0];
      if (best) {
        peakHours.push({
          day: key,
          startHour: best.hour,
          endHour: best.hour + 2,
          score: best.score,
        });
      }
    }

    if (peakHours.length > 0) {
      const nextDay = peakHours[0];
      const title = `Focus window suggestion: ${nextDay.startHour}:00 - ${nextDay.endHour}:00 on ${nextDay.day}`;
      const { explanation, score } = await generateSuggestionWithLLM(
        `Available focus block: ${nextDay.startHour}:00-${nextDay.endHour}:00 on ${nextDay.day}`,
        title
      );
      suggestions.push({
        id: `focus-window-${nextDay.day}-${nextDay.startHour}`,
        type: "focus",
        score,
        title,
        explanation,
        actions: [
          {
            action: "suggest_block",
            payload: {
              date: nextDay.day,
              startHour: nextDay.startHour,
              endHour: nextDay.endHour,
            },
          },
        ],
        tags: ["focus", "calendar"],
      });
    }

    res.json({
      suggestions,
      meta: {
        generatedAt: new Date().toISOString(),
        count: suggestions.length,
      },
    });
  } catch (err) {
    console.error("AI suggestions error:", err);
    res.status(500).json({ error: "Failed to generate suggestions" });
  }
});

/**
 * POST /api/ai/execute
 * Your existing endpoint - unchanged
 */
router.post("/execute", requireAuth, async (req, res) => {
  try {
    const userId = (req.user && (req.user.id || req.user._id)) || req.body.userId;
    if (!userId) return res.status(400).json({ error: "userId required" });

    const { action } = req.body;
    if (!action || !action.action) return res.status(400).json({ error: "action required" });

    if (action.action === "reschedule") {
      const { habitId, suggestedTime } = action.payload || {};
      if (!habitId) return res.status(400).json({ error: "habitId required for reschedule" });
      if (!Habit) return res.status(500).json({ error: "Habit model not available on server" });

      const update = {};
      if (suggestedTime) update.preferredTime = suggestedTime;

      const habit = await Habit.findOneAndUpdate(
        { _id: habitId, user: userId },
        { $set: update },
        { new: true }
      ).lean();
      if (!habit) return res.status(404).json({ error: "Habit not found or not owned by user" });

      return res.json({ ok: true, details: { habit } });
    }

    if (action.action === "reduce_frequency") {
      const { habitId, to } = action.payload || {};
      if (!habitId) return res.status(400).json({ error: "habitId required for reduce_frequency" });
      if (!Habit) return res.status(500).json({ error: "Habit model not available on server" });

      const update = { frequency: to || "3/week" };
      const habit = await Habit.findOneAndUpdate(
        { _id: habitId, user: userId },
        { $set: update },
        { new: true }
      ).lean();
      if (!habit) return res.status(404).json({ error: "Habit not found or not owned by user" });

      return res.json({ ok: true, details: { habit } });
    }

    if (action.action === "create_microtask") {
      const { goalId, text } = action.payload || {};
      if (!goalId) return res.status(400).json({ error: "goalId required for create_microtask" });
      if (!Goal) return res.status(500).json({ error: "Goal model not available on server" });

      const goal = await Goal.findOne({ _id: goalId, userId: userId });
      if (!goal) return res.status(404).json({ error: "Goal not found or not owned by user" });

      goal.microtasks = goal.microtasks || [];
      goal.microtasks.push({
        text: text || "New microtask (from AI)",
        createdAt: new Date(),
        done: false,
      });
      await goal.save();

      return res.json({ ok: true, details: { goalId: goal._id, microtasks: goal.microtasks } });
    }

    if (action.action === "suggest_block") {
      const { date, startHour, endHour } = action.payload || {};
      if (!date || startHour == null || endHour == null)
        return res.status(400).json({ error: "date, startHour, endHour required for suggest_block" });
      if (!Event) return res.status(500).json({ error: "Event model not available on server" });

      const startIso = new Date(`${date}T${String(startHour).padStart(2, "0")}:00:00`).toISOString();
      const endIso = new Date(`${date}T${String(endHour).padStart(2, "0")}:00:00`).toISOString();

      const ev = await Event.create({
        user: userId,
        title: "Focus Block (AI suggestion)",
        start: startIso,
        end: endIso,
        meta: { autoCreatedBy: "ai-suggestions" },
      });

      return res.json({ ok: true, details: { event: ev } });
    }

    if (action.action === "micro_version") {
      const { habitId } = action.payload || {};
      if (!habitId) return res.status(400).json({ error: "habitId required for micro_version" });
      if (!Habit) return res.status(500).json({ error: "Habit model not available on server" });

      const habit = await Habit.findOne({ _id: habitId, user: userId });
      if (!habit) return res.status(404).json({ error: "Habit not found or not owned by user" });

      const today = new Date();
      if (!isSameDay(habit.lastCompleted, today)) {
        habit.streak = wasYesterday(habit.lastCompleted) ? (habit.streak || 0) + 1 : 1;
        if (habit.streak > (habit.bestStreak || 0)) {
          habit.bestStreak = habit.streak;
        }
        habit.lastCompleted = today;
        await habit.save();
      }

      return res.json({
        ok: true,
        details: {
          habit,
          message: `Completed 2-minute micro-version of "${habit.name}"! Streak preserved.`,
        },
      });
    }

    if (action.action === "replan_tomorrow") {
      const { habitId, suggestedTime } = action.payload || {};
      if (!habitId) return res.status(400).json({ error: "habitId required for replan_tomorrow" });
      if (!Habit || !Event) return res.status(500).json({ error: "Models not available on server" });

      const habit = await Habit.findOne({ _id: habitId, user: userId }).lean();
      if (!habit) return res.status(404).json({ error: "Habit not found or not owned by user" });

      const [hh, mm] = String(suggestedTime || habit.preferredTime || "09:00")
        .split(":")
        .map((n) => parseInt(n, 10) || 0);
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      tomorrow.setHours(hh, mm, 0, 0);
      const duration = habit.durationMinutes || 30;
      const end = new Date(tomorrow.getTime() + duration * 60 * 1000);

      const ev = await Event.create({
        user: userId,
        title: `Habit Recovery: ${habit.name}`,
        description: `Replanned from today's schedule conflict`,
        category: habit.category || "Productivity",
        start: tomorrow,
        end,
        meta: { autoCreatedBy: "adapt-schedule", habitId: habit._id },
      });

      return res.json({ ok: true, details: { event: ev, habit } });
    }

    if (action.action === "block_decompression") {
      const { startIso, endIso, label } = action.payload || {};
      if (!startIso || !endIso) {
        return res.status(400).json({ error: "startIso and endIso required for block_decompression" });
      }
      if (!Event) return res.status(500).json({ error: "Event model not available on server" });

      const ev = await Event.create({
        user: userId,
        title: "Decompression & Recharge Break",
        description: `Proactive Burnout Shield recovery window (${label || "45m reset"})`,
        category: "Mindfulness",
        start: new Date(startIso),
        end: new Date(endIso),
        meta: { autoCreatedBy: "wellness-shield" },
      });

      return res.json({
        ok: true,
        details: {
          event: ev,
          message: `Blocked decompression time (${label || "45m break"}) on your calendar.`,
        },
      });
    }

    return res.status(400).json({ error: "Unknown action type" });
  } catch (err) {
    console.error("ai execute error:", err);
    return res.status(500).json({ error: "Failed to execute action" });
  }
});

// ============================================================================
// PHASE 1: NEW INTELLIGENT SUGGESTIONS ENDPOINT
// ============================================================================

/**
 * GET /api/ai/intelligent-suggestions
 * Advanced AI-powered suggestions using deep context analysis
 */
router.get("/intelligent-suggestions", requireAuth, async (req, res) => {
  try {
    const userId = req.user?.id || req.user?._id;

    if (!userId) {
      return res.status(401).json({ error: "User not authenticated" });
    }

    console.log(`[GET /api/ai/intelligent-suggestions] userId=${userId}`);

    // Generate intelligent suggestions using Phase 1 service
    const result = await aiCoachService.generateIntelligentSuggestions(userId, {
      skipCache: req.query.refresh === "true",
    });

    return res.json({
      success: true,
      ...result,
    });
  } catch (error) {
    console.error("[GET /api/ai/intelligent-suggestions] Error:", error);
    return res.status(500).json({
      error: "Failed to generate intelligent suggestions",
      message: error.message,
    });
  }
});

// ============================================================================
// ROADMAP PHASE 1-3 ENDPOINTS
// ============================================================================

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

function parseTimeOnDate(dateObj, hhmm) {
  const [hStr, mStr] = String(hhmm || "").split(":");
  const h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  if (Number.isNaN(h) || Number.isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return null;
  }
  const d = new Date(dateObj);
  d.setHours(h, m, 0, 0);
  return d;
}

function formatTimeHHMM(d) {
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function findFreeSlotsForDate(targetDate, busyIntervals, durationMinutes = 30) {
  const slots = [];
  const dayStart = new Date(targetDate);
  dayStart.setHours(6, 0, 0, 0);
  const dayEnd = new Date(targetDate);
  dayEnd.setHours(22, 0, 0, 0);

  const now = new Date();
  const isToday = isSameDay(targetDate, now);
  let cursor = new Date(dayStart);

  if (isToday && now > cursor) {
    // Round up to next 30-minute boundary
    const rounded = new Date(now);
    const mins = rounded.getMinutes();
    rounded.setMinutes(mins < 30 ? 30 : 0, 0, 0);
    if (mins >= 30) rounded.setHours(rounded.getHours() + 1);
    cursor = rounded;
  }

  while (cursor.getTime() + durationMinutes * 60 * 1000 <= dayEnd.getTime()) {
    const slotEnd = new Date(cursor.getTime() + durationMinutes * 60 * 1000);
    const overlaps = busyIntervals.some(
      (b) => cursor < b.end && slotEnd > b.start
    );
    if (!overlaps) {
      slots.push({
        startTime: formatTimeHHMM(cursor),
        endTime: formatTimeHHMM(slotEnd),
        label: `${cursor.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} - ${slotEnd.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`,
      });
    }
    cursor = new Date(cursor.getTime() + 30 * 60 * 1000);
  }

  return slots;
}

/**
 * PHASE 1: POST /api/ai/generate-habit-plan
 * Identity-based goal decomposer using Atomic Habits + Two-Minute Rule
 */
router.post("/generate-habit-plan", requireAuth, async (req, res) => {
  try {
    const { identityGoal } = req.body || {};
    if (!identityGoal || !String(identityGoal).trim()) {
      return res.status(400).json({ error: "identityGoal is required" });
    }

    const goalText = String(identityGoal).trim();
    const cacheKey = `habit-plan:${goalText.toLowerCase()}`;
    if (geminiCache.has(cacheKey)) {
      return res.json(geminiCache.get(cacheKey));
    }

    const fallbackHabits = [
      {
        name: "2-Minute Morning Anchor",
        description: `Take 2 minutes right after waking up to reinforce "${goalText}" with one tiny starter action.`,
        category: "Productivity",
        preferredTime: "07:30",
        durationMinutes: 5,
      },
      {
        name: "Daily Focused Sprint",
        description: `Spend 15 distraction-free minutes practicing a core skill aligned with becoming: ${goalText}.`,
        category: "Learning",
        preferredTime: "09:00",
        durationMinutes: 15,
      },
      {
        name: "Evening Identity Check-In",
        description: "Write one sentence reviewing today's win and lay out tomorrow's environment cue.",
        category: "Mindfulness",
        preferredTime: "21:00",
        durationMinutes: 5,
      },
    ];

    let habits = fallbackHabits;

    if (USE_GEMINI) {
      try {
        const prompt = `You are an Atomic Habits coach applying Identity-Based Habits and the Two-Minute Rule.
User identity goal: "${goalText}"

Generate 4 concrete, starter-friendly daily habits that prove this identity to the user.
Return ONLY valid JSON matching:
{
  "habits": [
    {
      "name": "Short habit name (3-6 words)",
      "description": "Two-Minute Rule starter version + clear cue (1-2 sentences)",
      "category": "One of: Health, Fitness, Mindfulness, Learning, Work, Productivity, Other",
      "preferredTime": "HH:mm in 24h format e.g. 08:00",
      "durationMinutes": 15
    }
  ]
}`;

        const resp = await geminiClient.generateText(prompt, {
          temperature: 0.7,
          maxOutputTokens: 900,
          response_mime_type: "application/json",
        });

        const parsed = parseJsonSafe(resp?.text);
        if (parsed && Array.isArray(parsed.habits) && parsed.habits.length > 0) {
          const valid = parsed.habits
            .filter((h) => h && h.name && h.description)
            .slice(0, 5)
            .map((h) => ({
              name: String(h.name).trim(),
              description: String(h.description).trim(),
              category: h.category || "Productivity",
              preferredTime: /^\d{2}:\d{2}$/.test(String(h.preferredTime || ""))
                ? h.preferredTime
                : "08:00",
              durationMinutes: Number(h.durationMinutes) || 15,
            }));
          if (valid.length > 0) habits = valid;
        }
      } catch (err) {
        console.warn("[generate-habit-plan] Gemini failed, using fallback:", err.message);
      }
    }

    const payload = { identityGoal: goalText, habits };
    geminiCache.set(cacheKey, payload);
    return res.json(payload);
  } catch (error) {
    console.error("[POST /api/ai/generate-habit-plan] Error:", error);
    return res.status(500).json({ error: "Failed to generate habit plan" });
  }
});

/**
 * PHASE 2: POST /api/ai/adapt-schedule
 * Detects habit/event schedule conflicts and proposes 3 recovery options
 */
router.post("/adapt-schedule", requireAuth, async (req, res) => {
  try {
    const userId = req.user?.id || req.user?._id;
    if (!userId) return res.status(401).json({ error: "User not authenticated" });

    const { habitId, date, externalEvents = [] } = req.body || {};
    const targetDate = date ? new Date(date) : new Date();
    const dayStart = startOfDay(targetDate);
    const dayEnd = new Date(dayStart);
    dayEnd.setHours(23, 59, 59, 999);

    const habitQuery = { user: userId };
    if (habitId) habitQuery._id = habitId;

    const [habits, dbEvents] = await Promise.all([
      Habit ? Habit.find(habitQuery).lean() : Promise.resolve([]),
      Event
        ? Event.find({
            user: userId,
            start: { $lte: dayEnd },
            end: { $gte: dayStart },
          }).lean()
        : Promise.resolve([]),
    ]);

    const normalizedExternal = Array.isArray(externalEvents)
      ? externalEvents
          .map((e) => ({
            title: e.title || e.summary || "Calendar Event",
            start: new Date(e.start),
            end: new Date(e.end),
          }))
          .filter((e) => !Number.isNaN(e.start.getTime()) && !Number.isNaN(e.end.getTime()))
      : [];

    const allEvents = [
      ...dbEvents.map((e) => ({
        _id: e._id,
        title: e.title,
        start: new Date(e.start),
        end: new Date(e.end),
      })),
      ...normalizedExternal,
    ].filter((e) => e.start <= dayEnd && e.end >= dayStart);

    const conflicts = [];
    for (const h of habits) {
      if (!h.preferredTime) continue;
      // Skip already completed today
      if (isSameDay(targetDate, new Date()) && isSameDay(h.lastCompleted, new Date())) {
        continue;
      }

      const hStart = parseTimeOnDate(targetDate, h.preferredTime);
      if (!hStart) continue;
      const duration = h.durationMinutes || 30;
      const hEnd = new Date(hStart.getTime() + duration * 60 * 1000);

      const hit = allEvents.find((ev) => hStart < ev.end && hEnd > ev.start);
      if (hit) {
        conflicts.push({
          habit: h,
          event: hit,
          habitWindow: `${formatTimeHHMM(hStart)} - ${formatTimeHHMM(hEnd)}`,
          eventWindow: `${formatTimeHHMM(hit.start)} - ${formatTimeHHMM(hit.end)}`,
        });
      }
    }

    if (conflicts.length === 0) {
      return res.json({
        hasConflict: false,
        conflicts: [],
        conflictDetails: "No schedule conflicts detected for today.",
        freeSlots: findFreeSlotsForDate(targetDate, allEvents, 30).slice(0, 5),
        solutions: [],
      });
    }

    const primary = conflicts[0];
    const duration = primary.habit.durationMinutes || 30;
    const freeSlots = findFreeSlotsForDate(targetDate, allEvents, duration);
    const bestSlot = freeSlots[0];

    const conflictDetails = `"${primary.habit.name}" (${primary.habitWindow}) overlaps with "${primary.event.title}" (${primary.eventWindow}).`;

    let solutions = [
      {
        id: "reschedule",
        actionType: "reschedule",
        title: bestSlot
          ? `Reschedule to ${bestSlot.label}`
          : "Reschedule to Evening (20:00)",
        description: bestSlot
          ? `Move "${primary.habit.name}" to your open ${bestSlot.label} window today so you keep full momentum.`
          : `Shift "${primary.habit.name}" to 20:00 after today's calendar clears.`,
        action: {
          action: "reschedule",
          payload: {
            habitId: primary.habit._id,
            suggestedTime: bestSlot ? bestSlot.startTime : "20:00",
          },
        },
      },
      {
        id: "micro_version",
        actionType: "micro_version",
        title: "Do a 2-Minute Micro-Version",
        description: `Shrink "${primary.habit.name}" to a 2-minute version right before or after "${primary.event.title}" to protect your streak without stress.`,
        action: {
          action: "micro_version",
          payload: { habitId: primary.habit._id },
        },
      },
      {
        id: "replan_tomorrow",
        actionType: "replan_tomorrow",
        title: "Skip Guilt-Free & Replan Tomorrow",
        description: `Protect your energy today and auto-block ${primary.habit.preferredTime} tomorrow for "${primary.habit.name}".`,
        action: {
          action: "replan_tomorrow",
          payload: {
            habitId: primary.habit._id,
            suggestedTime: primary.habit.preferredTime,
          },
        },
      },
    ];

    if (USE_GEMINI) {
      try {
        const slotSummary = freeSlots.slice(0, 4).map((s) => s.label).join(", ") || "20:00 later tonight";
        const prompt = `You are an adaptive habit coach resolving a calendar clash to prevent all-or-nothing streak loss.
Conflict: ${conflictDetails}
Habit streak: ${primary.habit.streak || 0} days
Available free slots today: ${slotSummary}

Return ONLY valid JSON with exactly 3 tailored solutions in this order (1=reschedule, 2=2-minute micro-version, 3=skip & replan tomorrow):
{
  "conflictDetails": "Concise 1-sentence empathetic summary of the conflict",
  "solutions": [
    { "title": "Short action title", "description": "Specific, encouraging 1-2 sentence recovery plan" },
    { "title": "Short action title", "description": "Specific 2-minute version of '${primary.habit.name}'" },
    { "title": "Short action title", "description": "Guilt-free reset and tomorrow block plan" }
  ]
}`;

        const resp = await geminiClient.generateText(prompt, {
          temperature: 0.6,
          maxOutputTokens: 600,
          response_mime_type: "application/json",
        });

        const parsed = parseJsonSafe(resp?.text);
        if (parsed && Array.isArray(parsed.solutions) && parsed.solutions.length === 3) {
          solutions = solutions.map((sol, idx) => ({
            ...sol,
            title: parsed.solutions[idx]?.title || sol.title,
            description: parsed.solutions[idx]?.description || sol.description,
          }));
        }
      } catch (err) {
        console.warn("[adapt-schedule] Gemini failed, using deterministic solutions:", err.message);
      }
    }

    return res.json({
      hasConflict: true,
      conflicts: conflicts.map((c) => ({
        habitId: c.habit._id,
        habitName: c.habit.name,
        habitWindow: c.habitWindow,
        eventTitle: c.event.title,
        eventWindow: c.eventWindow,
      })),
      conflictDetails,
      freeSlots: freeSlots.slice(0, 6),
      solutions,
    });
  } catch (error) {
    console.error("[POST /api/ai/adapt-schedule] Error:", error);
    return res.status(500).json({ error: "Failed to adapt schedule" });
  }
});

/**
 * PHASE 3: POST /api/ai/generate-feedback
 * Self-Determination Theory (Competence, Autonomy, Relatedness) feedback on habit completion
 */
router.post("/generate-feedback", requireAuth, async (req, res) => {
  try {
    const { achievementContext = {} } = req.body || {};
    const {
      habitName = "your habit",
      streak = 1,
      bestStreak = 1,
      category = "Personal",
      completedTodayCount = 1,
      totalHabits = 1,
    } = achievementContext;

    const pillars = ["Competence", "Autonomy", "Relatedness"];
    const pillar = pillars[streak % pillars.length];

    const fallbackByPillar = {
      Competence: `You just proved your capability with "${habitName}" (${streak}-day streak)! That deliberate rep builds real momentum.`,
      Autonomy: `You chose to show up for "${habitName}" on your own terms today—${completedTodayCount}/${totalHabits} done and counting.`,
      Relatedness: `Every rep of "${habitName}" aligns you with the person you're becoming and the people who count on your best self.`,
    };

    let feedback = fallbackByPillar[pillar];

    if (USE_GEMINI) {
      try {
        const prompt = `You are a motivational coach grounded in Self-Determination Theory (SDT: Competence, Autonomy, Relatedness).
User just completed habit: "${habitName}" (Category: ${category})
Current streak: ${streak} days (Best: ${bestStreak} days)
Daily progress: ${completedTodayCount} of ${totalHabits} habits completed today
Primary SDT pillar to emphasize: ${pillar}

Write ONE punchy, warm, psychologically grounded feedback message (max 28 words, no hashtags, max 1 emoji).
Return ONLY valid JSON:
{ "feedback": "...", "pillar": "${pillar}" }`;

        const resp = await geminiClient.generateText(prompt, {
          temperature: 0.75,
          maxOutputTokens: 160,
          response_mime_type: "application/json",
        });

        const parsed = parseJsonSafe(resp?.text);
        if (parsed && typeof parsed.feedback === "string" && parsed.feedback.trim()) {
          feedback = parsed.feedback.trim();
        }
      } catch (err) {
        console.warn("[generate-feedback] Gemini failed, using SDT fallback:", err.message);
      }
    }

    return res.json({
      feedback,
      message: feedback,
      pillar,
      type: "success",
    });
  } catch (error) {
    console.error("[POST /api/ai/generate-feedback] Error:", error);
    return res.status(500).json({ error: "Failed to generate motivational feedback" });
  }
});

// ============================================================================
// ROADMAP PHASE 4: PROACTIVE WELLNESS, BURNOUT SHIELD & WEEKLY REVIEW
// ============================================================================

/**
 * POST /api/ai/wellness-check
 * Analyzes burnout/overload signals and proposes one-click recovery actions
 */
router.post("/wellness-check", requireAuth, async (req, res) => {
  try {
    const userId = req.user?.id || req.user?._id;
    if (!userId) return res.status(401).json({ error: "User not authenticated" });

    const result = await wellnessService.runWellnessCheck(userId);
    return res.json(result);
  } catch (error) {
    console.error("[POST /api/ai/wellness-check] Error:", error);
    return res.status(500).json({ error: "Failed to run wellness check" });
  }
});

/**
 * GET /api/ai/weekly-review
 * 7-day consistency summary + Atomic Habits habit-stacking recommendation
 */
router.get("/weekly-review", requireAuth, async (req, res) => {
  try {
    const userId = req.user?.id || req.user?._id;
    if (!userId) return res.status(401).json({ error: "User not authenticated" });

    const result = await wellnessService.generateWeeklyReview(userId, {
      skipCache: req.query.refresh === "true",
    });
    return res.json(result);
  } catch (error) {
    console.error("[GET /api/ai/weekly-review] Error:", error);
    return res.status(500).json({ error: "Failed to generate weekly review" });
  }
});

module.exports = router;
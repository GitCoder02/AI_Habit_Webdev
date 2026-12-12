// frontend/src/pages/Onboarding.js
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { aiApi, habitsApi } from "../api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import Card from "../components/Card";

const PRESET_IDENTITIES = [
  "A fit, energized morning person",
  "A calm, deeply focused developer",
  "A consistent daily reader and learner",
];

export default function Onboarding() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [hasExistingHabits, setHasExistingHabits] = useState(false);
  const [identityGoal, setIdentityGoal] = useState("");
  const [generatedHabits, setGeneratedHabits] = useState([]);
  const [selectedIndexes, setSelectedIndexes] = useState([]);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let mounted = true;
    habitsApi
      .list()
      .then((res) => {
        if (mounted && Array.isArray(res.data) && res.data.length > 0) {
          setHasExistingHabits(true);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (!identityGoal.trim()) {
      setError("Describe who you want to become so AI can tailor your starter habits.");
      return;
    }

    setError("");
    setGenerating(true);
    try {
      const res = await aiApi.generateHabitPlan(identityGoal.trim());
      const habits = Array.isArray(res.data?.habits) ? res.data.habits : [];
      setGeneratedHabits(habits);
      setSelectedIndexes(habits.map((_, idx) => idx));
    } catch (err) {
      console.error("Failed to generate habit plan:", err);
      setError("Could not generate your habit plan. Please try again.");
    } finally {
      setGenerating(false);
    }
  };

  const toggleIndex = (idx) => {
    setSelectedIndexes((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  const updateGeneratedHabit = (idx, field, value) => {
    setGeneratedHabits((prev) =>
      prev.map((h, i) => (i === idx ? { ...h, [field]: value } : h))
    );
  };

  const handleSaveHabits = async () => {
    const chosen = generatedHabits.filter((_, idx) => selectedIndexes.includes(idx));
    if (chosen.length === 0) {
      setError("Select at least one starter habit, or skip to continue.");
      return;
    }

    setError("");
    setSaving(true);
    try {
      await Promise.all(
        chosen.map((h) =>
          habitsApi.create({
            name: (h.name || "").trim() || "Starter Habit",
            description: h.description || "",
            category: h.category || "Productivity",
            preferredTime: h.preferredTime || undefined,
            durationMinutes: Number(h.durationMinutes) || 15,
          })
        )
      );
      showToast(
        `Added ${chosen.length} starter habit${chosen.length === 1 ? "" : "s"}!`,
        "success"
      );
      navigate(hasExistingHabits ? "/habits" : "/dashboard", { replace: true });
    } catch (err) {
      console.error("Failed to save onboarding habits:", err);
      setError("Failed to save selected habits. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-light-gray-bg dark:bg-slate-950 py-10 px-4 flex justify-center items-start">
      <div className="w-full max-w-3xl space-y-6">
        <div className="text-center space-y-2">
          <span className="inline-block px-3 py-1 rounded-full bg-mint-green-100 dark:bg-teal-950/70 text-mint-green-800 dark:text-teal-300 border border-transparent dark:border-teal-800/60 text-xs font-semibold uppercase tracking-wide">
            {hasExistingHabits ? "AI Habit Plan Builder" : "Atomic Habits Onboarding"}
          </span>
          <h1 className="text-3xl font-bold text-gray-800 dark:text-slate-100">
            {hasExistingHabits
              ? "Design your next tiny habits"
              : `Welcome, ${user?.name || "Friend"}! Who do you want to become?`}
          </h1>
          <p className="text-gray-600 dark:text-slate-300 max-w-xl mx-auto">
            {hasExistingHabits
              ? "Share a goal or identity shift you want to build, then customize and add the starter habits you like."
              : "Instead of starting from a blank page, tell your AI Coach your identity goal. We will craft tiny, Two-Minute Rule habits you can stick with from day one."}
          </p>
        </div>

        <Card>
          <form onSubmit={handleGenerate} className="space-y-4">
            <label htmlFor="identity-goal" className="block text-sm font-semibold text-gray-700 dark:text-slate-200">
              Your Identity Statement
            </label>
            <input
              id="identity-goal"
              type="text"
              placeholder="e.g., I want to become a calm, focused software engineer who stays fit"
              value={identityGoal}
              onChange={(e) => setIdentityGoal(e.target.value)}
              className="border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 placeholder-gray-400 dark:placeholder-slate-400 p-3 w-full rounded-lg focus:ring-2 focus:ring-mint-green dark:focus:ring-mint-green-400 outline-none"
            />

            <div className="flex flex-wrap gap-2">
              {PRESET_IDENTITIES.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setIdentityGoal(preset)}
                  className="text-xs px-3 py-1.5 rounded-full bg-gray-100 dark:bg-slate-800 hover:bg-mint-green-100 dark:hover:bg-teal-950/70 text-gray-700 dark:text-slate-300 hover:text-mint-green-800 dark:hover:text-teal-300 transition"
                >
                  {preset}
                </button>
              ))}
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/70 text-red-700 dark:text-red-300 text-sm">
                {error}
              </div>
            )}

            <div className="flex items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => navigate(hasExistingHabits ? "/habits" : "/dashboard")}
                className="text-sm text-gray-600 dark:text-slate-400 hover:text-gray-900 dark:hover:text-slate-100 underline"
              >
                {hasExistingHabits ? "Back to Habits" : "Skip for now"}
              </button>
              <button
                type="submit"
                disabled={generating}
                className="bg-mint-green hover:bg-mint-green-600 dark:hover:bg-mint-green-500 text-white px-6 py-2.5 rounded-lg font-semibold disabled:opacity-60"
              >
                {generating ? "Designing your starter habits..." : "Generate My Habit Plan"}
              </button>
            </div>
          </form>
        </Card>

        {generatedHabits.length > 0 && (
          <Card title="Customize & Choose Your Starter Habits" className="space-y-4">
            <p className="text-sm text-gray-600 dark:text-slate-300 mb-3">
              Check the habits you want to keep and tweak their name or time ({selectedIndexes.length} selected):
            </p>
            <div className="space-y-3">
              {generatedHabits.map((habit, idx) => {
                const checked = selectedIndexes.includes(idx);
                return (
                  <div
                    key={`generated-${idx}`}
                    className={`p-4 rounded-xl border transition space-y-2 ${
                      checked
                        ? "border-mint-green dark:border-mint-green-400 bg-mint-green-50 dark:bg-teal-950/40"
                        : "border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800/60"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleIndex(idx)}
                        aria-label={`Select ${habit.name}`}
                        className="mt-1.5 h-4 w-4 accent-mint-green dark:accent-mint-green-400"
                      />
                      <div className="flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={habit.name}
                            onChange={(e) => updateGeneratedHabit(idx, "name", e.target.value)}
                            aria-label="Edit habit name"
                            className="font-semibold text-gray-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-md px-2.5 py-1 text-sm flex-1 min-w-[180px]"
                          />
                          <span className="text-xs px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 border border-subtle-gray dark:border-slate-700 text-gray-700 dark:text-slate-300 font-medium">
                            {habit.category || "Productivity"}
                          </span>
                        </div>

                        <p className="text-sm text-gray-600 dark:text-slate-300">{habit.description}</p>

                        <div className="flex flex-wrap items-center gap-3 pt-1">
                          <label className="text-xs text-gray-600 dark:text-slate-300 flex items-center gap-1.5">
                            <span>Time:</span>
                            <input
                              type="time"
                              value={habit.preferredTime || ""}
                              onChange={(e) =>
                                updateGeneratedHabit(idx, "preferredTime", e.target.value)
                              }
                              className="bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 border border-gray-200 dark:border-slate-700 rounded px-2 py-1 text-xs"
                            />
                          </label>
                          <label className="text-xs text-gray-600 dark:text-slate-300 flex items-center gap-1.5">
                            <span>Minutes:</span>
                            <input
                              type="number"
                              min="5"
                              max="120"
                              step="5"
                              value={habit.durationMinutes || 15}
                              onChange={(e) =>
                                updateGeneratedHabit(
                                  idx,
                                  "durationMinutes",
                                  Number(e.target.value) || 15
                                )
                              }
                              className="w-16 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 border border-gray-200 dark:border-slate-700 rounded px-2 py-1 text-xs"
                            />
                          </label>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end gap-3 pt-4">
              <button
                type="button"
                onClick={handleSaveHabits}
                disabled={saving}
                className="bg-energetic-orange dark:bg-amber-600 hover:bg-energetic-orange-500 dark:hover:bg-amber-500 text-white px-6 py-2.5 rounded-lg font-semibold disabled:opacity-60"
              >
                {saving
                  ? "Saving habits..."
                  : `Add ${selectedIndexes.length} Habit${selectedIndexes.length === 1 ? "" : "s"} & Continue`}
              </button>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}

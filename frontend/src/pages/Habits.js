import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { isSameDay } from "date-fns";
import Card from "../components/Card";
import { habitsApi, aiApi } from "../api";
import { useToast } from "../context/ToastContext";
import {
  FaCheckCircle,
  FaEdit,
  FaTrash,
  FaClock,
  FaMagic,
  FaPlus,
  FaUndo,
} from "react-icons/fa";
import Modal from "../components/Modal";
import "../App.css";

const CATEGORY_OPTIONS = [
  "Health",
  "Fitness",
  "Mindfulness",
  "Learning",
  "Work",
  "Productivity",
  "Other",
  "Custom",
];

export default function Habits() {
  const [habits, setHabits] = useState([]);
  const [loading, setLoading] = useState(true);

  // Add Habit Modal state
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [newHabit, setNewHabit] = useState("");
  const [newCategory, setNewCategory] = useState(CATEGORY_OPTIONS[0]);
  const [customCategory, setCustomCategory] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newPreferredTime, setNewPreferredTime] = useState("");
  const [newDurationMinutes, setNewDurationMinutes] = useState(30);
  const [formError, setFormError] = useState("");

  // Edit / Delete Modal state
  const [selectedHabit, setSelectedHabit] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [editCustomCategory, setEditCustomCategory] = useState("");
  const [editError, setEditError] = useState("");

  const { showToast } = useToast();
  const [confettiFor, setConfettiFor] = useState(null);

  useEffect(() => {
    const fetchHabits = async () => {
      try {
        const res = await habitsApi.list();
        setHabits(res.data);
      } catch (err) {
        console.error(err);
        showToast("Failed to load habits", "error");
      } finally {
        setLoading(false);
      }
    };
    fetchHabits();
  }, [showToast]);

  const openAddModal = () => {
    setFormError("");
    setIsAddOpen(true);
  };

  const handleAddHabit = async (e) => {
    e.preventDefault();
    if (!newHabit.trim()) {
      setFormError("Please enter a habit name.");
      return;
    }

    const category =
      newCategory === "Custom" && customCategory.trim()
        ? customCategory.trim()
        : newCategory;

    try {
      const res = await habitsApi.create({
        name: newHabit.trim(),
        description: newDescription.trim(),
        category,
        preferredTime: newPreferredTime || undefined,
        durationMinutes: Number(newDurationMinutes) || 30,
      });
      setHabits((prev) => [res.data, ...prev]);
      setNewHabit("");
      setNewDescription("");
      setNewCategory(CATEGORY_OPTIONS[0]);
      setCustomCategory("");
      setNewPreferredTime("");
      setNewDurationMinutes(30);
      setFormError("");
      setIsAddOpen(false);
      showToast("Habit added! Start small today.", "success");
    } catch (err) {
      console.error(err);
      setFormError("Failed to add habit. Please try again.");
    }
  };

  const completeHabit = async (habit) => {
    try {
      const res = await habitsApi.toggle(habit._id);
      const updatedHabit = res.data;
      const nextHabits = habits.map((h) => (h._id === habit._id ? updatedHabit : h));
      setHabits(nextHabits);

      setConfettiFor(habit._id);
      setTimeout(() => setConfettiFor(null), 1100);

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
    } catch (err) {
      console.error(err);
      showToast("Failed to update habit", "error");
    }
  };

  const undoHabitToday = async (habit) => {
    try {
      const res = await habitsApi.undo(habit._id);
      setHabits((prev) => prev.map((h) => (h._id === habit._id ? res.data : h)));
      showToast(`Undid today's check-in for "${habit.name}".`, "info");
    } catch (err) {
      console.error(err);
      showToast("Could not undo completion.", "error");
    }
  };

  const handleEditHabit = async (e) => {
    e.preventDefault();
    if (!selectedHabit) return;
    if (!selectedHabit.name?.trim()) {
      setEditError("Habit name cannot be empty.");
      return;
    }

    const category =
      selectedHabit.category === "Custom" && editCustomCategory.trim()
        ? editCustomCategory.trim()
        : selectedHabit.category;

    try {
      const res = await habitsApi.update(selectedHabit._id, {
        ...selectedHabit,
        name: selectedHabit.name.trim(),
        category,
      });
      setHabits(
        habits.map((h) => (h._id === selectedHabit._id ? res.data : h))
      );
      setIsEditing(false);
      setSelectedHabit(null);
      setEditCustomCategory("");
      setEditError("");
      showToast("Saved changes", "success");
    } catch (err) {
      console.error(err);
      setEditError("Failed to update habit.");
    }
  };

  const handleDeleteHabit = async () => {
    if (!selectedHabit) return;
    try {
      await habitsApi.remove(selectedHabit._id);
      setHabits(habits.filter((h) => h._id !== selectedHabit._id));
      setIsDeleting(false);
      setSelectedHabit(null);
      showToast("Habit deleted", "info");
    } catch (err) {
      console.error(err);
      showToast("Failed to delete habit", "error");
    }
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-800 dark:text-slate-100">Your Habits</h1>
          <p className="text-gray-500 dark:text-slate-400">Build consistency, one small rep at a time</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="p-5 bg-white dark:bg-slate-900 rounded-xl border border-gray-100 dark:border-slate-800 shadow-sm animate-pulse h-44" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6 pb-16">
      {/* Header with primary + New Habit button */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold text-gray-800 dark:text-slate-100">Your Habits</h1>
          <p className="text-gray-600 dark:text-slate-300">Build consistency, one small rep at a time</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/onboarding"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-gray-50 dark:hover:bg-slate-700 text-gray-800 dark:text-slate-200 text-sm font-semibold shadow-sm"
          >
            <FaMagic className="text-energetic-orange dark:text-amber-400" />
            AI Habit Plan
          </Link>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-mint-green hover:bg-mint-green-600 dark:hover:bg-mint-green-500 text-white text-sm font-semibold shadow-sm"
          >
            <FaPlus />
            New Habit
          </button>
        </div>
      </div>

      {/* Habit List */}
      {habits.length === 0 ? (
        <Card className="text-center py-12 space-y-3">
          <p className="text-lg font-semibold text-gray-800 dark:text-slate-100">No habits yet</p>
          <p className="text-sm text-gray-600 dark:text-slate-300 max-w-md mx-auto">
            Start with one tiny 2-minute habit, or let the AI Habit Plan suggest starter habits for your goals.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-mint-green hover:bg-mint-green-600 text-white text-sm font-semibold"
            >
              <FaPlus />
              Add Your First Habit
            </button>
            <Link
              to="/onboarding"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-gray-50 dark:hover:bg-slate-700 text-gray-800 dark:text-slate-200 text-sm font-semibold"
            >
              <FaMagic />
              Generate Starter Habits
            </Link>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {habits.map((habit) => {
            const isCompletedToday =
              habit.lastCompleted &&
              isSameDay(new Date(habit.lastCompleted), new Date());

            return (
              <Card
                key={habit._id}
                interactive
                className="relative flex flex-col justify-between gap-4"
              >
                {confettiFor === habit._id && (
                  <div className="confetti-burst">
                    <span>🎉</span>
                    <span>✨</span>
                    <span>💚</span>
                    <span>🎯</span>
                  </div>
                )}

                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-lg font-semibold text-gray-900 dark:text-slate-100 leading-snug">
                      {habit.name}
                    </h3>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedHabit(habit);
                          setEditError("");
                          setEditCustomCategory("");
                          setIsEditing(true);
                        }}
                        className="p-2 rounded-lg text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 transition"
                        aria-label={`Edit ${habit.name}`}
                        title="Edit habit"
                      >
                        <FaEdit />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedHabit(habit);
                          setIsDeleting(true);
                        }}
                        className="p-2 rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 transition"
                        aria-label={`Delete ${habit.name}`}
                        title="Delete habit"
                      >
                        <FaTrash />
                      </button>
                    </div>
                  </div>

                  {habit.description && (
                    <p className="text-sm text-gray-600 dark:text-slate-300">{habit.description}</p>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-block bg-mint-green-100 dark:bg-teal-950/70 text-mint-green-800 dark:text-teal-300 border border-transparent dark:border-teal-800/60 text-xs font-semibold px-2.5 py-0.5 rounded-full">
                      {habit.category || "Personal"}
                    </span>
                    {habit.preferredTime && (
                      <span className="inline-flex items-center gap-1 bg-energetic-orange-50 dark:bg-amber-950/60 text-energetic-orange-700 dark:text-amber-300 border border-transparent dark:border-amber-800/50 text-xs font-medium px-2.5 py-0.5 rounded-full">
                        <FaClock className="text-[10px]" />
                        {habit.preferredTime} ({habit.durationMinutes || 30}m)
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-4 pt-1 text-sm">
                    <div className="flex items-center gap-1.5">
                      <span aria-hidden="true">🔥</span>
                      <span className="font-bold text-mint-green dark:text-teal-400">{habit.streak || 0}</span>
                      <span className="text-gray-500 dark:text-slate-400">Current</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-energetic-orange dark:text-amber-400">{habit.bestStreak || 0}</span>
                      <span className="text-gray-500 dark:text-slate-400">Best</span>
                    </div>
                  </div>
                </div>

                {/* Complete / Undo Footer */}
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => completeHabit(habit)}
                    disabled={isCompletedToday}
                    className={`px-4 py-2 rounded-lg text-white flex-1 font-semibold transition flex items-center justify-center gap-2 text-sm ${
                      isCompletedToday
                        ? "bg-emerald-700 dark:bg-emerald-600 cursor-default"
                        : "bg-mint-green hover:bg-mint-green-600 dark:hover:bg-mint-green-500"
                    }`}
                  >
                    <FaCheckCircle />
                    <span>{isCompletedToday ? "Done for Today!" : "Complete"}</span>
                  </button>

                  {isCompletedToday && (
                    <button
                      type="button"
                      onClick={() => undoHabitToday(habit)}
                      className="px-3 py-2 rounded-lg border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-gray-50 dark:hover:bg-slate-700 text-gray-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1"
                      aria-label={`Undo today's completion for ${habit.name}`}
                      title="Undo today's check-in"
                    >
                      <FaUndo className="w-3 h-3" />
                      Undo
                    </button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Add Habit Modal */}
      <Modal
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        ariaLabel="Add New Habit"
      >
        <form onSubmit={handleAddHabit} className="space-y-4">
          <h2 className="text-xl font-bold text-gray-900 dark:text-slate-100">Add New Habit</h2>

          {formError && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/70 text-red-700 dark:text-red-300 text-sm">
              {formError}
            </div>
          )}

          <div>
            <label htmlFor="new-habit-name" className="block text-sm font-medium text-gray-700 dark:text-slate-200 mb-1">
              Habit Name
            </label>
            <input
              id="new-habit-name"
              type="text"
              placeholder="e.g., Read 5 pages"
              value={newHabit}
              onChange={(e) => setNewHabit(e.target.value)}
              className="border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 placeholder-gray-400 dark:placeholder-slate-400 p-2.5 w-full rounded-lg focus:ring-2 focus:ring-mint-green dark:focus:ring-mint-green-400 outline-none"
            />
          </div>

          <div>
            <label htmlFor="new-habit-desc" className="block text-sm font-medium text-gray-700 dark:text-slate-200 mb-1">
              Description (optional)
            </label>
            <input
              id="new-habit-desc"
              type="text"
              placeholder="e.g., Right after morning coffee"
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              className="border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 placeholder-gray-400 dark:placeholder-slate-400 p-2.5 w-full rounded-lg focus:ring-2 focus:ring-mint-green dark:focus:ring-mint-green-400 outline-none"
            />
          </div>

          <div>
            <label htmlFor="new-habit-cat" className="block text-sm font-medium text-gray-700 dark:text-slate-200 mb-1">
              Category
            </label>
            <select
              id="new-habit-cat"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              className="border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 p-2.5 w-full rounded-lg focus:ring-2 focus:ring-mint-green dark:focus:ring-mint-green-400 outline-none"
            >
              {CATEGORY_OPTIONS.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          {newCategory === "Custom" && (
            <div>
              <label htmlFor="new-habit-custom-cat" className="block text-sm font-medium text-gray-700 dark:text-slate-200 mb-1">
                Custom Category
              </label>
              <input
                id="new-habit-custom-cat"
                type="text"
                placeholder="Enter custom category"
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                className="border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 p-2.5 w-full rounded-lg focus:ring-2 focus:ring-mint-green outline-none"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="new-habit-time" className="block text-sm font-medium text-gray-700 dark:text-slate-200 mb-1">
                Usual Time of Day (optional)
              </label>
              <input
                id="new-habit-time"
                type="time"
                value={newPreferredTime}
                onChange={(e) => setNewPreferredTime(e.target.value)}
                className="border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 p-2.5 w-full rounded-lg focus:ring-2 focus:ring-mint-green outline-none"
              />
              <p className="text-xs text-gray-500 dark:text-slate-400 mt-1">
                Helps your coach adjust if meetings clash.
              </p>
            </div>
            <div>
              <label htmlFor="new-habit-duration" className="block text-sm font-medium text-gray-700 dark:text-slate-200 mb-1">
                Duration (minutes)
              </label>
              <input
                id="new-habit-duration"
                type="number"
                min="5"
                max="240"
                step="5"
                value={newDurationMinutes}
                onChange={(e) => setNewDurationMinutes(e.target.value)}
                className="border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 p-2.5 w-full rounded-lg focus:ring-2 focus:ring-mint-green outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setIsAddOpen(false)}
              className="px-4 py-2 rounded-lg bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-800 dark:text-slate-200 font-semibold text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-mint-green hover:bg-mint-green-600 dark:hover:bg-mint-green-500 text-white font-semibold text-sm"
            >
              Add Habit
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Modal */}
      <Modal
        isOpen={isEditing}
        onClose={() => setIsEditing(false)}
        ariaLabel="Edit Habit"
      >
        {selectedHabit && (
          <form onSubmit={handleEditHabit} className="space-y-4">
            <h2 className="text-xl font-bold text-gray-900 dark:text-slate-100">Edit Habit</h2>

            {editError && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/70 text-red-700 dark:text-red-300 text-sm">
                {editError}
              </div>
            )}

            <div>
              <label htmlFor="edit-habit-name" className="block text-sm font-medium text-gray-700 dark:text-slate-200 mb-1">
                Habit Name
              </label>
              <input
                id="edit-habit-name"
                type="text"
                value={selectedHabit.name}
                onChange={(e) =>
                  setSelectedHabit({ ...selectedHabit, name: e.target.value })
                }
                className="border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 p-2.5 w-full rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="edit-habit-desc" className="block text-sm font-medium text-gray-700 dark:text-slate-200 mb-1">
                Description
              </label>
              <input
                id="edit-habit-desc"
                type="text"
                value={selectedHabit.description || ""}
                onChange={(e) =>
                  setSelectedHabit({
                    ...selectedHabit,
                    description: e.target.value,
                  })
                }
                className="border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 p-2.5 w-full rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="edit-habit-cat" className="block text-sm font-medium text-gray-700 dark:text-slate-200 mb-1">
                Category
              </label>
              <select
                id="edit-habit-cat"
                value={
                  CATEGORY_OPTIONS.includes(selectedHabit.category)
                    ? selectedHabit.category
                    : "Custom"
                }
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedHabit({
                    ...selectedHabit,
                    category: val,
                  });
                }}
                className="border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 p-2.5 w-full rounded-lg"
              >
                {CATEGORY_OPTIONS.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            {(!CATEGORY_OPTIONS.includes(selectedHabit.category) ||
              selectedHabit.category === "Custom") && (
              <div>
                <label htmlFor="edit-habit-custom-cat" className="block text-sm font-medium text-gray-700 dark:text-slate-200 mb-1">
                  Custom Category
                </label>
                <input
                  id="edit-habit-custom-cat"
                  type="text"
                  placeholder="Enter custom category"
                  value={editCustomCategory}
                  onChange={(e) => setEditCustomCategory(e.target.value)}
                  className="border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 p-2.5 w-full rounded-lg"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="edit-habit-time" className="block text-sm font-medium text-gray-700 dark:text-slate-200 mb-1">
                  Usual Time of Day
                </label>
                <input
                  id="edit-habit-time"
                  type="time"
                  value={selectedHabit.preferredTime || ""}
                  onChange={(e) =>
                    setSelectedHabit({
                      ...selectedHabit,
                      preferredTime: e.target.value,
                    })
                  }
                  className="border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 p-2.5 w-full rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="edit-habit-duration" className="block text-sm font-medium text-gray-700 dark:text-slate-200 mb-1">
                  Duration (min)
                </label>
                <input
                  id="edit-habit-duration"
                  type="number"
                  min="5"
                  max="240"
                  step="5"
                  value={selectedHabit.durationMinutes || 30}
                  onChange={(e) =>
                    setSelectedHabit({
                      ...selectedHabit,
                      durationMinutes: Number(e.target.value) || 30,
                    })
                  }
                  className="border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 p-2.5 w-full rounded-lg"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="px-4 py-2 bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-800 dark:text-slate-200 rounded-lg font-semibold text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-mint-green hover:bg-mint-green-600 dark:hover:bg-mint-green-500 text-white rounded-lg font-semibold text-sm"
              >
                Save
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={isDeleting}
        onClose={() => setIsDeleting(false)}
        ariaLabel="Delete Habit"
      >
        {selectedHabit && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-gray-900 dark:text-slate-100">
              Delete Habit &ldquo;{selectedHabit.name}&rdquo;?
            </h2>
            <p className="text-sm text-gray-600 dark:text-slate-300">
              This action cannot be undone. Are you sure?
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsDeleting(false)}
                className="px-4 py-2 bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-800 dark:text-slate-200 rounded-lg font-semibold text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteHabit}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg font-semibold text-sm"
              >
                Delete
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

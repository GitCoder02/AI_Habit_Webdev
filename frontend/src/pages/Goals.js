// frontend/src/pages/Goals.js
import { useState, useEffect, useCallback } from "react";
import { FaEdit, FaPlus, FaTrash, FaCheck } from "react-icons/fa";
import Card from "../components/Card";
import api from "../api";
import Modal from "../components/Modal";
import { useToast } from "../context/ToastContext";

const CATEGORY_OPTIONS = [
  "Personal Growth",
  "Career",
  "Health",
  "Learning",
  "Finance",
  "Fitness",
  "Mindfulness",
  "Custom",
];

const STATUS_OPTIONS = ["Planning", "Active", "Completed", "Paused"];

export default function Goals() {
  const [goals, setGoals] = useState([]);
  const [loading, setLoading] = useState(true);

  // Add Goal modal state
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [category, setCategory] = useState("Personal Growth");
  const [customCategory, setCustomCategory] = useState("");
  const [status, setStatus] = useState("Planning");
  const [formError, setFormError] = useState("");

  // Edit Modal state
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editGoal, setEditGoal] = useState(null);
  const [editError, setEditError] = useState("");

  // Delete Modal state
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [goalToDelete, setGoalToDelete] = useState(null);

  // Inline microtask input state per goal
  const [stepInputs, setStepInputs] = useState({});
  const { showToast } = useToast();

  const fetchGoals = useCallback(async () => {
    try {
      const res = await api.get("/goals");
      setGoals(res.data);
    } catch (err) {
      console.error("Failed to fetch goals:", err);
      showToast("Failed to load goals.", "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchGoals();
  }, [fetchGoals]);

  const openAddModal = () => {
    setFormError("");
    setIsAddOpen(true);
  };

  const handleAddGoal = async (e) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError("Please enter a goal title.");
      return;
    }

    const finalCategory =
      category === "Custom" ? customCategory.trim() || "Other" : category;

    try {
      const res = await api.post("/goals", {
        title: title.trim(),
        description: description.trim(),
        targetDate: targetDate || undefined,
        category: finalCategory,
        status,
      });
      setGoals((prev) => [res.data, ...prev]);
      setTitle("");
      setDescription("");
      setTargetDate("");
      setCategory("Personal Growth");
      setCustomCategory("");
      setStatus("Planning");
      setFormError("");
      setIsAddOpen(false);
      showToast("Goal added! 🎯", "success");
    } catch (err) {
      console.error("Failed to add goal:", err);
      setFormError("Failed to add goal. Please try again.");
    }
  };

  const handleUpdateProgress = async (goal) => {
    try {
      const newProgress = Math.min((goal.progress || 0) + 10, 100);
      const newIsCompleted = newProgress === 100;

      const res = await api.put(`/goals/${goal._id}`, {
        progress: newProgress,
        isCompleted: newIsCompleted,
        status: newIsCompleted ? "Completed" : goal.status,
      });

      setGoals(goals.map((g) => (g._id === goal._id ? res.data : g)));
      showToast(
        newIsCompleted
          ? `Goal "${goal.title}" completed! 🎉`
          : `Updated progress to ${newProgress}%`,
        "success"
      );
    } catch (err) {
      console.error("Failed to update progress:", err);
      showToast("Failed to update progress.", "error");
    }
  };

  const handleToggleMicrotask = async (goal, index) => {
    const nextTasks = (goal.microtasks || []).map((task, idx) =>
      idx === index ? { ...task, done: !task.done } : task
    );
    try {
      const res = await api.put(`/goals/${goal._id}`, { microtasks: nextTasks });
      setGoals((prev) => prev.map((g) => (g._id === goal._id ? res.data : g)));
    } catch (err) {
      console.error("Failed to update step:", err);
      showToast("Could not update step.", "error");
    }
  };

  const handleAddMicrotask = async (e, goal) => {
    e.preventDefault();
    const text = (stepInputs[goal._id] || "").trim();
    if (!text) return;

    const nextTasks = [
      ...(goal.microtasks || []),
      { text, done: false, createdAt: new Date().toISOString() },
    ];
    try {
      const res = await api.put(`/goals/${goal._id}`, { microtasks: nextTasks });
      setGoals((prev) => prev.map((g) => (g._id === goal._id ? res.data : g)));
      setStepInputs((prev) => ({ ...prev, [goal._id]: "" }));
    } catch (err) {
      console.error("Failed to add step:", err);
      showToast("Could not add step.", "error");
    }
  };

  const openEditModal = (goal) => {
    setEditError("");
    setEditGoal({ ...goal });
    setIsEditOpen(true);
  };

  const handleEditGoal = async (e) => {
    e.preventDefault();
    if (!editGoal?.title?.trim()) {
      setEditError("Goal title cannot be empty.");
      return;
    }

    try {
      const finalCategory =
        editGoal.category === "Custom" && editGoal.customCategory
          ? editGoal.customCategory.trim()
          : editGoal.category;
      const numericProgress = Math.max(0, Math.min(100, Number(editGoal.progress) || 0));

      const res = await api.put(`/goals/${editGoal._id}`, {
        ...editGoal,
        title: editGoal.title.trim(),
        category: finalCategory,
        progress: numericProgress,
        isCompleted: numericProgress === 100 || editGoal.status === "Completed",
      });

      setGoals(goals.map((g) => (g._id === editGoal._id ? res.data : g)));
      setIsEditOpen(false);
      setEditGoal(null);
      setEditError("");
      showToast("Goal updated!", "success");
    } catch (err) {
      console.error("Failed to edit goal:", err);
      setEditError("Failed to update goal.");
    }
  };

  const confirmDeleteGoal = (goal) => {
    setGoalToDelete(goal);
    setIsDeleteOpen(true);
  };

  const handleDeleteGoal = async () => {
    if (!goalToDelete) return;
    try {
      await api.delete(`/goals/${goalToDelete._id}`);
      setGoals(goals.filter((g) => g._id !== goalToDelete._id));
      setIsDeleteOpen(false);
      setGoalToDelete(null);
      showToast("Goal deleted.", "info");
    } catch (err) {
      console.error("Failed to delete goal:", err);
      showToast("Failed to delete goal.", "error");
    }
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-800 dark:text-slate-100">Your Goals</h1>
          <p className="text-gray-600 dark:text-slate-300">Break meaningful milestones into small steps</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="p-5 bg-white dark:bg-slate-900 rounded-xl border border-gray-100 dark:border-slate-800 shadow-sm animate-pulse h-48" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6 pb-16">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold text-gray-800 dark:text-slate-100">Your Goals</h1>
          <p className="text-gray-600 dark:text-slate-300">Break meaningful milestones into small steps</p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-mint-green hover:bg-mint-green-600 dark:hover:bg-mint-green-500 text-white text-sm font-semibold shadow-sm self-start sm:self-auto"
        >
          <FaPlus />
          New Goal
        </button>
      </div>

      {/* Goal List */}
      {goals.length === 0 ? (
        <Card className="text-center py-12 space-y-3">
          <p className="text-lg font-semibold text-gray-800 dark:text-slate-100">No goals set yet</p>
          <p className="text-sm text-gray-600 dark:text-slate-300 max-w-md mx-auto">
            Define one meaningful goal and split it into small, manageable steps.
          </p>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-mint-green hover:bg-mint-green-600 text-white text-sm font-semibold"
          >
            <FaPlus />
            Add Your First Goal
          </button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {goals.map((goal) => {
            const progress = goal.progress || 0;
            const microtasks = goal.microtasks || [];

            return (
              <Card
                key={goal._id}
                interactive
                className="flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-lg font-semibold text-gray-900 dark:text-slate-100 leading-snug">
                      {goal.title}
                    </h3>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(goal)}
                        className="p-2 rounded-lg text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 transition"
                        aria-label={`Edit ${goal.title}`}
                        title="Edit goal"
                      >
                        <FaEdit />
                      </button>
                      <button
                        type="button"
                        onClick={() => confirmDeleteGoal(goal)}
                        className="p-2 rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 transition"
                        aria-label={`Delete ${goal.title}`}
                        title="Delete goal"
                      >
                        <FaTrash />
                      </button>
                    </div>
                  </div>

                  {goal.description && (
                    <p className="text-sm text-gray-600 dark:text-slate-300">{goal.description}</p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="px-2.5 py-0.5 rounded-full bg-mint-green-100 dark:bg-teal-950/70 text-mint-green-800 dark:text-teal-300 border border-transparent dark:border-teal-800/60 font-semibold">
                      {goal.category || "Personal Growth"}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-slate-300 border border-transparent dark:border-slate-700 font-medium">
                      {goal.status || "Planning"}
                    </span>
                    {goal.targetDate && (
                      <span className="text-gray-500 dark:text-slate-400">
                        Due {new Date(goal.targetDate).toLocaleDateString()}
                      </span>
                    )}
                  </div>

                  {/* Progress Bar */}
                  <div className="space-y-1.5">
                    <div className="flex justify-between items-center text-xs">
                      <span className="font-medium text-gray-600 dark:text-slate-300">Progress</span>
                      <span className="font-bold text-energetic-orange dark:text-amber-400">{progress}%</span>
                    </div>
                    <div className="w-full h-2.5 bg-subtle-gray dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-energetic-orange-400 dark:bg-amber-400 transition-all duration-500"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </div>

                  {/* Next Steps / Microtasks */}
                  <div className="pt-1 border-t border-gray-100 dark:border-slate-800 space-y-2">
                    <p className="text-xs font-semibold text-gray-600 dark:text-slate-400 uppercase tracking-wide">
                      Next Steps ({microtasks.filter((m) => m.done).length}/{microtasks.length})
                    </p>
                    {microtasks.length > 0 && (
                      <ul className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
                        {microtasks.map((task, idx) => (
                          <li key={task._id || idx}>
                            <label className="flex items-start gap-2 text-xs text-gray-700 dark:text-slate-300 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={!!task.done}
                                onChange={() => handleToggleMicrotask(goal, idx)}
                                className="mt-0.5 accent-mint-green dark:accent-mint-green-400"
                              />
                              <span className={task.done ? "line-through text-gray-400 dark:text-slate-500" : ""}>
                                {task.text}
                              </span>
                            </label>
                          </li>
                        ))}
                      </ul>
                    )}

                    <form
                      onSubmit={(e) => handleAddMicrotask(e, goal)}
                      className="flex gap-1.5 pt-1"
                    >
                      <input
                        type="text"
                        placeholder="Add a small step..."
                        value={stepInputs[goal._id] || ""}
                        onChange={(e) =>
                          setStepInputs((prev) => ({
                            ...prev,
                            [goal._id]: e.target.value,
                          }))
                        }
                        aria-label={`Add step for ${goal.title}`}
                        className="flex-1 text-xs border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 placeholder-gray-400 dark:placeholder-slate-400 rounded-md px-2.5 py-1.5 focus:ring-2 focus:ring-mint-green dark:focus:ring-mint-green-400 outline-none"
                      />
                      <button
                        type="submit"
                        className="px-2.5 py-1.5 rounded-md bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 border border-transparent dark:border-slate-700 text-gray-800 dark:text-slate-200 text-xs font-semibold"
                      >
                        Add
                      </button>
                    </form>
                  </div>
                </div>

                {/* Progress CTA */}
                <button
                  type="button"
                  className={`w-full px-3 py-2 rounded-lg font-semibold text-sm transition flex items-center justify-center gap-1.5 ${
                    progress === 100
                      ? "bg-emerald-700 dark:bg-emerald-600 text-white cursor-default"
                      : "bg-mint-green hover:bg-mint-green-600 dark:hover:bg-mint-green-500 text-white"
                  }`}
                  onClick={() => handleUpdateProgress(goal)}
                  disabled={progress === 100}
                >
                  {progress === 100 ? (
                    <>
                      <FaCheck /> Completed
                    </>
                  ) : (
                    "+10% Progress"
                  )}
                </button>
              </Card>
            );
          })}
        </div>
      )}

      {/* Add Goal Modal */}
      <Modal
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        ariaLabel="Add New Goal"
      >
        <form onSubmit={handleAddGoal} className="space-y-4">
          <h2 className="text-xl font-bold text-gray-900 dark:text-slate-100">Add New Goal</h2>

          {formError && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/70 text-red-700 dark:text-red-300 text-sm">
              {formError}
            </div>
          )}

          <div>
            <label htmlFor="new-goal-title" className="block text-sm font-medium text-gray-700 dark:text-slate-200 mb-1">
              Goal Title
            </label>
            <input
              id="new-goal-title"
              type="text"
              placeholder="e.g., Run a 5K comfortably"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 placeholder-gray-400 dark:placeholder-slate-400 p-2.5 w-full rounded-lg focus:ring-2 focus:ring-mint-green dark:focus:ring-mint-green-400 outline-none"
            />
          </div>

          <div>
            <label htmlFor="new-goal-desc" className="block text-sm font-medium text-gray-700 dark:text-slate-200 mb-1">
              Description (optional)
            </label>
            <input
              id="new-goal-desc"
              type="text"
              placeholder="Why this goal matters to you"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 placeholder-gray-400 dark:placeholder-slate-400 p-2.5 w-full rounded-lg focus:ring-2 focus:ring-mint-green dark:focus:ring-mint-green-400 outline-none"
            />
          </div>

          <div>
            <label htmlFor="new-goal-date" className="block text-sm font-medium text-gray-700 dark:text-slate-200 mb-1">
              Target Date (optional)
            </label>
            <input
              id="new-goal-date"
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 p-2.5 w-full rounded-lg focus:ring-2 focus:ring-mint-green dark:focus:ring-mint-green-400 outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="new-goal-cat" className="block text-sm font-medium text-gray-700 dark:text-slate-200 mb-1">
                Category
              </label>
              <select
                id="new-goal-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 p-2.5 w-full rounded-lg"
              >
                {CATEGORY_OPTIONS.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="new-goal-status" className="block text-sm font-medium text-gray-700 dark:text-slate-200 mb-1">
                Status
              </label>
              <select
                id="new-goal-status"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 p-2.5 w-full rounded-lg"
              >
                {STATUS_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {category === "Custom" && (
            <div>
              <label htmlFor="new-goal-custom-cat" className="block text-sm font-medium text-gray-700 dark:text-slate-200 mb-1">
                Custom Category
              </label>
              <input
                id="new-goal-custom-cat"
                type="text"
                placeholder="Enter custom category"
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                className="border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 p-2.5 w-full rounded-lg focus:ring-2 focus:ring-mint-green outline-none"
              />
            </div>
          )}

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
              Add Goal
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Modal */}
      <Modal
        isOpen={isEditOpen}
        onClose={() => setIsEditOpen(false)}
        ariaLabel="Edit Goal"
      >
        {editGoal && (
          <form onSubmit={handleEditGoal} className="space-y-4">
            <h2 className="text-xl font-bold text-gray-900 dark:text-slate-100">Edit Goal</h2>

            {editError && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/70 text-red-700 dark:text-red-300 text-sm">
                {editError}
              </div>
            )}

            <div>
              <label htmlFor="edit-goal-title" className="block text-sm font-medium text-gray-700 dark:text-slate-200 mb-1">
                Goal Title
              </label>
              <input
                id="edit-goal-title"
                type="text"
                value={editGoal.title}
                onChange={(e) => setEditGoal({ ...editGoal, title: e.target.value })}
                className="border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 p-2.5 w-full rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="edit-goal-desc" className="block text-sm font-medium text-gray-700 dark:text-slate-200 mb-1">
                Description
              </label>
              <input
                id="edit-goal-desc"
                type="text"
                value={editGoal.description || ""}
                onChange={(e) => setEditGoal({ ...editGoal, description: e.target.value })}
                className="border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 p-2.5 w-full rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="edit-goal-date" className="block text-sm font-medium text-gray-700 dark:text-slate-200 mb-1">
                Target Date
              </label>
              <input
                id="edit-goal-date"
                type="date"
                value={
                  editGoal.targetDate
                    ? new Date(editGoal.targetDate).toISOString().substring(0, 10)
                    : ""
                }
                onChange={(e) => setEditGoal({ ...editGoal, targetDate: e.target.value })}
                className="border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 p-2.5 w-full rounded-lg"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="edit-goal-cat" className="block text-sm font-medium text-gray-700 dark:text-slate-200 mb-1">
                  Category
                </label>
                <select
                  id="edit-goal-cat"
                  value={
                    CATEGORY_OPTIONS.includes(editGoal.category)
                      ? editGoal.category
                      : "Custom"
                  }
                  onChange={(e) => setEditGoal({ ...editGoal, category: e.target.value })}
                  className="border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 p-2.5 w-full rounded-lg"
                >
                  {CATEGORY_OPTIONS.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="edit-goal-status" className="block text-sm font-medium text-gray-700 dark:text-slate-200 mb-1">
                  Status
                </label>
                <select
                  id="edit-goal-status"
                  value={editGoal.status}
                  onChange={(e) => setEditGoal({ ...editGoal, status: e.target.value })}
                  className="border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 p-2.5 w-full rounded-lg"
                >
                  {STATUS_OPTIONS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {editGoal.category === "Custom" && (
              <div>
                <label htmlFor="edit-goal-custom-cat" className="block text-sm font-medium text-gray-700 dark:text-slate-200 mb-1">
                  Custom Category
                </label>
                <input
                  id="edit-goal-custom-cat"
                  type="text"
                  placeholder="Enter custom category"
                  value={editGoal.customCategory || ""}
                  onChange={(e) => setEditGoal({ ...editGoal, customCategory: e.target.value })}
                  className="border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 p-2.5 w-full rounded-lg"
                />
              </div>
            )}

            <div>
              <div className="flex justify-between items-center mb-1">
                <label htmlFor="edit-goal-progress" className="text-sm font-medium text-gray-700 dark:text-slate-200">
                  Progress
                </label>
                <span className="text-sm font-semibold text-energetic-orange dark:text-amber-400">
                  {editGoal.progress || 0}%
                </span>
              </div>
              <input
                id="edit-goal-progress"
                type="range"
                min="0"
                max="100"
                step="5"
                value={editGoal.progress || 0}
                onChange={(e) =>
                  setEditGoal({ ...editGoal, progress: Number(e.target.value) })
                }
                className="w-full accent-mint-green dark:accent-mint-green-400"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsEditOpen(false)}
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
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        ariaLabel="Delete Goal"
      >
        <div className="space-y-4">
          <h2 className="text-xl font-bold text-red-700 dark:text-red-400">Delete Goal</h2>
          <p className="text-sm text-gray-600 dark:text-slate-300">
            Are you sure you want to delete <strong>{goalToDelete?.title}</strong>? This action cannot be undone.
          </p>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setIsDeleteOpen(false)}
              className="px-4 py-2 bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-800 dark:text-slate-200 rounded-lg font-semibold text-sm"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleDeleteGoal}
              className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg font-semibold text-sm"
            >
              Delete
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

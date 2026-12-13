import { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { useTheme } from "../context/ThemeContext";
import { Calendar as BigCalendar, dateFnsLocalizer } from "react-big-calendar";
import format from "date-fns/format";
import parse from "date-fns/parse";
import startOfWeek from "date-fns/startOfWeek";
import getDay from "date-fns/getDay";
import enUS from "date-fns/locale/en-US";
import { isSameDay, format as dfnsFormat } from "date-fns";
import withDragAndDrop from "react-big-calendar/lib/addons/dragAndDrop";
import "react-big-calendar/lib/addons/dragAndDrop/styles.css";
import "react-big-calendar/lib/css/react-big-calendar.css";
import "./Calendar.css";

import Card from "../components/Card";
import api, { googleApi, habitsApi, aiApi } from "../api";
import Modal from "../components/Modal";

const DragAndDropCalendar = withDragAndDrop(BigCalendar);
const DEFAULT_SCROLL_TIME = new Date(1970, 0, 1, 7, 0, 0);

const locales = { "en-US": enUS };
const localizer = dateFnsLocalizer({
  format,
  parse,
  startOfWeek,
  getDay,
  locales,
  timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
});

const LIGHT_CATEGORY_STYLES = {
  Work: { bg: "#C7D2FE", border: "#A5B4FC", text: "#1E1B4B" },
  Learning: { bg: "#E9D5FF", border: "#D8B4FE", text: "#3B0764" },
  Fitness: { bg: "#CFFAFE", border: "#A5F3FC", text: "#164E63" },
  Health: { bg: "#FBCFE8", border: "#F9A8D4", text: "#500724" },
  Mindfulness: { bg: "#FEF3C7", border: "#FDE68A", text: "#451A03" },
  Productivity: { bg: "#E6F4EA", border: "#BBF7D0", text: "#14532D" },
  Habit: { bg: "#D4EBE9", border: "#1C7A6E", text: "#0F3D38" },
  Other: { bg: "#E5E7EB", border: "#D1D5DB", text: "#1F2937" },
  Google: { bg: "#FFD8A8", border: "#FDBA74", text: "#431407" },
  Custom: { bg: "#F3E8FF", border: "#E9D5FF", text: "#3B0764" },
};

const DARK_CATEGORY_STYLES = {
  Work: { bg: "#1E2952", border: "#4F46E5", text: "#C7D2FE" },
  Learning: { bg: "#2E1A47", border: "#9333EA", text: "#E9D5FF" },
  Fitness: { bg: "#10323B", border: "#0891B2", text: "#A5F3FC" },
  Health: { bg: "#3B182E", border: "#DB2777", text: "#FBCFE8" },
  Mindfulness: { bg: "#362B12", border: "#D97706", text: "#FDE68A" },
  Productivity: { bg: "#123026", border: "#16A34A", text: "#BBF7D0" },
  Habit: { bg: "#113330", border: "#2EC4B6", text: "#99F6E4" },
  Other: { bg: "#1E293B", border: "#475569", text: "#E2E8F0" },
  Google: { bg: "#3A2312", border: "#EA580C", text: "#FED7AA" },
  Custom: { bg: "#2B1E40", border: "#7C3AED", text: "#DDD6FE" },
};

const CATEGORY_OPTIONS = [
  "Work",
  "Learning",
  "Fitness",
  "Health",
  "Mindfulness",
  "Productivity",
  "Other",
  "Custom",
];

function toLocalInputValue(dateObj) {
  if (!dateObj) return "";
  const d = new Date(dateObj);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

const AgendaEvent = ({ event }) => (
  <div className="custom-agenda-event">
    <div className="event-time">
      {format(event.start, "p")} - {format(event.end, "p")}
    </div>
    <div className="event-title">{event.title}</div>
  </div>
);

export default function CalendarPage() {
  const { user, refetchUser } = useAuth();
  const { showToast } = useToast();
  const { isDark } = useTheme();
  const navigate = useNavigate();
  const userId = user?._id || user?.id;

  const [calendarEvents, setCalendarEvents] = useState([]);
  const [habits, setHabits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [date, setDate] = useState(new Date());
  const [view, setView] = useState("month");
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [slotSelection, setSlotSelection] = useState(null);
  const [showHabitOverlay, setShowHabitOverlay] = useState(true);

  const [newEvent, setNewEvent] = useState({
    title: "",
    description: "",
    category: "Work",
    customCategory: "",
    startStr: "",
    endStr: "",
  });
  const [addError, setAddError] = useState("");

  const [isEditing, setIsEditing] = useState(false);
  const [editEventData, setEditEventData] = useState(null);
  const [editError, setEditError] = useState("");

  const [googleConnected, setGoogleConnected] = useState(false);

  useEffect(() => {
    if (!userId) {
      setLoading(false);
      return;
    }

    let mounted = true;

    const fetchAllData = async () => {
      setLoading(true);
      try {
        const [localEventsRes, habitsRes] = await Promise.all([
          api.get("/events"),
          habitsApi.list(),
        ]);

        const localEvents = Array.isArray(localEventsRes.data)
          ? localEventsRes.data
          : [];
        const habitsList = Array.isArray(habitsRes.data) ? habitsRes.data : [];

        let googleEvents = [];
        if (user?.isCalendarConnected) {
          try {
            const googleRes = await googleApi.fetchEvents();
            if (Array.isArray(googleRes.data) && googleRes.data.length > 0) {
              googleEvents = googleRes.data.map((ev) => {
                const start = new Date(ev.start?.dateTime || ev.start?.date || ev.start);
                const end = new Date(ev.end?.dateTime || ev.end?.date || ev.end);
                return {
                  _id: ev.id,
                  title: ev.summary || "Untitled",
                  description: ev.description || "",
                  start,
                  end,
                  category: "Google",
                  googleEventId: ev.id,
                  isDraggable: false,
                };
              });
            }
          } catch (gErr) {
            console.warn("Could not fetch Google events:", gErr);
          }
        }

        const normalizedLocal = localEvents.map((ev) => ({
          ...ev,
          start: new Date(ev.start),
          end: new Date(ev.end),
        }));

        if (!mounted) return;
        setCalendarEvents([...normalizedLocal, ...googleEvents]);
        setHabits(habitsList);
      } catch (err) {
        console.error("Failed to fetch events:", err);
        showToast("Could not load calendar events.", "error");
      } finally {
        if (mounted) setLoading(false);
      }
    };

    fetchAllData();
    return () => {
      mounted = false;
    };
  }, [userId, user?.isCalendarConnected, showToast]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("google_connected") === "1") {
      if (window.opener && !window.opener.closed) {
        window.close();
        return;
      }
      window.history.replaceState({}, "", "/calendar");
      showToast("Google Calendar connected!", "success");
    }

    const checkGoogleStatus = async () => {
      try {
        const res = await googleApi.status();
        setGoogleConnected(res.data.connected);
      } catch {
        setGoogleConnected(false);
      }
    };
    checkGoogleStatus();
  }, [userId, showToast]);

  // Overlay scheduled habits onto the visible calendar range
  const habitOverlayEvents = useMemo(() => {
    if (!showHabitOverlay || habits.length === 0) return [];
    const scheduled = habits.filter((h) => /^\d{2}:\d{2}$/.test(h.preferredTime || ""));
    if (scheduled.length === 0) return [];

    const overlays = [];
    const anchor = new Date(date);
    anchor.setHours(0, 0, 0, 0);

    for (let offset = -15; offset <= 30; offset++) {
      const day = new Date(anchor);
      day.setDate(anchor.getDate() + offset);

      for (const h of scheduled) {
        const [hh, mm] = h.preferredTime.split(":").map((n) => parseInt(n, 10));
        const start = new Date(day);
        start.setHours(hh, mm, 0, 0);
        const end = new Date(start.getTime() + (h.durationMinutes || 30) * 60 * 1000);

        overlays.push({
          _id: `habit-overlay-${h._id}-${day.toISOString().slice(0, 10)}`,
          title: `Habit: ${h.name}`,
          description: h.description || "Scheduled daily habit window",
          start,
          end,
          category: "Habit",
          isHabitBlock: true,
          isDraggable: false,
          habitRef: h,
        });
      }
    }

    return overlays;
  }, [habits, date, showHabitOverlay]);

  const allDisplayEvents = useMemo(
    () => [...calendarEvents, ...habitOverlayEvents],
    [calendarEvents, habitOverlayEvents]
  );

  const handleDisconnectGoogle = async () => {
    try {
      await googleApi.disconnect();
      setGoogleConnected(false);
      setCalendarEvents((prev) => prev.filter((ev) => ev.category !== "Google"));
      if (typeof refetchUser === "function") await refetchUser();
      showToast("Google Calendar disconnected.", "info");
    } catch (err) {
      console.error("Failed to disconnect Google", err);
      showToast("Failed to disconnect Google Calendar.", "error");
    }
  };

  const handleConnectGoogle = async () => {
    try {
      const res = await googleApi.authUrl();
      const authWindow = window.open(res.data.url, "_blank", "width=700,height=700");

      const timer = setInterval(async () => {
        if (!authWindow || authWindow.closed) {
          clearInterval(timer);
          if (typeof refetchUser === "function") await refetchUser();

          try {
            const statusRes = await googleApi.status();
            setGoogleConnected(statusRes.data.connected);
            if (statusRes.data.connected) {
              showToast("Google Calendar connected!", "success");
            }
          } catch {
            setGoogleConnected(false);
          }
        }
      }, 1000);
    } catch (err) {
      console.error("Failed to get Google Auth URL", err);
      showToast("Could not connect to Google Calendar. Please try again.", "error");
    }
  };

  const handleNavigate = useCallback((newDate) => setDate(newDate), []);
  const handleViewChange = useCallback((newView) => setView(newView), []);

  const handleSelectEvent = useCallback((event) => {
    setIsEditing(false);
    setEditError("");
    setSelectedEvent(event);
    setEditEventData({
      ...event,
      startStr: toLocalInputValue(event.start),
      endStr: toLocalInputValue(event.end),
    });
  }, []);

  const handleSelectSlot = useCallback((slotInfo) => {
    let start = new Date(slotInfo.start);
    let end = new Date(slotInfo.end);

    // Month-view clicks often produce 00:00 -> 00:00 next day; default to 09:00-10:00
    const isMidnightStart = start.getHours() === 0 && start.getMinutes() === 0;
    const isMidnightEnd = end.getHours() === 0 && end.getMinutes() === 0;
    if ((isMidnightStart && isMidnightEnd) || start.getTime() === end.getTime()) {
      start.setHours(9, 0, 0, 0);
      end = new Date(start.getTime() + 60 * 60 * 1000);
    }

    setAddError("");
    setSlotSelection({ start, end });
    setNewEvent({
      title: "",
      description: "",
      category: "Work",
      customCategory: "",
      startStr: toLocalInputValue(start),
      endStr: toLocalInputValue(end),
    });
  }, []);

  const handleEventDrop = useCallback(
    async ({ event, start, end }) => {
      if (event.category === "Google" || event.isHabitBlock) return;

      const original = [...calendarEvents];
      const updated = calendarEvents.map((e) =>
        e._id === event._id ? { ...e, start, end } : e
      );
      setCalendarEvents(updated);
      try {
        await api.put(`/events/${event._id}`, { start, end });
      } catch (err) {
        console.error("Failed to update event time:", err);
        setCalendarEvents(original);
        showToast("Could not save event changes.", "error");
      }
    },
    [calendarEvents, showToast]
  );

  const handleNewEventChange = (e) => {
    const { name, value } = e.target;
    setNewEvent((prev) => ({ ...prev, [name]: value }));
  };

  const handleAddEvent = async (e) => {
    e.preventDefault();
    if (!newEvent.title.trim()) {
      setAddError("Please enter an event title.");
      return;
    }

    const start = new Date(newEvent.startStr);
    const end = new Date(newEvent.endStr);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      setAddError("Please choose valid start and end times.");
      return;
    }
    if (end <= start) {
      setAddError("End time must be after the start time.");
      return;
    }

    const category =
      newEvent.category === "Custom" && newEvent.customCategory?.trim()
        ? newEvent.customCategory.trim()
        : newEvent.category;

    try {
      const res = await api.post("/events", {
        title: newEvent.title.trim(),
        description: newEvent.description.trim(),
        category,
        start,
        end,
      });
      const created = {
        ...res.data,
        start: new Date(res.data.start),
        end: new Date(res.data.end),
      };
      setCalendarEvents((prev) => [...prev, created]);
      setSlotSelection(null);
      setAddError("");
      showToast("Event added to your calendar!", "success");
    } catch (err) {
      console.error("Failed to add event:", err);
      setAddError("Failed to add event. Please try again.");
    }
  };

  const handleDeleteEvent = async () => {
    if (!selectedEvent) return;
    if (selectedEvent.category === "Google" || selectedEvent.isHabitBlock) {
      return;
    }

    try {
      await api.delete(`/events/${selectedEvent._id}`);
      setCalendarEvents((prev) => prev.filter((ev) => ev._id !== selectedEvent._id));
      setSelectedEvent(null);
      showToast("Event deleted.", "info");
    } catch (err) {
      console.error("Failed to delete event:", err);
      showToast("Failed to delete event.", "error");
    }
  };

  const handleEditFormChange = (e) => {
    const { name, value } = e.target;
    setEditEventData((prev) => ({ ...prev, [name]: value }));
  };

  const handleUpdateEvent = async (e) => {
    e.preventDefault();
    if (!editEventData) return;

    if (!editEventData.title?.trim()) {
      setEditError("Event title cannot be empty.");
      return;
    }

    const start = new Date(editEventData.startStr);
    const end = new Date(editEventData.endStr);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
      setEditError("End time must be after the start time.");
      return;
    }

    try {
      const payload = {
        title: editEventData.title.trim(),
        description: editEventData.description?.trim() || "",
        category:
          editEventData.category === "Custom" && editEventData.customCategory
            ? editEventData.customCategory.trim()
            : editEventData.category,
        start,
        end,
      };
      const res = await api.put(`/events/${editEventData._id}`, payload);
      const updated = {
        ...res.data,
        start: new Date(res.data.start),
        end: new Date(res.data.end),
      };
      setCalendarEvents((prev) =>
        prev.map((ev) => (ev._id === updated._id ? updated : ev))
      );
      setSelectedEvent(null);
      setIsEditing(false);
      setEditEventData(null);
      setEditError("");
      showToast("Event updated!", "success");
    } catch (err) {
      console.error("Failed to update event:", err);
      setEditError("Failed to update event.");
    }
  };

  const handleCompleteHabitFromModal = async (habit) => {
    try {
      const res = await habitsApi.toggle(habit._id);
      const updated = res.data;
      setHabits((prev) => prev.map((h) => (h._id === updated._id ? updated : h)));
      setSelectedEvent(null);

      let msg = `Nice! "${updated.name}" completed (${updated.streak}-day streak)`;
      try {
        const fbRes = await aiApi.generateFeedback({
          habitName: updated.name,
          streak: updated.streak,
          bestStreak: updated.bestStreak,
          category: updated.category,
        });
        msg = fbRes.data?.feedback || msg;
      } catch {
        // fallback message is fine
      }
      showToast(msg, "success");
    } catch (err) {
      console.error("Failed to complete habit from calendar:", err);
      showToast("Could not mark habit complete.", "error");
    }
  };

  const closeModal = () => {
    setSelectedEvent(null);
    setIsEditing(false);
    setSlotSelection(null);
    setEditEventData(null);
    setAddError("");
    setEditError("");
  };

  const activePalette = isDark ? DARK_CATEGORY_STYLES : LIGHT_CATEGORY_STYLES;

  const eventPropGetter = (event) => {
    const scheme = activePalette[event.category] || activePalette.Custom;
    return {
      style: {
        backgroundColor: scheme.bg,
        color: scheme.text,
        borderRadius: 6,
        border: event.isHabitBlock
          ? `1px dashed ${scheme.border}`
          : `1px solid ${scheme.border}`,
        display: "block",
        padding: "2px 6px",
        cursor: "pointer",
        boxShadow: "none",
        fontSize: "0.875rem",
        fontWeight: 500,
      },
    };
  };

  const Legend = () => {
    const keys = Object.keys(activePalette).filter((k) => k !== "Custom");
    return (
      <div className="calendar-legend mt-4 flex flex-wrap gap-2 items-center">
        {keys.map((k) => {
          const scheme = activePalette[k] || activePalette.Custom;
          return (
            <div
              key={k}
              className="legend-chip inline-flex items-center px-3 py-1 rounded-full text-xs font-medium"
              style={{
                backgroundColor: scheme.bg,
                color: scheme.text,
                border:
                  k === "Habit"
                    ? `1px dashed ${scheme.border}`
                    : `1px solid ${scheme.border}`,
              }}
            >
              <span>{k}</span>
            </div>
          );
        })}
      </div>
    );
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-800 dark:text-slate-100">Smart Calendar</h1>
          <p className="text-gray-600 dark:text-slate-300">
            Plan your focus blocks, see daily habit windows, and keep your week balanced.
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-gray-100 dark:border-slate-800 shadow-sm p-6 animate-pulse h-[78vh] min-h-[650px]" />
      </div>
    );
  }

  const selectedHabit = selectedEvent?.habitRef;
  const selectedHabitDoneToday =
    selectedHabit?.lastCompleted &&
    isSameDay(new Date(selectedHabit.lastCompleted), new Date());

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6 pb-16">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
        <div>
          <h1 className="text-3xl font-bold text-gray-800 dark:text-slate-100">Smart Calendar</h1>
          <p className="text-gray-600 dark:text-slate-300">
            Plan your focus blocks, see daily habit windows, and keep your week balanced.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowHabitOverlay((prev) => !prev)}
            className={`px-3.5 py-2 rounded-lg text-sm font-semibold border transition ${
              showHabitOverlay
                ? "bg-mint-green-50 dark:bg-teal-950/60 border-mint-green dark:border-teal-700 text-mint-green-800 dark:text-teal-300"
                : "bg-white dark:bg-slate-800 border-gray-300 dark:border-slate-700 text-gray-700 dark:text-slate-200"
            }`}
          >
            {showHabitOverlay ? "Showing Scheduled Habits" : "Show Scheduled Habits"}
          </button>

          {googleConnected ? (
            <button
              type="button"
              onClick={handleDisconnectGoogle}
              className="bg-red-600 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-red-700 transition-colors"
              aria-label="Disconnect Google Calendar"
            >
              Disconnect Google Calendar
            </button>
          ) : (
            <button
              type="button"
              onClick={handleConnectGoogle}
              className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-blue-700 transition-colors"
              aria-label="Connect Google Calendar"
            >
              Connect Google Calendar
            </button>
          )}
        </div>
      </div>

      <Card>
        <DragAndDropCalendar
          localizer={localizer}
          events={allDisplayEvents}
          style={{ height: "78vh", minHeight: "650px" }}
          scrollToTime={DEFAULT_SCROLL_TIME}
          date={date}
          view={view}
          onNavigate={handleNavigate}
          onView={handleViewChange}
          onSelectEvent={handleSelectEvent}
          selectable
          onSelectSlot={handleSelectSlot}
          onEventDrop={handleEventDrop}
          onEventResize={handleEventDrop}
          resizable
          draggableAccessor={(ev) => ev.category !== "Google" && !ev.isHabitBlock}
          eventPropGetter={eventPropGetter}
          components={{
            agenda: { event: AgendaEvent },
          }}
        />

        <div className="mt-3">
          <Legend />
        </div>
      </Card>

      {/* View / Edit Modal */}
      <Modal
        isOpen={!!selectedEvent}
        onClose={closeModal}
        ariaLabel="Event Details"
      >
        {selectedEvent &&
          (selectedEvent.isHabitBlock && selectedHabit ? (
            <div className="space-y-4">
              <span className="inline-block px-2.5 py-0.5 rounded-full bg-mint-green-100 dark:bg-teal-950/70 text-mint-green-800 dark:text-teal-300 text-xs font-semibold">
                Scheduled Daily Habit
              </span>
              <h2 className="text-2xl font-bold text-gray-900 dark:text-slate-100">{selectedHabit.name}</h2>
              {selectedHabit.description && (
                <p className="text-sm text-gray-600 dark:text-slate-300">{selectedHabit.description}</p>
              )}
              <div className="text-sm text-gray-600 dark:text-slate-300 space-y-1">
                <p>
                  <strong>Window:</strong> {dfnsFormat(selectedEvent.start, "p")} &ndash;{" "}
                  {dfnsFormat(selectedEvent.end, "p")}
                </p>
                <p>
                  <strong>Current Streak:</strong> {selectedHabit.streak || 0} days
                </p>
              </div>

              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    closeModal();
                    navigate("/habits");
                  }}
                  className="px-4 py-2 rounded-lg border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-gray-50 dark:hover:bg-slate-700 text-gray-800 dark:text-slate-200 text-sm font-semibold"
                >
                  Edit in Habits
                </button>
                <button
                  type="button"
                  disabled={selectedHabitDoneToday}
                  onClick={() => handleCompleteHabitFromModal(selectedHabit)}
                  className={`px-4 py-2 rounded-lg text-white text-sm font-semibold ${
                    selectedHabitDoneToday
                      ? "bg-emerald-700 dark:bg-emerald-600 cursor-default"
                      : "bg-mint-green hover:bg-mint-green-600 dark:hover:bg-mint-green-500"
                  }`}
                >
                  {selectedHabitDoneToday ? "Done for Today!" : "Complete Today"}
                </button>
              </div>
            </div>
          ) : selectedEvent.category === "Google" ? (
            <div className="space-y-4">
              <span className="inline-block px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 text-xs font-semibold">
                Synced from Google Calendar (Read-only)
              </span>
              <h2 className="text-2xl font-bold text-gray-900 dark:text-slate-100">{selectedEvent.title}</h2>
              <p className="text-sm text-gray-600 dark:text-slate-300">
                {selectedEvent.description || "No description provided."}
              </p>
              <p className="text-sm text-gray-600 dark:text-slate-300">
                <strong>Starts:</strong> {dfnsFormat(selectedEvent.start, "Pp")}
              </p>
              <p className="text-sm text-gray-600 dark:text-slate-300">
                <strong>Ends:</strong> {dfnsFormat(selectedEvent.end, "Pp")}
              </p>
              <p className="text-xs text-gray-500 dark:text-slate-400">
                Edit or delete this event directly inside Google Calendar.
              </p>
              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-4 py-2 rounded-lg bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-800 dark:text-slate-200 text-sm font-semibold"
                >
                  Close
                </button>
              </div>
            </div>
          ) : isEditing ? (
            <form onSubmit={handleUpdateEvent} className="space-y-4">
              <h2 className="text-xl font-bold text-gray-900 dark:text-slate-100">Edit Event</h2>

              {editError && (
                <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/70 text-red-700 dark:text-red-300 text-sm">
                  {editError}
                </div>
              )}

              <div>
                <label htmlFor="edit-ev-title" className="block text-sm font-medium text-gray-700 dark:text-slate-200 mb-1">
                  Title
                </label>
                <input
                  id="edit-ev-title"
                  type="text"
                  name="title"
                  value={editEventData.title}
                  onChange={handleEditFormChange}
                  className="border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 p-2.5 w-full rounded-lg focus:ring-2 focus:ring-mint-green outline-none"
                />
              </div>

              <div>
                <label htmlFor="edit-ev-desc" className="block text-sm font-medium text-gray-700 dark:text-slate-200 mb-1">
                  Description
                </label>
                <textarea
                  id="edit-ev-desc"
                  name="description"
                  value={editEventData.description || ""}
                  onChange={handleEditFormChange}
                  className="border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 p-2.5 w-full rounded-lg focus:ring-2 focus:ring-mint-green outline-none"
                  rows="2"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="edit-ev-start" className="block text-sm font-medium text-gray-700 dark:text-slate-200 mb-1">
                    Starts
                  </label>
                  <input
                    id="edit-ev-start"
                    type="datetime-local"
                    name="startStr"
                    value={editEventData.startStr || ""}
                    onChange={handleEditFormChange}
                    className="border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 p-2 w-full rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="edit-ev-end" className="block text-sm font-medium text-gray-700 dark:text-slate-200 mb-1">
                    Ends
                  </label>
                  <input
                    id="edit-ev-end"
                    type="datetime-local"
                    name="endStr"
                    value={editEventData.endStr || ""}
                    onChange={handleEditFormChange}
                    className="border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 p-2 w-full rounded-lg text-sm"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="edit-ev-cat" className="block text-sm font-medium text-gray-700 dark:text-slate-200 mb-1">
                  Category
                </label>
                <select
                  id="edit-ev-cat"
                  name="category"
                  value={
                    CATEGORY_OPTIONS.includes(editEventData.category)
                      ? editEventData.category
                      : "Custom"
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    setEditEventData((prev) => ({ ...prev, category: val }));
                  }}
                  className="border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 p-2.5 w-full rounded-lg"
                >
                  {CATEGORY_OPTIONS.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                {(editEventData.category === "Custom" ||
                  !CATEGORY_OPTIONS.includes(editEventData.category)) && (
                  <input
                    type="text"
                    placeholder="Enter custom category"
                    value={
                      editEventData.customCategory ||
                      (CATEGORY_OPTIONS.includes(editEventData.category)
                        ? ""
                        : editEventData.category)
                    }
                    onChange={(e) =>
                      setEditEventData((prev) => ({
                        ...prev,
                        customCategory: e.target.value,
                      }))
                    }
                    className="mt-2 border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 p-2.5 w-full rounded-lg"
                  />
                )}
              </div>

              <div className="flex justify-end space-x-3 pt-2">
                <button
                  type="button"
                  className="px-4 py-2 rounded-lg bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-800 dark:text-slate-200 text-sm font-semibold"
                  onClick={() => {
                    setIsEditing(false);
                    setEditError("");
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-mint-green hover:bg-mint-green-600 dark:hover:bg-mint-green-500 text-white text-sm font-semibold"
                >
                  Save Changes
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <span className="inline-block px-2.5 py-0.5 rounded-full bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-slate-300 text-xs font-semibold">
                {selectedEvent.category || "Event"}
              </span>
              <h2 className="text-2xl font-bold text-gray-900 dark:text-slate-100">{selectedEvent.title}</h2>
              <p className="text-sm text-gray-600 dark:text-slate-300">
                {selectedEvent.description || "No description provided."}
              </p>
              <p className="text-sm text-gray-600 dark:text-slate-300">
                <strong>Starts:</strong> {dfnsFormat(selectedEvent.start, "Pp")}
              </p>
              <p className="text-sm text-gray-600 dark:text-slate-300">
                <strong>Ends:</strong> {dfnsFormat(selectedEvent.end, "Pp")}
              </p>

              <div className="flex justify-end space-x-3 pt-2">
                <button
                  type="button"
                  className="px-4 py-2 rounded-lg bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-800 dark:text-slate-200 text-sm font-semibold"
                  onClick={() => setIsEditing(true)}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold"
                  onClick={handleDeleteEvent}
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
      </Modal>

      {/* Create Event Modal */}
      <Modal
        isOpen={!!slotSelection}
        onClose={closeModal}
        ariaLabel="Add New Event"
      >
        {slotSelection && (
          <form onSubmit={handleAddEvent} className="space-y-4">
            <h2 className="text-xl font-bold text-gray-900 dark:text-slate-100">Add New Event</h2>

            {addError && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/70 text-red-700 dark:text-red-300 text-sm">
                {addError}
              </div>
            )}

            <div>
              <label htmlFor="new-ev-title" className="block text-sm font-medium text-gray-700 dark:text-slate-200 mb-1">
                Event Title
              </label>
              <input
                id="new-ev-title"
                type="text"
                name="title"
                placeholder="e.g., Deep Work Block"
                value={newEvent.title}
                onChange={handleNewEventChange}
                className="border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 placeholder-gray-400 dark:placeholder-slate-400 p-2.5 w-full rounded-lg focus:ring-2 focus:ring-mint-green outline-none"
              />
            </div>

            <div>
              <label htmlFor="new-ev-desc" className="block text-sm font-medium text-gray-700 dark:text-slate-200 mb-1">
                Description (optional)
              </label>
              <input
                id="new-ev-desc"
                type="text"
                name="description"
                placeholder="Notes or agenda"
                value={newEvent.description}
                onChange={handleNewEventChange}
                className="border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 placeholder-gray-400 dark:placeholder-slate-400 p-2.5 w-full rounded-lg focus:ring-2 focus:ring-mint-green outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="new-ev-start" className="block text-sm font-medium text-gray-700 dark:text-slate-200 mb-1">
                  Starts
                </label>
                <input
                  id="new-ev-start"
                  type="datetime-local"
                  name="startStr"
                  value={newEvent.startStr}
                  onChange={handleNewEventChange}
                  className="border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 p-2 w-full rounded-lg text-sm"
                />
              </div>
              <div>
                <label htmlFor="new-ev-end" className="block text-sm font-medium text-gray-700 dark:text-slate-200 mb-1">
                  Ends
                </label>
                <input
                  id="new-ev-end"
                  type="datetime-local"
                  name="endStr"
                  value={newEvent.endStr}
                  onChange={handleNewEventChange}
                  className="border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 p-2 w-full rounded-lg text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="new-ev-cat" className="block text-sm font-medium text-gray-700 dark:text-slate-200 mb-1">
                Category
              </label>
              <select
                id="new-ev-cat"
                name="category"
                value={newEvent.category}
                onChange={(e) =>
                  setNewEvent((prev) => ({ ...prev, category: e.target.value }))
                }
                className="border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 p-2.5 w-full rounded-lg"
              >
                {CATEGORY_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            {newEvent.category === "Custom" && (
              <div>
                <label htmlFor="new-ev-custom-cat" className="block text-sm font-medium text-gray-700 dark:text-slate-200 mb-1">
                  Custom Category
                </label>
                <input
                  id="new-ev-custom-cat"
                  type="text"
                  name="customCategory"
                  placeholder="Enter custom category"
                  value={newEvent.customCategory}
                  onChange={handleNewEventChange}
                  className="border border-subtle-gray dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 p-2.5 w-full rounded-lg focus:ring-2 focus:ring-mint-green outline-none"
                />
              </div>
            )}

            <div className="flex justify-end space-x-3 pt-2">
              <button
                type="button"
                className="px-4 py-2 rounded-lg bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-800 dark:text-slate-200 text-sm font-semibold"
                onClick={closeModal}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-mint-green hover:bg-mint-green-600 dark:hover:bg-mint-green-500 text-white text-sm font-semibold"
              >
                Add Event
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

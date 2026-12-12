import { useEffect } from "react";

export default function Toast({
  message,
  type = "info",
  onClose,
  duration = 3500,
  floating = true,
}) {
  useEffect(() => {
    if (!onClose) return;
    const t = setTimeout(() => onClose(), duration);
    return () => clearTimeout(t);
  }, [onClose, duration]);

  const bg =
    type === "success"
      ? "bg-emerald-600 dark:bg-emerald-700"
      : type === "error"
      ? "bg-red-600 dark:bg-red-700"
      : "bg-energetic-orange dark:bg-amber-600";

  const wrapperClass = floating
    ? "fixed bottom-6 left-1/2 -translate-x-1/2 z-50 w-max max-w-md px-4"
    : "";

  return (
    <div className={wrapperClass}>
      <div
        className={`text-white px-4 py-3 rounded-lg shadow-lg border border-transparent dark:border-white/10 flex items-center justify-between gap-3 ${bg} animate-pop`}
        role="status"
      >
        <span className="text-sm font-medium leading-snug">{message}</span>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="text-white/80 hover:text-white text-sm font-bold leading-none px-1"
            aria-label="Close notification"
          >
            ×
          </button>
        )}
      </div>
    </div>
  );
}
// frontend/src/components/AuthLayout.js
import { FaSeedling } from "react-icons/fa";
import ThemeToggle from "./ThemeToggle";
import { useTheme } from "../context/ThemeContext";

const HIGHLIGHTS = [
  "2-Minute Starter Habits",
  "Schedule-Aware Coach",
  "Burnout Shield",
];

export default function AuthLayout({ title, subtitle, children }) {
  const { isDark } = useTheme();

  return (
    <div className="relative min-h-screen overflow-hidden bg-light-gray-bg dark:bg-slate-950 flex flex-col justify-between p-4 sm:p-6 transition-colors duration-200">
      {/* Subtle ambient background glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage: isDark
            ? `
              radial-gradient(650px circle at 12% 14%, rgba(46, 196, 182, 0.12), transparent 60%),
              radial-gradient(600px circle at 88% 84%, rgba(59, 130, 246, 0.10), transparent 60%),
              radial-gradient(rgba(255, 255, 255, 0.04) 1px, transparent 1px)
            `
            : `
              radial-gradient(650px circle at 12% 14%, rgba(46, 196, 182, 0.14), transparent 60%),
              radial-gradient(600px circle at 88% 84%, rgba(255, 159, 28, 0.10), transparent 60%),
              radial-gradient(rgba(15, 23, 42, 0.045) 1px, transparent 1px)
            `,
          backgroundSize: "100% 100%, 100% 100%, 24px 24px",
        }}
      />

      {/* Top Bar */}
      <header className="relative z-10 max-w-5xl w-full mx-auto flex items-center justify-between">
        <div className="inline-flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-mint-green text-white flex items-center justify-center shadow-sm">
            <FaSeedling className="text-base" />
          </div>
          <span className="font-bold text-lg text-gray-900 dark:text-slate-100">
            Habit Coach
          </span>
        </div>

        <ThemeToggle showLabel />
      </header>

      {/* Main Centered Auth Card */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center py-8">
        <div className="w-full max-w-md bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border border-gray-200/80 dark:border-slate-800 rounded-2xl shadow-xl p-6 sm:p-8 space-y-6">
          <div className="text-center space-y-2">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-mint-green-50 dark:bg-teal-950/70 border border-mint-green-100 dark:border-teal-800/60 flex items-center justify-center">
              <FaSeedling className="text-xl text-mint-green dark:text-mint-green-400" />
            </div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-slate-100">
              {title}
            </h1>
            <p className="text-sm text-gray-600 dark:text-slate-300 leading-relaxed">
              {subtitle}
            </p>
          </div>

          {children}
        </div>

        {/* Quiet Reassurance Chips */}
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {HIGHLIGHTS.map((item) => (
            <span
              key={item}
              className="px-3 py-1 rounded-full text-xs font-medium bg-white/80 dark:bg-slate-900/80 border border-gray-200/80 dark:border-slate-800 text-gray-600 dark:text-slate-300 shadow-sm"
            >
              {item}
            </span>
          ))}
        </div>
      </main>

      <footer className="relative z-10 text-center text-xs text-gray-500 dark:text-slate-400">
        Build calm, consistent routines — one tiny step a day.
      </footer>
    </div>
  );
}

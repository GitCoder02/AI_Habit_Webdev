// frontend/src/components/Navbar.js
import { useState } from "react";
import { NavLink, Link, useNavigate } from "react-router-dom";
import { FaBars, FaTimes } from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import NotificationBell from "./NotificationBell";
import ThemeToggle from "./ThemeToggle";

export default function Navbar() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = () => {
    setMobileOpen(false);
    logout();
    navigate("/login");
  };

  const linkClass = ({ isActive }) =>
    `text-sm font-medium transition-colors duration-200 ${
      isActive
        ? "text-energetic-orange dark:text-amber-400 font-semibold"
        : "text-gray-700 dark:text-slate-300 hover:text-mint-green dark:hover:text-mint-green-400"
    }`;

  const mobileLinkClass = ({ isActive }) =>
    `block px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
      isActive
        ? "bg-energetic-orange-50 dark:bg-amber-950/50 text-energetic-orange dark:text-amber-300 font-semibold"
        : "text-gray-700 dark:text-slate-300 hover:bg-gray-50 dark:hover:bg-slate-800 hover:text-mint-green dark:hover:text-mint-green-400"
    }`;

  return (
    <nav className="bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-gray-100 dark:border-slate-800 shadow-sm sticky top-0 z-30 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex justify-between items-center">
        <Link
          to="/dashboard"
          className="font-bold text-xl text-gray-800 dark:text-slate-100 hover:text-mint-green dark:hover:text-mint-green-400 transition-colors"
        >
          Habit Coach
        </Link>

        {/* Desktop Nav */}
        <div className="hidden md:flex space-x-5 items-center">
          <NavLink to="/dashboard" className={linkClass}>Dashboard</NavLink>
          <NavLink to="/habits" className={linkClass}>Habits</NavLink>
          <NavLink to="/goals" className={linkClass}>Goals</NavLink>
          <NavLink to="/calendar" className={linkClass}>Calendar</NavLink>

          <ThemeToggle />
          <NotificationBell />

          <button
            type="button"
            onClick={handleLogout}
            className="text-sm font-medium text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 transition-colors"
          >
            Logout
          </button>
        </div>

        {/* Mobile Controls */}
        <div className="flex md:hidden items-center gap-2">
          <ThemeToggle />
          <NotificationBell />
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="p-2 rounded-lg text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800"
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <FaTimes className="text-xl" /> : <FaBars className="text-xl" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-gray-100 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 space-y-1">
          <NavLink to="/dashboard" className={mobileLinkClass} onClick={() => setMobileOpen(false)}>
            Dashboard
          </NavLink>
          <NavLink to="/habits" className={mobileLinkClass} onClick={() => setMobileOpen(false)}>
            Habits
          </NavLink>
          <NavLink to="/goals" className={mobileLinkClass} onClick={() => setMobileOpen(false)}>
            Goals
          </NavLink>
          <NavLink to="/calendar" className={mobileLinkClass} onClick={() => setMobileOpen(false)}>
            Calendar
          </NavLink>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
          >
            Logout
          </button>
        </div>
      )}
    </nav>
  );
}

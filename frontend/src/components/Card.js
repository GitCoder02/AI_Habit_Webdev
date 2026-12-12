import React from "react";

export default function Card({ title, children, className = "", interactive = false }) {
  const base = `bg-white dark:bg-slate-900 rounded-xl border border-gray-100 dark:border-slate-800 shadow-sm dark:shadow-black/20 p-5 animate-fade-in-up ${
    interactive ? "transition-shadow duration-200 hover:shadow-md dark:hover:border-slate-700" : ""
  }`;

  return (
    <div className={`${base} ${className}`}>
      {title && (
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-gray-800 dark:text-slate-100">{title}</h3>
        </div>
      )}
      <div>{children}</div>
    </div>
  );
}
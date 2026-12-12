// frontend/src/components/ChatButton.js
import React from 'react';
import { FaComments } from 'react-icons/fa';

export default function ChatButton({ onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="fixed bottom-6 right-6 w-14 h-14 sm:w-16 sm:h-16 bg-mint-green hover:bg-mint-green-600 dark:hover:bg-mint-green-500 text-white rounded-full shadow-lg hover:shadow-xl transition-all transform hover:scale-105 focus:outline-none focus:ring-2 focus:ring-mint-green dark:focus:ring-mint-green-400 focus:ring-offset-2 dark:focus:ring-offset-slate-950 z-40 flex items-center justify-center"
      aria-label="Open AI Chat Coach"
    >
      <FaComments className="text-2xl" />
    </button>
  );
}
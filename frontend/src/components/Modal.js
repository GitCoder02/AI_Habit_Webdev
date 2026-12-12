import React, { useEffect } from 'react';

const Modal = ({ isOpen, onClose, children, ariaLabel = 'Dialog' }) => {
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && onClose) {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 bg-black/50 dark:bg-black/70 dark:backdrop-blur-sm z-40 flex justify-center items-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
    >
      <div
        className="relative bg-white dark:bg-slate-900 border border-transparent dark:border-slate-800 text-gray-900 dark:text-slate-100 p-6 rounded-xl shadow-xl z-50 w-full max-w-md max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="absolute top-3 right-3 w-8 h-8 rounded-lg flex items-center justify-center text-gray-500 dark:text-slate-400 hover:text-gray-800 dark:hover:text-slate-100 hover:bg-gray-100 dark:hover:bg-slate-800 text-xl leading-none"
          >
            ×
          </button>
        )}
        {children}
      </div>
    </div>
  );
};

export default Modal;
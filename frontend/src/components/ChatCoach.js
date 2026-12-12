// frontend/src/components/ChatCoach.js
import { useEffect, useState, useRef } from 'react';
import { useSocket } from '../context/SocketContext';
import { FaPaperPlane, FaRobot, FaUser, FaTimes, FaLightbulb } from 'react-icons/fa';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

const SUGGESTED_QUESTIONS = [
  { icon: '🎯', text: 'Help me with my goals', query: 'Based on my current goals, what should I focus on today?' },
  { icon: '💪', text: 'Improve my habits', query: 'How can I improve consistency with my habits?' },
  { icon: '📅', text: 'Optimize my schedule', query: 'When are my best free time slots this week?' },
  { icon: '🚀', text: 'Boost productivity', query: 'Give me 3 personalized productivity tips based on my data' },
];

export default function ChatCoach({ isOpen, onClose }) {
  const { socket, connected, error: socketError } = useSocket();
  const [error, setError] = useState(null);
  const [messages, setMessages] = useState([]);
  const [inputMessage, setInputMessage] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(true);
  const messagesEndRef = useRef(null);
  const conversationId = 'default';

  // Auto-scroll
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping, showSuggestions]);

  useEffect(() => {
    if (socketError) setError(socketError);
  }, [socketError]);

  // Escape key to close dialog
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

  // Attach chat listeners to the shared socket
  useEffect(() => {
    if (!isOpen || !socket) return;

    const handleHistory = (data) => {
      const formatted = (data.messages || []).map((m) => ({
        role: m.role,
        content: m.content,
        timestamp: m.timestamp,
      }));
      setMessages(formatted);
      if (formatted.length > 0) setShowSuggestions(false);
    };

    const handleResponse = (data) => {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: data.message, timestamp: data.timestamp },
      ]);
      setShowSuggestions(false);
    };

    const handleTyping = (typing) => setIsTyping(typing);
    const handleError = (err) => setError(err?.message || 'Socket error');

    socket.on('chatHistory', handleHistory);
    socket.on('chatResponse', handleResponse);
    socket.on('typing', handleTyping);
    socket.on('error', handleError);

    if (connected) {
      setError(null);
      socket.emit('getChatHistory', { conversationId });
    }

    return () => {
      socket.off('chatHistory', handleHistory);
      socket.off('chatResponse', handleResponse);
      socket.off('typing', handleTyping);
      socket.off('error', handleError);
    };
  }, [isOpen, socket, connected]);

  const sendMessage = (messageText = inputMessage) => {
    if (!messageText.trim() || !socket || !connected) return;

    const userMsg = {
      role: 'user',
      content: messageText.trim(),
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);

    socket.emit('chatMessage', {
      message: messageText.trim(),
      conversationId,
    });

    setInputMessage('');
    setShowSuggestions(false);
  };

  const handleSuggestedQuestion = (query) => sendMessage(query);

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-black/50 dark:bg-black/70 dark:backdrop-blur-sm flex items-center justify-center z-50 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="AI Coach Chat"
    >
      <div
        className="w-full max-w-2xl h-[85vh] sm:h-[620px] rounded-2xl border border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 bg-white dark:bg-slate-900 border-b border-gray-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-mint-green-50 dark:bg-teal-950/70 border border-mint-green-100 dark:border-teal-800/60 rounded-full flex items-center justify-center">
              <FaRobot className="text-mint-green dark:text-mint-green-400 text-lg" />
            </div>
            <div>
              <h3 className="text-gray-900 dark:text-slate-100 font-bold text-base sm:text-lg leading-tight">
                AI Coach
              </h3>
              <div className="mt-0.5">
                {connected ? (
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400" />
                    Online
                  </span>
                ) : error ? (
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                    {error}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                    Connecting...
                  </span>
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-500 dark:text-slate-400 hover:text-gray-800 dark:hover:text-slate-100 hover:bg-gray-100 dark:hover:bg-slate-800 p-2 rounded-lg transition"
            aria-label="Close AI Coach"
            title="Close"
          >
            <FaTimes className="text-lg" />
          </button>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-gray-50/70 dark:bg-slate-950/80">
          {messages.length === 0 && !error && (
            <div className="text-center text-gray-600 dark:text-slate-300 mt-8">
              <div className="w-14 h-14 mx-auto mb-3 rounded-full bg-mint-green-50 dark:bg-teal-950/70 border border-mint-green-100 dark:border-teal-800/60 flex items-center justify-center">
                <FaRobot className="text-2xl text-mint-green dark:text-mint-green-400" />
              </div>
              <p className="text-lg font-semibold text-gray-900 dark:text-slate-100">Hi! I&apos;m your AI Coach</p>
              <p className="text-sm text-gray-600 dark:text-slate-400 mt-1">
                Ask me anything about your habits, goals, or schedule.
              </p>
            </div>
          )}

          {error && !connected && (
            <div className="text-center text-red-700 dark:text-red-300 mt-8 p-4 bg-red-50 dark:bg-red-950/50 rounded-lg border border-red-200 dark:border-red-800/60">
              <p className="font-semibold">Connection Error</p>
              <p className="text-sm mt-1">{error}</p>
            </div>
          )}

          {messages.map((msg, idx) => (
            <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`flex gap-3 max-w-[80%] ${msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}>
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
                    msg.role === 'user'
                      ? 'bg-mint-green text-white'
                      : 'bg-mint-green-50 dark:bg-teal-950/70 border border-mint-green-100 dark:border-teal-800/60 text-mint-green dark:text-mint-green-400'
                  }`}
                >
                  {msg.role === 'user' ? <FaUser className="text-xs" /> : <FaRobot className="text-sm" />}
                </div>

                <div
                  className={`px-4 py-2.5 rounded-2xl ${
                    msg.role === 'user'
                      ? 'bg-mint-green text-white shadow-sm'
                      : 'bg-white dark:bg-slate-800 text-gray-800 dark:text-slate-100 border border-gray-200 dark:border-slate-700 shadow-sm'
                  }`}
                >
                  {msg.role === 'user' ? (
                    <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                  ) : (
                    <div className="text-sm prose prose-sm max-w-none">
                      <ReactMarkdown
                        remarkPlugins={[remarkGfm]}
                        components={{
                          p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
                          ul: ({ children }) => <ul className="list-disc ml-4 mb-2">{children}</ul>,
                          ol: ({ children }) => <ol className="list-decimal ml-4 mb-2">{children}</ol>,
                          li: ({ children }) => <li className="mb-1">{children}</li>,
                          strong: ({ children }) => <strong className="font-bold text-gray-900 dark:text-white">{children}</strong>,
                          em: ({ children }) => <em className="italic">{children}</em>,
                          code: ({ inline, children }) =>
                            inline ? (
                              <code className="bg-gray-100 dark:bg-slate-900 text-gray-800 dark:text-teal-300 px-1 py-0.5 rounded text-xs">{children}</code>
                            ) : (
                              <code className="block bg-gray-100 dark:bg-slate-900 text-gray-800 dark:text-teal-300 p-2 rounded text-xs overflow-x-auto">{children}</code>
                            ),
                        }}
                      >
                        {msg.content}
                      </ReactMarkdown>
                    </div>
                  )}

                  <p className={`text-[10px] mt-1 ${msg.role === 'user' ? 'text-mint-green-100' : 'text-gray-500 dark:text-slate-400'}`}>
                    {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
              </div>
            </div>
          ))}

          {isTyping && (
            <div className="flex justify-start">
              <div className="flex gap-3">
                <div className="w-8 h-8 rounded-full bg-mint-green-50 dark:bg-teal-950/70 border border-mint-green-100 dark:border-teal-800/60 flex items-center justify-center">
                  <FaRobot className="text-mint-green dark:text-mint-green-400 text-sm" />
                </div>
                <div className="bg-white dark:bg-slate-800 px-4 py-3 rounded-2xl border border-gray-200 dark:border-slate-700 shadow-sm">
                  <div className="flex gap-1">
                    <div className="w-2 h-2 bg-gray-400 dark:bg-slate-500 rounded-full animate-bounce"></div>
                    <div className="w-2 h-2 bg-gray-400 dark:bg-slate-500 rounded-full animate-bounce" style={{ animationDelay: '0.1s' }}></div>
                    <div className="w-2 h-2 bg-gray-400 dark:bg-slate-500 rounded-full animate-bounce" style={{ animationDelay: '0.2s' }}></div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {showSuggestions && messages.length === 0 && !isTyping && connected && (
            <div className="mt-4">
              <div className="flex items-center gap-2 mb-3">
                <FaLightbulb className="text-energetic-orange-400" />
                <p className="text-sm font-semibold text-gray-700 dark:text-slate-200">Suggested questions</p>
              </div>
              <div className="grid grid-cols-1 gap-2">
                {SUGGESTED_QUESTIONS.map((s, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSuggestedQuestion(s.query)}
                    className="flex items-center gap-3 p-3 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 hover:border-mint-green dark:hover:border-mint-green-400 hover:bg-mint-green-50/60 dark:hover:bg-slate-800 rounded-xl transition text-left"
                  >
                    <span className="text-xl">{s.icon}</span>
                    <span className="text-sm text-gray-800 dark:text-slate-200 font-medium">{s.text}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Input */}
        <div className="p-4 bg-white dark:bg-slate-900 border-t border-gray-100 dark:border-slate-800">
          <div className="flex gap-2">
            <input
              type="text"
              value={inputMessage}
              onChange={(e) => setInputMessage(e.target.value)}
              onKeyDown={handleKeyPress}
              placeholder={connected ? "Type your message..." : "Connecting..."}
              className="flex-1 px-4 py-3 border border-gray-300 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-mint-green dark:focus:ring-mint-green-400 focus:border-mint-green dark:focus:border-mint-green-400 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 placeholder-gray-400 dark:placeholder-slate-400 text-sm"
              disabled={!connected}
            />
            <button
              type="button"
              onClick={() => sendMessage()}
              disabled={!inputMessage.trim() || !connected}
              className="px-5 py-3 rounded-xl bg-mint-green hover:bg-mint-green-600 dark:hover:bg-mint-green-500 text-white transition disabled:bg-gray-300 dark:disabled:bg-slate-700 dark:disabled:text-slate-500 disabled:cursor-not-allowed shadow-sm"
              aria-label="Send message"
              title="Send"
            >
              <FaPaperPlane />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

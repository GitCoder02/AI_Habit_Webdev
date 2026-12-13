// frontend/src/components/NotificationBell.js
import { useState, useEffect, useRef } from 'react';
import { FaBell, FaTimes, FaCheckDouble, FaTrash } from 'react-icons/fa';
import { notificationsApi } from '../api';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';

const BRAND = {
  blue: "#1D4ED8",
  teal: "#1C7A6E",
};

const TYPE_ICONS = {
  habit_warning: '⚠️',
  goal_stagnation: '🎯',
  streak_alert: '🔥',
  motivation: '💪',
  milestone: '🎉',
};

export default function NotificationBell() {
  const { token } = useAuth();
  const { socket } = useSocket();
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [expandedIds, setExpandedIds] = useState({});
  const [notifPermission, setNotifPermission] = useState(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? window.Notification.permission
      : 'unsupported'
  );
  const dropdownRef = useRef(null);

  // Load notifications
  useEffect(() => {
    if (token) {
      fetchNotifications();
      fetchUnreadCount();
    }
  }, [token]);

  // Subscribe to real-time notifications on shared socket
  useEffect(() => {
    if (!socket) return;

    const handleNewNotification = (notification) => {
      setNotifications((prev) => [notification, ...prev]);
      setUnreadCount((prev) => prev + 1);

      if (typeof window !== 'undefined' && 'Notification' in window && window.Notification.permission === 'granted') {
        new window.Notification('Habit Coach', {
          body: notification.title,
          icon: '/logo192.png',
        });
      }
    };

    socket.on('newNotification', handleNewNotification);

    return () => {
      socket.off('newNotification', handleNewNotification);
    };
  }, [socket]);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const handleEnableBrowserAlerts = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const result = await window.Notification.requestPermission();
      setNotifPermission(result);
    } catch (err) {
      console.warn('[NotificationBell] Permission request failed:', err);
    }
  };

  const fetchNotifications = async () => {
    setLoading(true);
    try {
      const response = await notificationsApi.list();
      setNotifications(response.data.notifications || []);
      setUnreadCount(response.data.unreadCount || 0);
    } catch (error) {
      console.error('[NotificationBell] Error fetching notifications:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchUnreadCount = async () => {
    try {
      const response = await notificationsApi.getUnreadCount();
      setUnreadCount(response.data.count || 0);
    } catch (error) {
      console.error('[NotificationBell] Error fetching unread count:', error);
    }
  };

  const handleMarkAsRead = async (id) => {
    try {
      await notificationsApi.markAsRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n._id === id ? { ...n, read: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (error) {
      console.error('[NotificationBell] Error marking as read:', error);
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      await notificationsApi.markAllAsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch (error) {
      console.error('[NotificationBell] Error marking all as read:', error);
    }
  };

  const handleDelete = async (id) => {
    try {
      await notificationsApi.delete(id);
      const wasUnread = notifications.find((n) => n._id === id)?.read === false;
      setNotifications((prev) => prev.filter((n) => n._id !== id));
      if (wasUnread) {
        setUnreadCount((prev) => Math.max(0, prev - 1));
      }
    } catch (error) {
      console.error('[NotificationBell] Error deleting notification:', error);
    }
  };

  const toggleExpand = (id) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleNotificationClick = (notification) => {
    if (!notification.read) {
      handleMarkAsRead(notification._id);
    }
    if (notification.actionUrl) {
      setIsOpen(false);
      navigate(notification.actionUrl);
    } else if ((notification.message || '').length > 150) {
      toggleExpand(notification._id);
    }
  };

  const formatTimestamp = (timestamp) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  };

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Bell Button */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="relative p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-slate-800 transition"
        title="Notifications"
        aria-label="Open notifications"
        aria-expanded={isOpen}
      >
        <FaBell className="text-gray-600 dark:text-slate-300 text-xl" />
        {unreadCount > 0 && (
          <span
            className="absolute top-0 right-0 w-5 h-5 text-xs text-white rounded-full flex items-center justify-center font-semibold"
            style={{ backgroundColor: BRAND.teal }}
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {/* Dropdown Panel */}
      {isOpen && (
        <div className="fixed sm:absolute right-4 sm:right-0 left-4 sm:left-auto top-16 sm:top-auto sm:mt-2 w-auto sm:w-[26rem] max-h-[75vh] sm:max-h-[600px] bg-white dark:bg-slate-900 rounded-xl border border-gray-200 dark:border-slate-800 shadow-xl z-50 overflow-hidden">
          {/* Header */}
          <div className="p-4 border-b border-gray-200 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-blue-50 to-teal-50 dark:from-slate-800 dark:to-slate-800/80">
            <div>
              <h3 className="font-bold text-gray-800 dark:text-slate-100">Notifications</h3>
              <p className="text-xs text-gray-600 dark:text-slate-400">
                {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up!'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {notifPermission === 'default' && (
                <button
                  type="button"
                  onClick={handleEnableBrowserAlerts}
                  className="text-xs px-2.5 py-1 rounded-lg bg-white dark:bg-slate-700 border border-gray-200 dark:border-slate-600 text-gray-700 dark:text-slate-200 hover:bg-gray-50 dark:hover:bg-slate-600 transition"
                >
                  Enable alerts
                </button>
              )}
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllAsRead}
                  className="text-xs px-3 py-1 rounded-lg text-blue-700 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-slate-700 transition flex items-center gap-1"
                  title="Mark all as read"
                >
                  <FaCheckDouble className="text-sm" />
                  Read all
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1 hover:bg-gray-100 dark:hover:bg-slate-700 rounded transition"
                aria-label="Close notifications"
              >
                <FaTimes className="text-gray-600 dark:text-slate-300" />
              </button>
            </div>
          </div>

          {/* Notification List */}
          <div className="overflow-y-auto max-h-[calc(75vh-5rem)] sm:max-h-[500px]">
            {loading ? (
              <div className="p-8 text-center text-gray-500 dark:text-slate-400">
                <div className="animate-spin w-8 h-8 border-4 border-teal-500 border-t-transparent rounded-full mx-auto mb-2"></div>
                Loading...
              </div>
            ) : notifications.length === 0 ? (
              <div className="p-8 text-center text-gray-500 dark:text-slate-400">
                <FaBell className="text-4xl mx-auto mb-2 text-gray-300 dark:text-slate-600" />
                <p>No notifications yet</p>
                <p className="text-xs mt-1">We&apos;ll notify you when something needs attention</p>
              </div>
            ) : (
              notifications.map((notif) => {
                const msg = notif.message || '';
                const isLong = msg.length > 150;
                const isExpanded = Boolean(expandedIds[notif._id]);

                return (
                <div
                  key={notif._id}
                  className={`p-4 border-b border-gray-100 dark:border-slate-800 hover:bg-gray-50 dark:hover:bg-slate-800/70 transition cursor-pointer ${
                    !notif.read ? 'bg-blue-50/30 dark:bg-teal-950/30' : ''
                  }`}
                  onClick={() => handleNotificationClick(notif)}
                >
                  <div className="flex items-start gap-3">
                    <div className="text-2xl flex-shrink-0">
                      {TYPE_ICONS[notif.type] || '📌'}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <h4 className={`text-sm font-semibold ${!notif.read ? 'text-gray-900 dark:text-slate-100' : 'text-gray-700 dark:text-slate-300'}`}>
                          {notif.title}
                        </h4>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDelete(notif._id);
                          }}
                          className="text-gray-400 dark:text-slate-500 hover:text-red-500 dark:hover:text-red-400 transition flex-shrink-0"
                          title="Delete"
                          aria-label="Delete notification"
                        >
                          <FaTrash className="text-xs" />
                        </button>
                      </div>
                      <p
                        className={`text-xs text-gray-600 dark:text-slate-300 mt-1 leading-relaxed whitespace-pre-line ${
                          isLong && !isExpanded ? 'line-clamp-3' : ''
                        }`}
                      >
                        {msg}
                      </p>
                      {isLong && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleExpand(notif._id);
                          }}
                          className="mt-1 text-xs font-semibold text-mint-green dark:text-teal-400 hover:underline"
                        >
                          {isExpanded ? 'Show less' : 'Read more'}
                        </button>
                      )}
                      <div className="flex items-center gap-2 mt-2">
                        <span className="text-xs text-gray-500 dark:text-slate-400">{formatTimestamp(notif.createdAt)}</span>
                        {!notif.read && (
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: BRAND.teal }}
                            title="Unread"
                          ></span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
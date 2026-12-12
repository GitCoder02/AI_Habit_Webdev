// frontend/src/context/SocketContext.js
import { createContext, useContext, useEffect, useState } from "react";
import io from "socket.io-client";
import { useAuth } from "./AuthContext";

const SOCKET_URL = process.env.REACT_APP_SOCKET_URL || "http://localhost:5000";

const SocketContext = createContext({
  socket: null,
  connected: false,
  error: null,
});

export function SocketProvider({ children }) {
  const { token } = useAuth();
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!token) {
      setSocket(null);
      setConnected(false);
      setError(null);
      return;
    }

    const newSocket = io(SOCKET_URL, {
      auth: { token },
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: 5,
    });

    newSocket.on("connect", () => {
      setConnected(true);
      setError(null);
      newSocket.emit("authenticate", token);
    });

    newSocket.on("connect_error", () => {
      setError("Connection failed. Please try again.");
      setConnected(false);
    });

    newSocket.on("authenticated", (response) => {
      if (response?.success) {
        newSocket.emit("subscribeNotifications");
      } else {
        setError(response?.error || "Authentication failed");
        setConnected(false);
      }
    });

    newSocket.on("disconnect", () => {
      setConnected(false);
    });

    setSocket(newSocket);

    return () => {
      newSocket.close();
    };
  }, [token]);

  return (
    <SocketContext.Provider value={{ socket, connected, error }}>
      {children}
    </SocketContext.Provider>
  );
}

export const useSocket = () => useContext(SocketContext);

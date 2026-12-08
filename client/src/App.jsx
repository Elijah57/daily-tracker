import React, { createContext, useContext, useState, useCallback } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { api, getStoredUser, storeAuth, clearAuth } from './api.js';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import History from './pages/History.jsx';
import Notes from './pages/Notes.jsx';
import Finance from './pages/Finance.jsx';
import Friends from './pages/Friends.jsx';
import Nav from './components/Nav.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

function Protected({ children }) {
  const { user } = useAuth();
  const location = useLocation();
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  return children;
}

export default function App() {
  const [user, setUser] = useState(getStoredUser());

  const login = useCallback((token, u) => {
    storeAuth(token, u);
    setUser(u);
  }, []);

  const logout = useCallback(() => {
    clearAuth();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, login, logout, setUser }}>
      <ErrorBoundary>
        <Routes>
        <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />
        <Route
          path="/"
          element={
            <Protected>
              <Nav />
              <Dashboard />
            </Protected>
          }
        />
        <Route
          path="/history"
          element={
            <Protected>
              <Nav />
              <History />
            </Protected>
          }
        />
        <Route
          path="/notes"
          element={
            <Protected>
              <Nav />
              <Notes />
            </Protected>
          }
        />
        <Route
          path="/finance"
          element={
            <Protected>
              <Nav />
              <Finance />
            </Protected>
          }
        />
        <Route
          path="/friends"
          element={
            <Protected>
              <Nav />
              <Friends />
            </Protected>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </ErrorBoundary>
    </AuthContext.Provider>
  );
}

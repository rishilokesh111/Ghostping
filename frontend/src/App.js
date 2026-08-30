import React, { useState, useEffect } from 'react';
import GhostPingLogin from './components/GhostPingLogin';
import GhostPingLayout from './components/GhostPingLayout';
import { safeLocalStorage, safeSessionStorage } from './storageUtils';

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    try {
      // Clear shared localStorage user if present, so new tabs/windows don't inherit previous accounts
      safeLocalStorage.removeItem('ghostping_user');
      const savedUser = safeSessionStorage.getItem('ghostping_user');
      if (savedUser) {
        setUser(JSON.parse(savedUser));
      }
    } catch (err) {
      console.warn('Could not read user session:', err);
    }
    setLoading(false);
  }, []);

  const handleLogin = (loggedInUser) => {
    try {
      safeSessionStorage.setItem('ghostping_user', JSON.stringify(loggedInUser));
    } catch {}
    setUser(loggedInUser);
  };

  const handleLogout = () => {
    try {
      safeSessionStorage.removeItem('ghostping_user');
      safeLocalStorage.removeItem('ghostping_user');
    } catch {}
    setUser(null);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen w-full bg-[#0b141a]">
        <div className="text-[#00a884] font-semibold text-lg animate-pulse">Loading GhostPing...</div>
      </div>
    );
  }

  return (
    <>
      {user ? (
        <GhostPingLayout user={user} onLogout={handleLogout} onUpdateUser={setUser} />
      ) : (
        <GhostPingLogin onLogin={handleLogin} />
      )}
    </>
  );
}

import React, { useState } from 'react';
import { Ghost, UserPlus, KeyRound, ShieldCheck } from 'lucide-react';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || 'http://localhost:5000';

const GhostPingLogin = ({ onLogin }) => {
  const [mode, setMode] = useState('register'); // 'register' | 'pin_login' | 'recover'
  const [displayName, setDisplayName] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [recoveryInput, setRecoveryInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  /* ── Registration ─────────────────────────────────────────────────── */
  const handleRegister = async (e) => {
    if (e) e.preventDefault();
    if (!displayName.trim()) return;
    setLoading(true);
    setError('');
    try {
      const response = await fetch(`${BACKEND_URL}/api/users/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName: displayName.trim() })
      });
      const data = await response.json();
      if (response.ok) {
        onLogin(data.user);
      } else {
        setError(data.error || 'Registration failed. Please try again.');
      }
    } catch (err) {
      setError('Cannot connect to server. Make sure the backend is running on port 5000.');
    } finally {
      setLoading(false);
    }
  };

  /* ── Direct PIN Login ─────────────────────────────────────────────── */
  const handlePinLogin = async (e) => {
    if (e) e.preventDefault();
    if (!pinInput.trim()) return;
    setLoading(true);
    setError('');
    try {
      const response = await fetch(`${BACKEND_URL}/api/users/login-pin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: pinInput.trim() })
      });
      const data = await response.json();
      if (response.ok) {
        onLogin(data.user);
      } else {
        setError(data.error || 'No user found with this PIN. Check the PIN or Create a New Account.');
      }
    } catch (err) {
      setError('Cannot connect to server. Make sure the backend is running on port 5000.');
    } finally {
      setLoading(false);
    }
  };

  /* ── Recovery ─────────────────────────────────────────────────────── */
  const handleRecover = async (e) => {
    if (e) e.preventDefault();
    if (!recoveryInput.trim()) return;
    setLoading(true);
    setError('');
    try {
      const response = await fetch(`${BACKEND_URL}/api/users/recover`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mnemonic: recoveryInput.trim() })
      });
      const data = await response.json();
      if (response.ok) {
        onLogin(data.user);
      } else {
        setError(data.error || 'Recovery failed. Check your passphrase and try again.');
      }
    } catch (err) {
      setError('Server error during recovery. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex items-center justify-center h-screen w-full bg-[#0b141a] font-sans">
      <div className="bg-[#111b21] border border-[#202c33] p-8 rounded-2xl shadow-2xl flex flex-col items-center w-[440px]">

        {/* Glowing Ghost Logo */}
        <div className="w-18 h-18 mb-4 bg-gradient-to-br from-[#1a2c33] to-[#0a1519] rounded-full flex items-center justify-center border border-[#00a884]/30 shadow-[0_0_20px_rgba(0,168,132,0.15)] relative overflow-hidden group">
          <div className="absolute inset-0 bg-[#00a884] opacity-10 group-hover:opacity-20 transition-opacity"></div>
          <Ghost size={32} className="text-[#00a884] relative z-10" />
        </div>

        {/* Title & Subtitle */}
        <h1 className="text-2xl font-bold text-[#00a884] mb-1">GhostPing</h1>
        <p className="text-[#8696a0] text-[12px] text-center mb-6 px-4 leading-relaxed">
          Ghost-mode chat. Zero tracking, no phone/email verification required.
        </p>

        {/* Auth Mode Tabs */}
        <div className="flex w-full bg-[#0b141a] p-1 rounded-xl mb-6 border border-[#202c33]">
          <button
            type="button"
            onClick={() => { setMode('register'); setError(''); }}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-lg transition-all border-none cursor-pointer ${
              mode === 'register' ? 'bg-[#00a884] text-[#111b21] shadow-md' : 'text-[#8696a0] hover:text-[#e9edef] bg-transparent'
            }`}
          >
            <UserPlus size={14} />
            New Account
          </button>
          <button
            type="button"
            onClick={() => { setMode('pin_login'); setError(''); }}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-lg transition-all border-none cursor-pointer ${
              mode === 'pin_login' ? 'bg-[#00a884] text-[#111b21] shadow-md' : 'text-[#8696a0] hover:text-[#e9edef] bg-transparent'
            }`}
          >
            <KeyRound size={14} />
            PIN Login
          </button>
          <button
            type="button"
            onClick={() => { setMode('recover'); setError(''); }}
            className={`flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-lg transition-all border-none cursor-pointer ${
              mode === 'recover' ? 'bg-[#00a884] text-[#111b21] shadow-md' : 'text-[#8696a0] hover:text-[#e9edef] bg-transparent'
            }`}
          >
            <ShieldCheck size={14} />
            Recover
          </button>
        </div>

        {/* Error Banner */}
        {error && (
          <div className="w-full mb-4 px-4 py-2.5 bg-red-500/10 border border-red-500/30 rounded-lg text-red-400 text-[12px] text-center">
            {error}
          </div>
        )}

        {mode === 'register' && (
          /* ── Register Form ─────────────────────────────────────────── */
          <form onSubmit={handleRegister} className="w-full">
            <div className="w-full mb-5">
              <label className="block text-[10px] font-bold text-[#8696a0] tracking-wider mb-2 uppercase text-center">
                Enter a Display Name
              </label>
              <input
                type="text"
                id="ghostping-display-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="E.g., DarkKnight"
                maxLength={25}
                className="w-full bg-[#0b141a] border border-[#202c33] rounded-lg px-4 py-3 text-sm text-[#e9edef] placeholder-[#4b5d67] outline-none focus:border-[#00a884] transition-colors shadow-inner"
                autoFocus
                required
              />
            </div>

            <button
              type="submit"
              id="ghostping-join-btn"
              disabled={!displayName.trim() || loading}
              className="w-full bg-[#00a884] hover:bg-[#00bfa5] disabled:bg-[#00a884]/50 disabled:cursor-not-allowed text-[#111b21] font-bold py-3 rounded-lg transition-colors text-sm shadow-lg shadow-[#00a884]/10 cursor-pointer"
            >
              {loading ? 'Creating Secure Account…' : 'Generate Secure ID & Create Account'}
            </button>
          </form>
        )}

        {mode === 'pin_login' && (
          /* ── PIN Login Form ───────────────────────────────────────── */
          <form onSubmit={handlePinLogin} className="w-full">
            <div className="w-full mb-5">
              <label className="block text-[10px] font-bold text-[#8696a0] tracking-wider mb-2 uppercase text-center">
                Enter your User PIN (e.g., USER-XXXX)
              </label>
              <input
                type="text"
                id="ghostping-pin-input"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.toUpperCase())}
                placeholder="E.g., AL69-VF6K"
                maxLength={12}
                className="w-full bg-[#0b141a] border border-[#202c33] rounded-lg px-4 py-3 text-sm text-[#e9edef] placeholder-[#4b5d67] outline-none focus:border-[#00a884] transition-colors shadow-inner uppercase tracking-wider text-center font-mono"
                autoFocus
                required
              />
            </div>

            <button
              type="submit"
              id="ghostping-pin-login-btn"
              disabled={!pinInput.trim() || loading}
              className="w-full bg-[#00a884] hover:bg-[#00bfa5] disabled:bg-[#00a884]/50 disabled:cursor-not-allowed text-[#111b21] font-bold py-3 rounded-lg transition-colors text-sm shadow-lg shadow-[#00a884]/10 cursor-pointer"
            >
              {loading ? 'Authenticating PIN…' : 'Sign In with PIN'}
            </button>
          </form>
        )}

        {mode === 'recover' && (
          /* ── Recovery Form ─────────────────────────────────────────── */
          <form onSubmit={handleRecover} className="w-full">
            <div className="w-full mb-5">
              <label className="block text-[10px] font-bold text-[#8696a0] tracking-wider mb-2 uppercase text-center">
                Enter your 12-word recovery phrase
              </label>
              <textarea
                id="ghostping-recovery-phrase"
                value={recoveryInput}
                onChange={(e) => setRecoveryInput(e.target.value)}
                placeholder="E.g., apple banana cherry danger eagle forest..."
                rows={3}
                className="w-full bg-[#0b141a] border border-[#202c33] rounded-lg px-4 py-3 text-sm text-[#e9edef] placeholder-[#4b5d67] outline-none focus:border-[#00a884] transition-colors shadow-inner resize-none"
                autoFocus
                required
              />
            </div>

            <button
              type="submit"
              id="ghostping-recover-btn"
              disabled={!recoveryInput.trim() || loading}
              className="w-full bg-[#00a884] hover:bg-[#00bfa5] disabled:bg-[#00a884]/50 disabled:cursor-not-allowed text-[#111b21] font-bold py-3 rounded-lg transition-colors text-sm shadow-lg shadow-[#00a884]/10 cursor-pointer"
            >
              {loading ? 'Recovering Account…' : 'Verify & Recover Account'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

export default GhostPingLogin;

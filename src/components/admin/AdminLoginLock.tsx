import React, { useState } from 'react';
import { Lock, AlertCircle, Loader2, LogIn } from 'lucide-react';

interface AdminLoginLockProps {
  isLoggingIn: boolean;
  loginError: string | null;
  onLogin: (email: string, password: string) => void;
  onReturnToSite: () => void;
}

export const AdminLoginLock: React.FC<AdminLoginLockProps> = ({
  isLoggingIn,
  loginError,
  onLogin,
  onReturnToSite,
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    onLogin(email.trim(), password);
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4 selection:bg-[#FDB813] selection:text-[#002B66]">
      <div className="bg-white rounded-3xl border border-slate-800 shadow-2xl p-8 max-w-md w-full space-y-6 text-center animate-in fade-in">
        <div className="w-16 h-16 bg-[#002B66] text-[#FDB813] rounded-2xl flex items-center justify-center mx-auto shadow-lg">
          <Lock className="w-8 h-8" />
        </div>

        <div className="space-y-1">
          <span className="text-[11px] font-black text-[#002B66] uppercase tracking-widest bg-[#FDB813]/20 px-3 py-1 rounded-full border border-[#FDB813]">
            Route /admin
          </span>
          <h1 className="text-2xl font-black text-[#1A1A1A] pt-2">FIDAR Admin Studio</h1>
          <p className="text-xs text-slate-500 font-medium">Sign in with your authorized admin email and password</p>
        </div>

        {loginError && (
          <div className="p-3.5 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs font-bold flex items-center justify-center gap-2 animate-in fade-in text-left">
            <AlertCircle className="w-5 h-5 shrink-0 text-red-600" />
            <span>{loginError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="pt-2 space-y-3 text-left">
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">Admin Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="info@fidarbs.at"
              className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-[#002B66] focus:outline-none text-sm text-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-[#002B66] focus:outline-none text-sm text-slate-800"
            />
          </div>
          <button
            type="submit"
            disabled={isLoggingIn}
            className="w-full py-3.5 px-6 rounded-xl bg-[#002B66] hover:bg-[#001f4d] text-white font-bold text-sm shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-95 disabled:opacity-60"
          >
            {isLoggingIn ? (
              <Loader2 className="w-5 h-5 animate-spin text-[#FDB813]" />
            ) : (
              <LogIn className="w-4 h-4 text-[#FDB813]" />
            )}
            <span>{isLoggingIn ? 'Signing in...' : 'Sign in'}</span>
          </button>
        </form>

        <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 font-medium">
          <button
            onClick={onReturnToSite}
            className="hover:text-[#002B66] flex items-center gap-1 transition-colors"
          >
            <span>← Return to Public Website</span>
          </button>
          <span>Fidar BestSupplier GmbH</span>
        </div>
      </div>
    </div>
  );
};

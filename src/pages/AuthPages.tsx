import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db, googleProvider } from '../lib/firebase';
import { useStore } from '../context/StoreContext';

interface AuthPagesProps {
  mode: 'login' | 'register' | 'forgot';
}

export const AuthPages: React.FC<AuthPagesProps> = ({ mode }) => {
  const { navigate, settings, showToast } = useStore();
  const redirectTarget = new URLSearchParams(window.location.search).get('redirect') || '/account';

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [marketingOptIn, setMarketingOptIn] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  const formatAuthError = (err: unknown): string => {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/operation-not-allowed') {
      return 'Email/Password sign-in is not yet enabled in Firebase Console (Authentication → Sign-in method → Email/Password). You can enable it there or use Google Sign-In below.';
    }
    if (code === 'auth/email-already-in-use') {
      return 'An account with this email already exists. Please sign in instead.';
    }
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
      return 'Invalid email or password.';
    }
    if (code === 'auth/weak-password') {
      return 'Password must be at least 6 characters.';
    }
    return err instanceof Error ? err.message : 'Authentication failed.';
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Signed in successfully.', 'success');
      navigate(redirectTarget);
    } catch (err) {
      setErrorMsg(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    const cleanEmail = email.trim().toLowerCase();

    if (mode === 'forgot') {
      setLoading(true);
      try {
        await sendPasswordResetEmail(auth, cleanEmail);
        setInfoMsg(`A secure expiring password reset link has been sent to ${cleanEmail}.`);
      } catch (err) {
        setErrorMsg(formatAuthError(err));
      } finally {
        setLoading(false);
      }
      return;
    }

    if (mode === 'register') {
      if (fullName.trim().length < 2) {
        setErrorMsg('Please enter your full name.');
        return;
      }
      if (password.length < 6) {
        setErrorMsg('Password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('Passwords do not match.');
        return;
      }
      setLoading(true);
      try {
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        await updateProfile(cred.user, { displayName: fullName.trim() });
        await setDoc(doc(db, 'users', cred.user.uid), {
          uid: cred.user.uid,
          fullName: fullName.trim(),
          email: cleanEmail,
          phone: '',
          role: 'customer',
          status: 'active',
          marketingOptIn,
          wishlist: [],
          recentlyViewed: [],
          orderCount: 0,
          lifetimeSpendPkr: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await sendEmailVerification(cred.user);
        showToast('Account created. Verification email sent!', 'success');
        navigate(redirectTarget);
      } catch (err) {
        setErrorMsg(formatAuthError(err));
      } finally {
        setLoading(false);
      }
      return;
    }

    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, cleanEmail, password);
      showToast(`Welcome back to ${settings.brandName}.`, 'success');
      navigate(redirectTarget);
    } catch (err) {
      setErrorMsg(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-14">
      <div className="bg-white border border-zinc-200 rounded-xl p-6 sm:p-8 space-y-6">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold text-[#111111]">
            {mode === 'register'
              ? 'Create Account'
              : mode === 'forgot'
              ? 'Reset Password'
              : `Sign In to ${settings.brandName}`}
          </h1>
          <p className="text-xs text-zinc-600">
            {mode === 'register'
              ? 'Track orders, save delivery details, and message support directly.'
              : mode === 'forgot'
              ? 'We will send a secure expiring reset link to your email.'
              : 'Access your orders, wishlist, and real-time support threads.'}
          </p>
        </div>

        {errorMsg && (
          <div role="alert" className="p-3 text-xs bg-red-50 border border-red-200 text-red-800 rounded-lg">
            {errorMsg}
          </div>
        )}

        {infoMsg && (
          <div role="status" className="p-3 text-xs bg-emerald-50 border border-emerald-200 text-[#065F46] rounded-lg">
            {infoMsg}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {mode === 'register' && (
            <div>
              <label htmlFor="auth-fullname" className="block text-xs font-medium text-zinc-700 mb-1">
                Full Name *
              </label>
              <input
                id="auth-fullname"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-medium text-zinc-700 mb-1">
              Email Address *
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg"
            />
          </div>

          {mode !== 'forgot' && (
            <div>
              <label htmlFor="auth-password" className="block text-xs font-medium text-zinc-700 mb-1">
                Password *
              </label>
              <input
                id="auth-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg"
              />
            </div>
          )}

          {mode === 'register' && (
            <>
              <div>
                <label htmlFor="auth-confirm-password" className="block text-xs font-medium text-zinc-700 mb-1">
                  Confirm Password *
                </label>
                <input
                  id="auth-confirm-password"
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg"
                />
              </div>

              <label className="flex items-start gap-2 text-xs text-zinc-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={marketingOptIn}
                  onChange={(e) => setMarketingOptIn(e.target.checked)}
                  className="mt-0.5 accent-[#111111]"
                />
                <span>Send me occasional seasonal drop alerts and cart reminders.</span>
              </label>
            </>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 px-4 text-sm font-semibold bg-[#111111] text-white rounded-lg hover:bg-zinc-800 disabled:opacity-50"
          >
            {loading
              ? 'Please wait...'
              : mode === 'register'
              ? 'Create Account'
              : mode === 'forgot'
              ? 'Send Reset Link'
              : 'Sign In'}
          </button>
        </form>

        {mode !== 'forgot' && (
          <>
            <div className="relative text-center text-xs text-zinc-400">
              <span className="bg-white px-2 relative z-10">or</span>
              <div className="absolute inset-x-0 top-1/2 border-t border-zinc-200" />
            </div>
            <button
              type="button"
              disabled={loading}
              onClick={() => void handleGoogleSignIn()}
              className="w-full py-2.5 px-4 text-xs font-semibold border border-zinc-300 text-[#111111] rounded-lg hover:bg-zinc-50"
            >
              Continue with Google
            </button>
          </>
        )}

        <div className="pt-2 border-t border-zinc-100 flex items-center justify-between text-xs text-zinc-600">
          {mode === 'login' ? (
            <>
              <button type="button" onClick={() => navigate('/forgot-password')} className="hover:underline">
                Forgot password?
              </button>
              <button type="button" onClick={() => navigate('/register')} className="font-semibold text-[#111111] hover:underline">
                Create account →
              </button>
            </>
          ) : (
            <button type="button" onClick={() => navigate('/login')} className="font-semibold text-[#111111] hover:underline">
              ← Back to Sign In
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

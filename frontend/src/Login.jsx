
import { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithPopup,
  updateProfile
} from 'firebase/auth';

import { auth } from './firebase';
import './Login.css';

export default function Login() {
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleAuth = async (event) => {
    event.preventDefault();
    setError('');
    setLoading(true);

    try {
      if (mode === 'signup') {
        if (!name.trim()) throw new Error('Enter your name.');

        const result = await createUserWithEmailAndPassword(
          auth, email, password
        );

        await updateProfile(result.user, {
          displayName: name.trim()
        });
      } else {
        await signInWithEmailAndPassword(auth, email, password);
      }

      // main.jsx detects the Firebase login automatically.

    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setLoading(true);

    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">

      <div className="login-glow glow-one"></div>
      <div className="login-glow glow-two"></div>

      <div className="login-layout">

        <div className="login-brand">
          <div className="login-logo">CA</div>

          <h1>Crick<span>Auction</span></h1>
          <div className="brand-line"></div>

          <p className="brand-tagline">
            YOUR GROUP. YOUR TEAMS. YOUR AUCTION.
          </p>

          <div className="cricket-visual">
            <div className="cricket-ball">🏏</div>
            <div className="visual-circle circle-one"></div>
            <div className="visual-circle circle-two"></div>
          </div>

          <p className="brand-description">
            Every player has a price.
            <br />
            Every bid changes the game.
          </p>
        </div>

        <div className="login-card">

          <div className="login-card-top">
            <span className="login-status">
              <i></i> PRIVATE LEAGUE ACCESS
            </span>
            <span className="login-version">CA / 01</span>
          </div>

          <div className="login-heading">
            <p>{mode === 'login' ? 'WELCOME BACK' : 'JOIN THE LEAGUE'}</p>

            <h2>
              {mode === 'login' ? (
                <>Ready to <span>play?</span></>
              ) : (
                <>Create your <span>account.</span></>
              )}
            </h2>

            <span>
              {mode === 'login'
                ? 'Sign in to access your cricket auction workspace.'
                : 'Create your account to enter CrickAuction.'}
            </span>
          </div>

          <form onSubmit={handleAuth} className="login-form">

            {mode === 'signup' && (
              <label>
                FULL NAME
                <input
                  type="text"
                  placeholder="Enter your name"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  required
                />
              </label>
            )}

            <label>
              EMAIL ADDRESS
              <input
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={e => setEmail(e.target.value)}
                required
              />
            </label>

            <label>
              PASSWORD
              <input
                type="password"
                placeholder="Minimum 6 characters"
                value={password}
                onChange={e => setPassword(e.target.value)}
                minLength={6}
                required
              />
            </label>

            {error && (
              <div className="login-error">
                <span>!</span>
                {error}
              </div>
            )}

            <button className="login-submit" disabled={loading}>
              {loading
                ? 'PLEASE WAIT...'
                : mode === 'login'
                  ? 'SIGN IN TO YOUR ACCOUNT'
                  : 'CREATE ACCOUNT'}
              <span>→</span>
            </button>

          </form>

          <div className="login-divider">
            <span></span>
            OR CONTINUE WITH
            <span></span>
          </div>

          <button
            type="button"
            className="google-button"
            onClick={handleGoogle}
            disabled={loading}
          >
            <svg viewBox="0 0 48 48" width="19" height="19">
              <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
              <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.76 7.18l7.73 6C44.42 37.91 46.98 31.7 46.98 24.55z"/>
              <path fill="#FBBC05" d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.76-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.87.93 7.52 2.56 10.78l7.97-6.19z"/>
              <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6c-2.15 1.45-4.92 2.3-8.18 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
            </svg>
            Continue with Google
          </button>

          <div className="login-switch">
            {mode === 'login'
              ? "Don't have an account?"
              : 'Already have an account?'}

            <button
              type="button"
              onClick={() => {
                setMode(mode === 'login' ? 'signup' : 'login');
                setError('');
              }}
            >
              {mode === 'login' ? 'Create account' : 'Sign in'}
            </button>
          </div>

          <div className="login-footer">
            <span>CRICKAUCTION © 2026</span>
            <span>BUILT FOR THE GAME.</span>
          </div>

        </div>

      </div>
    </div>
  );
}

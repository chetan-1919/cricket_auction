
import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { onAuthStateChanged } from 'firebase/auth';

import { auth } from './firebase';
import { AuthContext } from './context/AuthContext';
import App from './App.jsx';
import Login from './Login.jsx';
import './styles.css';

const API = import.meta.env.VITE_API_URL || 'http://localhost:4000';

function Root() {
  const [user, setUser] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [authError, setAuthError] = useState('');

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setAuthError('');

      if (!currentUser) {
        setUser(null);
        setCheckingAuth(false);
        return;
      }

      setCheckingAuth(true);

      try {
        const token = await currentUser.getIdToken();

        const response = await fetch(`${API}/api/users/me`, {
          headers: {
            Authorization: `Bearer ${token}`
          }
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || 'Could not register user profile');
        }

        const fullProfile = {
          ...data,
          displayName: data.name || currentUser.displayName || currentUser.email,
          email: data.email || currentUser.email,
          role: data.role || 'spectator',
          getIdToken: (forceRefresh) => currentUser.getIdToken(forceRefresh),
          firebaseUser: currentUser
        };

        setUser(fullProfile);
      } catch (error) {
        console.error('User profile sync failed:', error);
        setAuthError(error.message);
        setUser(null);
      } finally {
        setCheckingAuth(false);
      }
    });

    return () => unsubscribe();
  }, []);

  if (checkingAuth) {
    return <div className="loading-screen">Verifying account...</div>;
  }

  if (authError) {
    return (
      <div className="loading-screen">
        <p>{authError}</p>
        <button onClick={() => auth.signOut()}>
          Sign out and try again
        </button>
      </div>
    );
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        role: user?.role || 'spectator',
        firebaseUser: user?.firebaseUser || null
      }}
    >
      {user ? <App user={user} /> : <Login />}
    </AuthContext.Provider>
  );
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>
);

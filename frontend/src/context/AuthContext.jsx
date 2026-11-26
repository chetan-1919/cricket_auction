import { createContext, useContext } from 'react';

export const AuthContext = createContext({
  user: null,
  role: null,
  firebaseUser: null
});

export const useAuth = () => useContext(AuthContext);

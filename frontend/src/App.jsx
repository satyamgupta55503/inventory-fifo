import { useCallback, useState } from 'react';
import { clearToken, getToken } from './api.js';
import Dashboard from './components/Dashboard.jsx';
import Login from './components/Login.jsx';

export default function App() {
  const [authenticated, setAuthenticated] = useState(Boolean(getToken()));

  const logout = useCallback(() => {
    clearToken();
    setAuthenticated(false);
  }, []);

  return authenticated ? (
    <Dashboard onLogout={logout} />
  ) : (
    <Login onSuccess={() => setAuthenticated(true)} />
  );
}

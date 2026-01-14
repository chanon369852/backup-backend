import { useEffect, useState, useCallback } from 'react';
import { CurrentUser } from '../types/api';
import { getCurrentUser } from '../services/api';
import { mockUserProfile } from '../data/mockDashboard';

interface UseCurrentUserResult {
  user: CurrentUser | null;
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

export const useCurrentUser = (): UseCurrentUserResult => {
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchUser = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const token = window.localStorage.getItem('token');
      if (!token) {
        setUser(mockUserProfile as CurrentUser);
        return;
      }
      const data = await getCurrentUser();
      setUser(data);
    } catch (err: any) {
      const message = err?.response?.data?.message || err?.message || 'Unable to load current user';
      setError(message);
      setUser(mockUserProfile as CurrentUser);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUser();
  }, [fetchUser]);

  return { user, loading, error, refetch: fetchUser };
};

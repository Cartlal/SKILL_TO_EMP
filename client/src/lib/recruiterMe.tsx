import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { get } from './api';
import { useAuth } from './auth';

export interface RecruiterMe {
  role: 'admin' | 'manager' | 'recruiter' | 'interviewer';
  permissions: string[];
  ownerId: string;
  company: string;
  status: 'none' | 'pending' | 'approved' | 'rejected';
}

interface RecruiterMeContextValue {
  me: RecruiterMe | null;
  loading: boolean;
  can: (permission: string) => boolean;
  reload: () => Promise<void>;
}

const RecruiterMeContext = createContext<RecruiterMeContextValue>({
  me: null,
  loading: false,
  can: () => true,
  reload: async () => undefined
});

export function RecruiterMeProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [me, setMe] = useState<RecruiterMe | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (user?.role !== 'recruiter') {
      setMe(null);
      return;
    }
    setLoading(true);
    try {
      setMe(await get<RecruiterMe>('/recruiter/me'));
    } catch {
      setMe(null);
    } finally {
      setLoading(false);
    }
  }, [user?.id, user?.role]);

  useEffect(() => {
    void load();
  }, [load]);

  const can = useCallback(
    (permission: string) => {
      if (!me) return true;
      return me.permissions.includes(permission);
    },
    [me]
  );

  return (
    <RecruiterMeContext.Provider value={{ me, loading, can, reload: load }}>
      {children}
    </RecruiterMeContext.Provider>
  );
}

export function useRecruiterMe(): RecruiterMeContextValue {
  return useContext(RecruiterMeContext);
}

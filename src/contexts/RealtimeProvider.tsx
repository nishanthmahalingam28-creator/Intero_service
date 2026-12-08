import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { supabase } from '@/lib/supabase';

interface RealtimeContextType {
  refreshKey: number;
}

const RealtimeContext = createContext<RealtimeContextType>({
  refreshKey: 0,
});

export function RealtimeProvider({ children }: { children: ReactNode }) {
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const channel = supabase
      .channel('global-realtime')

      // Tickets
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tickets' },
        () => setRefreshKey((k) => k + 1)
      )

      // Ticket history
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'ticket_history' },
        () => setRefreshKey((k) => k + 1)
      )

      // Products
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'products' },
        () => setRefreshKey((k) => k + 1)
      )

      // Customers
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'customers' },
        () => setRefreshKey((k) => k + 1)
      )

      // Engineer assignments
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'profiles' },
        () => setRefreshKey((k) => k + 1)
      )

      // Transfer requests
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'transfer_requests' },
        () => setRefreshKey((k) => k + 1)
      )

      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  return (
    <RealtimeContext.Provider value={{ refreshKey }}>
      {children}
    </RealtimeContext.Provider>
  );
}

export function useRealtime() {
  return useContext(RealtimeContext);
}
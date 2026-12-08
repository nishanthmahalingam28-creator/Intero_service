import { useCallback, useState } from 'react';
import { toast as showToast } from '@/components/ui/Feedback';

export interface ToastState {
  message: string;
  kind: 'success' | 'error' | 'info';
}

export function useToast() {
  const [, setLast] = useState<ToastState | null>(null);

  const toast = useCallback((message: string, kind: ToastState['kind'] = 'success') => {
    setLast({ message, kind });
    showToast(message, kind);
  }, []);

  return { toast };
}

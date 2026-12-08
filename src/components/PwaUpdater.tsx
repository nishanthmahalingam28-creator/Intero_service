import { useRegisterSW } from 'virtual:pwa-register/react';
import { Button } from '@/components/ui/Button';

export default function PwaUpdater() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  if (!needRefresh) return null;

  const handleUpdate = async () => {
    await updateServiceWorker(true);
    window.location.reload();
  };

  return (
    <div className="fixed bottom-4 right-4 z-50 rounded-xl bg-white p-4 shadow-lg">
      <p className="mb-2 text-sm">
        A new version is available.
      </p>
      <Button onClick={handleUpdate}>
        Update
      </Button>
    </div>
  );
}
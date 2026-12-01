export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

let swRegistration: ServiceWorkerRegistration | null = null;
const updateListeners = new Set<(waiting: boolean) => void>();

export const subscribeSwUpdates = (listener: (waiting: boolean) => void): (() => void) => {
  updateListeners.add(listener);
  if (swRegistration?.waiting) listener(true);
  return () => {
    updateListeners.delete(listener);
  };
};

export const registerServiceWorker = async (): Promise<ServiceWorkerRegistration | null> => {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  if (!import.meta.env.PROD) {
    return null;
  }
  try {
    const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    swRegistration = registration;

    if (registration.waiting) {
      updateListeners.forEach((fn) => fn(true));
    }

    registration.addEventListener('updatefound', () => {
      const installing = registration.installing;
      if (!installing) return;
      installing.addEventListener('statechange', () => {
        if (installing.state === 'installed' && navigator.serviceWorker.controller) {
          updateListeners.forEach((fn) => fn(true));
        }
      });
    });

    return registration;
  } catch {
    return null;
  }
};

export const applyServiceWorkerUpdate = (): void => {
  if (swRegistration?.waiting) {
    swRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
    window.location.reload();
  }
};

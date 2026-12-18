import { useEffect } from 'react';
import { serializeUrlState } from '../domain/url-state';
import { usePresentationStore } from './presentation';

/**
 * Маршруты презентационных режимов (§4, Ф5): native History API,
 * popstate и односторонняя синхронизация store → URL. Без роутер-зависимостей.
 */
export function usePresentationRouting(): void {
  useEffect(() => {
    const initial = usePresentationStore.getState().syncFromUrl();
    const initialPath = serializeUrlState(initial);
    window.history.replaceState(null, '', initialPath);

    const onPop = () => {
      usePresentationStore.getState().syncFromUrl();
    };
    window.addEventListener('popstate', onPop);

    const unsubscribe = usePresentationStore.subscribe((state) => {
      const path = serializeUrlState({ mode: state.mode, slide: state.slide });
      if (path !== window.location.pathname) {
        window.history.pushState(null, '', path);
      }
    });

    return () => {
      window.removeEventListener('popstate', onPop);
      unsubscribe();
    };
  }, []);
}
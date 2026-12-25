import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Keeps a chat scroll container pinned to the bottom while streaming,
 * unless the user manually scrolls up to read earlier messages.
 */
export function useAutoScroll(dependency) {
  const containerRef = useRef(null);
  const pinnedRef = useRef(true);
  const [showScrollButton, setShowScrollButton] = useState(false);

  const checkPosition = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const isNearBottom = distanceFromBottom < 96;
    pinnedRef.current = isNearBottom;
    setShowScrollButton(!isNearBottom);
  }, []);

  const scrollToBottom = useCallback((behavior = 'smooth') => {
    const el = containerRef.current;
    if (!el) return;
    pinnedRef.current = true;
    setShowScrollButton(false);
    el.scrollTo({
      top: el.scrollHeight,
      behavior,
    });
  }, []);

  useEffect(() => {
    if (pinnedRef.current) {
      const el = containerRef.current;
      if (el) {
        el.scrollTop = el.scrollHeight;
      }
    }
  }, [dependency]);

  return {
    containerRef,
    showScrollButton,
    onScroll: checkPosition,
    scrollToBottom,
  };
}

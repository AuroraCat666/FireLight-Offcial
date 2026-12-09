import { useRef, useState } from 'react';

export default function useGlassDrag() {
  const gesture = useRef(null);
  const [preview, setPreview] = useState(null);

  const findItem = (event) => {
    const item = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-glass-item]');
    return item && event.currentTarget.contains(item) ? item : null;
  };

  function finish(event, commit) {
    const start = gesture.current;
    if (start?.id !== event.pointerId) return;
    const item = commit && start.dragging ? findItem(event) : null;
    gesture.current = null;
    setPreview(null);
    if (item) {
      item.focus({ preventScroll: true });
      item.click();
    }
  }

  return {
    preview,
    dragHandlers: {
      onPointerDown(event) {
        if (!event.isPrimary || event.button !== 0 || !findItem(event)) return;
        gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, dragging: false };
      },
      onPointerMove(event) {
        const start = gesture.current;
        if (start?.id !== event.pointerId) return;
        if (!start.dragging) {
          const distance = Math.abs(event.clientX - start.x);
          if (distance < 7 || distance < Math.abs(event.clientY - start.y)) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          start.dragging = true;
        }
        setPreview(findItem(event)?.dataset.glassItem ?? null);
      },
      onPointerUp: (event) => finish(event, true),
      onPointerCancel: (event) => finish(event, false),
      onLostPointerCapture: (event) => finish(event, false),
      onPointerLeave(event) {
        if (!gesture.current?.dragging) finish(event, false);
      },
    },
  };
}

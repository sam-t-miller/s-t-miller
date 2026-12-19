interface CardPosition {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface LiftedCard<Item> extends CardPosition {
  item: Item;
  rank: number | undefined;
}

function targetRank(x: number, y: number) {
  const slot = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-rank]');
  return slot ? Number(slot.dataset.rank) : undefined;
}

export function createOrderingDrag<Item>(
  onLift: () => void,
  onDrop: (item: Item, rank: number) => void,
  onTap: (item: Item | undefined, rank: number | null) => void,
) {
  let lifted = $state.raw<LiftedCard<Item>>();
  let pointer: {
    id: number;
    x: number;
    y: number;
    item: Item | undefined;
    bounds: DOMRect;
  } | undefined;

  function start(event: PointerEvent, item: Item | undefined) {
    if (!event.isPrimary || event.button !== 0 || pointer) return;
    const card = event.currentTarget as HTMLElement;
    card.setPointerCapture(event.pointerId);
    pointer = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      item,
      bounds: card.getBoundingClientRect(),
    };
  }

  function move(event: PointerEvent) {
    if (pointer?.id !== event.pointerId || pointer.item === undefined) return;
    const { clientX: x, clientY: y } = event;
    const dx = x - pointer.x;
    const dy = y - pointer.y;
    if (!lifted) {
      if (Math.hypot(dx, dy) < 6) return;
      onLift();
    }
    const { left, top, width, height } = pointer.bounds;
    const touch = event.pointerType === 'touch';
    lifted = {
      item: pointer.item,
      left: touch ? Math.max(4, Math.min(left + dx, document.documentElement.clientWidth - width - 4)) : left + dx,
      // Give fingers a clear view of the card and the drop target.
      top: touch ? Math.max(4, y - height - 8) : top + dy,
      width,
      height,
      rank: targetRank(x, y),
    };
  }

  function cancel() {
    pointer = undefined;
    lifted = undefined;
  }

  function losePointer(event: PointerEvent) {
    if (pointer?.id === event.pointerId) cancel();
  }

  function drop(event: PointerEvent, rank: number | null) {
    if (pointer?.id !== event.pointerId) return;
    const { item } = pointer;
    const wasLifted = !!lifted;
    cancel();
    if (wasLifted && item !== undefined) {
      const target = targetRank(event.clientX, event.clientY);
      if (target) onDrop(item, target);
    } else {
      // Touch browsers may suppress the synthetic click after pointer capture.
      onTap(item, rank);
    }
  }

  return {
    get lifted() { return lifted; },
    start, move, cancel, losePointer, drop,
  };
}

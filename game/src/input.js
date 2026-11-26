// Keyboard and UI button state for Skyline Courier.

const PREVENT_CODES = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Enter']);

export function createInputController(targetWindow = window) {
  const held = new Set();
  const pending = [];
  let invertPitch = false;

  const queueAction = (type, value = null) => pending.push({ type, value });

  function onKeyDown(event) {
    const { code } = event;
    if (PREVENT_CODES.has(code)) event.preventDefault();
    if (held.has(code)) return;
    held.add(code);

    if (code === 'Enter' || code === 'NumpadEnter') queueAction('confirm');
    else if (code === 'KeyR') queueAction('restart');
    else if (code === 'KeyP') queueAction('pause');
    else if (code === 'Escape') queueAction('menu');
    else if (code === 'KeyC') queueAction('toggleCamera');
    else if (code === 'Space') queueAction('dropParcel');
    else if (code === 'KeyM') queueAction('toggleMute');
    else if (code === 'KeyI') { invertPitch = !invertPitch; queueAction('toggleInvert', invertPitch); }
    else if (code === 'Digit1' || code === 'Numpad1') queueAction('selectMission', 0);
    else if (code === 'Digit2' || code === 'Numpad2') queueAction('selectMission', 1);
    else if (code === 'Digit3' || code === 'Numpad3') queueAction('selectMission', 2);
  }

  targetWindow.addEventListener('keydown', onKeyDown);
  targetWindow.addEventListener('keyup', (e) => held.delete(e.code));
  targetWindow.addEventListener('blur', () => held.clear());

  return {
    get pitch() {
      const raw = (held.has('ArrowUp') ? 1 : 0) - (held.has('ArrowDown') ? 1 : 0);
      return invertPitch ? -raw : raw;
    },
    get roll() {
      return (held.has('ArrowRight') ? 1 : 0) - (held.has('ArrowLeft') ? 1 : 0);
    },
    get throttleDelta() {
      const up = held.has('KeyW') || held.has('ShiftLeft') || held.has('ShiftRight') ? 1 : 0;
      const dn = held.has('KeyS') || held.has('ControlLeft') || held.has('ControlRight') ? 1 : 0;
      return up - dn;
    },
    get brake() {
      return held.has('KeyS') || held.has('ControlLeft') || held.has('ControlRight') || held.has('KeyB');
    },
    get invertPitch() { return invertPitch; },
    get anyFlightInput() {
      return held.has('ArrowUp') || held.has('ArrowDown') || held.has('ArrowLeft') || held.has('ArrowRight') || held.has('KeyW') || held.has('ShiftLeft');
    },
    triggerAction: queueAction,
    consumeActions: () => (pending.length ? pending.splice(0, pending.length) : []),
    resetHeldKeys: () => held.clear(),
  };
}

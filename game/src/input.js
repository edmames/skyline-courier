// Keyboard and UI button state for Skyline Courier.

const PREVENT_DEFAULT_CODES = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Space',
  'Enter',
]);

export function createInputController(targetWindow = window) {
  const heldKeys = new Set();
  const pendingActions = [];
  let invertPitch = false;

  function queueAction(type, value = null) {
    pendingActions.push({ type, value });
  }

  function onKeyDown(event) {
    const { code } = event;
    if (PREVENT_DEFAULT_CODES.has(code)) {
      event.preventDefault();
    }

    const firstPress = !heldKeys.has(code);
    heldKeys.add(code);

    if (!firstPress) return;

    if (code === 'Enter' || code === 'NumpadEnter') {
      queueAction('confirm');
    } else if (code === 'KeyR') {
      queueAction('restart');
    } else if (code === 'KeyP') {
      queueAction('pause');
    } else if (code === 'Escape') {
      queueAction('menu');
    } else if (code === 'KeyC') {
      queueAction('toggleCamera');
    } else if (code === 'Space') {
      queueAction('dropParcel');
    } else if (code === 'KeyM') {
      queueAction('toggleMute');
    } else if (code === 'KeyI') {
      invertPitch = !invertPitch;
      queueAction('toggleInvert', invertPitch);
    } else if (code === 'Digit1' || code === 'Numpad1') {
      queueAction('selectMission', 0);
    } else if (code === 'Digit2' || code === 'Numpad2') {
      queueAction('selectMission', 1);
    } else if (code === 'Digit3' || code === 'Numpad3') {
      queueAction('selectMission', 2);
    }
  }

  function onKeyUp(event) {
    heldKeys.delete(event.code);
  }

  function onWindowBlur() {
    heldKeys.clear();
  }

  targetWindow.addEventListener('keydown', onKeyDown);
  targetWindow.addEventListener('keyup', onKeyUp);
  targetWindow.addEventListener('blur', onWindowBlur);

  return {
    get pitch() {
      const up = heldKeys.has('ArrowUp') ? 1 : 0;
      const down = heldKeys.has('ArrowDown') ? 1 : 0;
      const raw = up - down;
      return invertPitch ? -raw : raw;
    },

    get roll() {
      const right = heldKeys.has('ArrowRight') ? 1 : 0;
      const left = heldKeys.has('ArrowLeft') ? 1 : 0;
      return right - left;
    },

    get throttleDelta() {
      const up =
        heldKeys.has('KeyW') ||
        heldKeys.has('ShiftLeft') ||
        heldKeys.has('ShiftRight')
          ? 1
          : 0;
      const down =
        heldKeys.has('KeyS') ||
        heldKeys.has('ControlLeft') ||
        heldKeys.has('ControlRight')
          ? 1
          : 0;
      return up - down;
    },

    get brake() {
      return (
        heldKeys.has('KeyS') ||
        heldKeys.has('ControlLeft') ||
        heldKeys.has('ControlRight') ||
        heldKeys.has('KeyB')
      );
    },

    get invertPitch() {
      return invertPitch;
    },

    get anyFlightInput() {
      return (
        heldKeys.has('ArrowUp') ||
        heldKeys.has('ArrowDown') ||
        heldKeys.has('ArrowLeft') ||
        heldKeys.has('ArrowRight') ||
        heldKeys.has('KeyW') ||
        heldKeys.has('ShiftLeft')
      );
    },

    triggerAction(type, value = null) {
      queueAction(type, value);
    },

    consumeActions() {
      if (pendingActions.length === 0) return [];
      return pendingActions.splice(0, pendingActions.length);
    },

    resetHeldKeys() {
      heldKeys.clear();
    },
  };
}

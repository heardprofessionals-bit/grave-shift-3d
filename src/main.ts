import { Soundscape } from './engine/audio.js';
import { CustomerRig } from './engine/customerRig.js';
import { FpsController } from './engine/fpsController.js';
import { buildGasStationScene, type CarVariant } from './engine/gasStation.js';
import { createEngineRenderer } from './engine/renderer.js';
import {
  formatClock,
  GraveShiftSession,
  loadSave,
  writeSave,
} from './game/simulation.js';
import { TrafficManager } from './game/traffic.js';
import type { NightNumber } from './game/types.js';

type AppScreen = 'loading' | 'title' | 'howto' | 'settings' | 'playing' | 'result';

function bootstrap(): void {
  const container = document.getElementById('app')!;
  const aspect =
    (container.clientWidth || window.innerWidth) /
    Math.max(1, container.clientHeight || window.innerHeight);

  const fps = new FpsController(aspect);
  const { renderer, scene, setBloomEnabled, renderMain, updatePerf } = createEngineRenderer(
    container,
    fps.camera,
  );
  const gasStation = buildGasStationScene(scene, fps);
  const soundscape = new Soundscape();
  const traffic = new TrafficManager(gasStation);

  // 3 Concurrent Shopper Rigs
  const rigs: CustomerRig[] = [
    new CustomerRig(scene),
    new CustomerRig(scene),
    new CustomerRig(scene),
  ];
  const rigPositions = rigs.map((r) => r.group.position);
  for (const r of rigs) gasStation.interactables.push(r.group);

  // UI elements
  const crtOverlay = document.getElementById('crt-overlay')!;
  const vhsLoader = document.getElementById('vhs-loader')!;
  const vhsStatus = document.getElementById('vhs-status')!;
  const vhsBarFill = document.getElementById('vhs-bar-fill')!;
  const titleScreen = document.getElementById('title-screen')!;
  const howtoScreen = document.getElementById('howto-screen')!;
  const settingsScreen = document.getElementById('settings-screen')!;
  const resultScreen = document.getElementById('result-screen')!;
  const hud = document.getElementById('hud')!;

  const btnClockIn = document.getElementById('btn-clock-in')!;
  const btnContinue = document.getElementById('btn-continue') as HTMLButtonElement;
  const btnHowto = document.getElementById('btn-howto')!;
  const btnSettings = document.getElementById('btn-settings')!;
  const btnHowtoClose = document.getElementById('btn-howto-close')!;
  const btnSettingsResume = document.getElementById('btn-settings-resume')!;
  const btnSettingsQuit = document.getElementById('btn-settings-quit')!;
  const optCrt = document.getElementById('opt-crt') as HTMLInputElement;
  const optBloom = document.getElementById('opt-bloom') as HTMLInputElement;
  const optSens = document.getElementById('opt-sens') as HTMLInputElement;
  const optTouch = document.getElementById('opt-touch') as HTMLInputElement;
  const optMute = document.getElementById('opt-mute') as HTMLInputElement;
  const optVol = document.getElementById('opt-vol') as HTMLInputElement;

  const mobileControls = document.getElementById('mobile-controls')!;
  const joyZone = document.getElementById('joy-zone')!;
  const joyKnob = document.getElementById('joy-knob')!;
  const lookZone = document.getElementById('look-zone')!;
  const btnMobileUse = document.getElementById('btn-mobile-use')!;
  const btnMobileLog = document.getElementById('btn-mobile-log')!;
  const btnMobilePause = document.getElementById('btn-mobile-pause')!;
  const btnHoldServe = document.getElementById('btn-hold-serve')!;
  const btnHoldRefuse = document.getElementById('btn-hold-refuse')!;
  const btnHoldSheriff = document.getElementById('btn-hold-sheriff')!;

  const hudNight = document.getElementById('hud-night')!;
  const hudClock = document.getElementById('hud-clock')!;
  const hudPay = document.getElementById('hud-pay')!;
  const barSan = document.getElementById('bar-san')!;
  const barRep = document.getElementById('bar-rep')!;
  const barLaw = document.getElementById('bar-law')!;
  const valSan = document.getElementById('val-san')!;
  const valRep = document.getElementById('val-rep')!;
  const valLaw = document.getElementById('val-law')!;
  const radioBanner = document.getElementById('hud-radio-banner')!;
  const hudPrompt = document.getElementById('hud-prompt')!;
  const holdActions = document.getElementById('hold-actions')!;
  const holdServeFill = document.getElementById('hold-serve-fill')!;
  const holdRefuseFill = document.getElementById('hold-refuse-fill')!;
  const holdSheriffFill = document.getElementById('hold-sheriff-fill')!;

  const dialogueModal = document.getElementById('dialogue-modal')!;
  const dlgSpeaker = document.getElementById('dlg-speaker')!;
  const dlgText = document.getElementById('dlg-text')!;
  const dlgOptions = document.getElementById('dlg-options')!;
  const dlgClose = document.getElementById('dlg-close')!;

  const logbookModal = document.getElementById('logbook-modal')!;
  const logContent = document.getElementById('log-content')!;
  const logClose = document.getElementById('log-close')!;

  const cctvModal = document.getElementById('cctv-modal')!;
  const cctvCanvas = document.getElementById('cctv-canvas') as HTMLCanvasElement;
  const cctvClose = document.getElementById('cctv-close')!;
  const cctvCamBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('.cctv-cam-btn'));

  const resTitle = document.getElementById('res-title')!;
  const resBody = document.getElementById('res-body')!;
  const resStats = document.getElementById('res-stats')!;
  const resPrimary = document.getElementById('res-primary')!;
  const resSecondary = document.getElementById('res-secondary')!;

  let screen: AppScreen = 'loading';
  let settingsReturnScreen: AppScreen = 'title';
  let session: GraveShiftSession | null = null;
  let saveState = loadSave();

  const keys = new Set<string>();
  let touchEnabled =
    window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  optTouch.checked = touchEnabled;

  let joyX = 0;
  let joyY = 0;
  let joyPointerId: number | null = null;
  let lookPointerId: number | null = null;
  let lookLastX = 0;
  let lookLastY = 0;

  let pointerServeHeld = false;
  let pointerRefuseHeld = false;
  let pointerSheriffHeld = false;

  let holdServe = 0;
  let holdRefuse = 0;
  let holdSheriff = 0;
  let radioTimer = 0;
  let currentTargetId: string | null = null;
  let activeCctvCam = 0;
  let cctvModalThrottle = 0;
  let nextSpawnCursor = 0;
  let staticSpikeCooldown = 0;
  let stareTimer = 0;

  const carVariants: CarVariant[] = ['sedan', 'suv', 'pickup', 'ev'];
  const carColors = ['#3b495e', '#61342c', '#2d4739', '#4c4f57', '#6b5b3e'];

  const getCounterRig = (): CustomerRig | null => {
    if (!session || !session.currentCustomer) return null;
    return rigs.find((r) => r.activeProfile === session!.currentCustomer) ?? null;
  };

  const isCounterRigReady = (): boolean => {
    const r = getCounterRig();
    return r !== null && r.phase === 'at_counter';
  };

  const fillShopperSlots = (): void => {
    if (!session) return;
    while (nextSpawnCursor < session.customers.length) {
      const slot = traffic.acquireNextEntrySlot();
      if (slot === null) break;

      const rig = rigs[slot]!;
      if (rig.phase !== 'idle_none') break;

      const custIdx = nextSpawnCursor++;
      const profile = session.customers[custIdx]!;
      const spot = gasStation.carSpots[slot]!;
      const queuePosition = Math.max(0, custIdx - session.customerIndex);
      const preferGas = custIdx % 2 === 0;

      rig.setCustomer(profile, spot);
      traffic.startEntry(
        slot,
        carVariants[custIdx % carVariants.length]!,
        carColors[custIdx % carColors.length]!,
        preferGas,
        () => {
          const activeQ = session
            ? Math.max(0, session.customers.indexOf(profile) - session.customerIndex)
            : queuePosition;
          rig.beginStoreEntry(slot, activeQ);
        },
      );
    }
  };

  rigs.forEach((rig, slot) => {
    rig.onDoorCross = () => {
      gasStation.triggerDoorSwing();
      soundscape.playDoorChime();
    };
    rig.onBathroomDoorCross = () => {
      gasStation.triggerBathroomDoorSwing();
    };
    rig.onArrivedAtCounter = () => {
      syncHud();
    };
    rig.onEnteredCarToLeave = () => {
      rig.setCustomer(null);
      traffic.requestExit(slot);
    };
  });

  const syncTouchVisibility = (): void => {
    mobileControls.classList.toggle('hidden', !touchEnabled || screen !== 'playing');
  };

  const tryLockPointer = (): void => {
    if (!touchEnabled && document.pointerLockElement !== renderer.domElement) {
      renderer.domElement.requestPointerLock?.();
    }
  };

  const refreshTitleButtons = (): void => {
    saveState = loadSave();
    btnContinue.disabled = saveState.unlockedNight <= 1;
    btnContinue.textContent =
      saveState.unlockedNight > 1 ? `CONTINUE (NIGHT ${saveState.unlockedNight})` : 'CONTINUE';
  };

  const setScreen = (next: AppScreen): void => {
    screen = next;
    vhsLoader.classList.toggle('hidden', next !== 'loading');
    titleScreen.classList.toggle('hidden', next !== 'title');
    howtoScreen.classList.toggle('hidden', next !== 'howto');
    settingsScreen.classList.toggle('hidden', next !== 'settings');
    resultScreen.classList.toggle('hidden', next !== 'result');
    hud.classList.toggle('hidden', next !== 'playing');

    if (next !== 'playing') {
      dialogueModal.classList.add('hidden');
      logbookModal.classList.add('hidden');
      cctvModal.classList.add('hidden');
      if (document.pointerLockElement === renderer.domElement) {
        document.exitPointerLock();
      }
    }
    if (next === 'title') refreshTitleButtons();
    syncTouchVisibility();
  };

  const showRadioBanner = (text: string, duration = 7.5): void => {
    radioBanner.textContent = text;
    radioBanner.classList.remove('hidden');
    radioTimer = duration;
  };

  const syncHud = (): void => {
    if (!session) return;
    hudNight.textContent = `NIGHT ${session.night} · ${session.config.dateLabel}`;
    hudClock.textContent = formatClock(session.clockMin);
    hudPay.textContent = `$${session.pay.toFixed(2)} · SHERIFF CALLS: ${session.sheriffCallsLeft}`;
    barSan.style.width = `${session.san}%`;
    barRep.style.width = `${session.rep}%`;
    barLaw.style.width = `${session.law}%`;
    valSan.textContent = String(session.san);
    valRep.textContent = String(session.rep);
    valLaw.textContent = String(session.law);
    holdActions.classList.toggle('hidden', !isCounterRigReady());
  };

  const startNight = (night: NightNumber): void => {
    soundscape.unlock();
    session = new GraveShiftSession(night);
    traffic.reset();
    nextSpawnCursor = 0;
    stareTimer = 0;
    for (const r of rigs) r.setCustomer(null);
    fps.resetPosition();
    fillShopperSlots();
    holdServe = 0;
    holdRefuse = 0;
    holdSheriff = 0;
    syncHud();
    showRadioBanner(session.config.radioBroadcast, 8.5);
    setScreen('playing');
    tryLockPointer();
  };

  const openModal = (which: 'dialogue' | 'logbook' | 'cctv'): void => {
    if (document.pointerLockElement === renderer.domElement) {
      document.exitPointerLock();
    }
    if (which === 'dialogue') {
      dialogueModal.classList.remove('hidden');
    } else if (which === 'cctv') {
      cctvModal.classList.remove('hidden');
    } else {
      logContent.innerHTML = (session?.logbook ?? [])
        .map((e) => `<div class="log-entry"><strong>[${e.timeLabel}]</strong> ${e.text}</div>`)
        .join('');
      logbookModal.classList.remove('hidden');
    }
  };

  const closeModals = (): void => {
    dialogueModal.classList.add('hidden');
    logbookModal.classList.add('hidden');
    cctvModal.classList.add('hidden');
    if (screen === 'playing') tryLockPointer();
  };

  const openCustomerDialogue = (): void => {
    if (!session || !session.currentCustomer) return;
    const c = session.currentCustomer;
    dlgSpeaker.textContent = `${c.name.toUpperCase()} (${c.archetype})`;
    dlgText.textContent = c.greeting;
    dlgOptions.innerHTML = '';

    const addOption = (label: string, reply: string, logNote: string): void => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = label;
      btn.addEventListener('click', () => {
        if (!session) return;
        session.applyActionCost();
        session.addLog(logNote);
        dlgText.textContent = `"${reply}"`;
        syncHud();
      });
      dlgOptions.appendChild(btn);
    };

    addOption('Ask: How is the night going?', c.dialogue.smallTalk, `Asked ${c.name} small talk.`);
    addOption('Ask: Where are you headed?', c.dialogue.destination, `Asked ${c.name} destination: "${c.dialogue.destination}"`);
    addOption('Ask: What year is it?', c.dialogue.currentYear, `Asked ${c.name} year: "${c.dialogue.currentYear}"`);
    addOption(
      'Inspect item & cash on counter',
      `Item: ${c.itemName} ($${c.itemPrice.toFixed(2)}). Cash: ${c.cashNote}`,
      `Inspected ${c.name}'s cash: ${c.cashNote}`,
    );

    if (c.dialogue.behindCounterRequest) {
      addOption(
        'Ask why they want behind the counter',
        c.dialogue.behindCounterRequest,
        'The Gentleman insisted on coming behind the counter.',
      );
    }

    openModal('dialogue');
  };

  const applyAdaptiveScrutiny = (source: 'cctv' | 'mirror' | 'register' | 'dialogue'): void => {
    if (!session) return;
    const escalated = session.recordObservation(source);
    const activeRig = getCounterRig();
    if (activeRig) {
      activeRig.triggerObservationReaction(source);
      if (escalated) activeRig.escalateTell(escalated);
    }
  };

  const inspectObject = (id: string): void => {
    if (!session) return;
    const c = session.currentCustomer;
    if (id === 'customer') {
      if (!isCounterRigReady()) {
        showRadioBanner('Wait for the visitor to bring their items to the counter.', 3);
      } else {
        applyAdaptiveScrutiny('dialogue');
        openCustomerDialogue();
      }
      return;
    }
    if (id === 'breaker') {
      soundscape.playClickCue();
      if (session.powerOutage) {
        session.powerOutage = false;
        session.addLog('Reset breaker panel in Storage Room — power restored.');
        showRadioBanner('Breaker reset! Store LEDs restored.', 4);
      } else {
        showRadioBanner('Breaker panel: All circuits nominal.', 3);
      }
      return;
    }
    if (id === 'register') {
      if (!c || !isCounterRigReady()) {
        showRadioBanner('Register drawer is closed. Waiting for visitor at counter.', 3);
      } else {
        session.applyActionCost();
        applyAdaptiveScrutiny('register');
        const note = `Register check — ${c.itemName} ($${c.itemPrice.toFixed(2)}). ${c.cashNote}`;
        session.addLog(note);
        showRadioBanner(note, 5.5);
        syncHud();
      }
      return;
    }
    if (id === 'monitors') {
      soundscape.playClickCue();
      session.applyActionCost();
      applyAdaptiveScrutiny('cctv');
      session.addLog('Checked live CCTV feeds.');
      syncHud();
      openModal('cctv');
      return;
    }
    if (id === 'mirror') {
      applyAdaptiveScrutiny('mirror');
      const mTell = c?.tells.find((t) => t.id === 'mirror_anomaly');
      const msg = mTell
        ? 'SHOPLIFT MIRROR: A visitor is missing from the reflection!'
        : 'Shoplift Mirror: All visitors reflect normally.';
      session.addLog(msg);
      showRadioBanner(msg, 4.5);
      return;
    }
    if (id === 'radio') {
      showRadioBanner(session.config.radioBroadcast, 7.5);
      const escalated = session.recordRadioPlay();
      for (const r of rigs) {
        r.triggerRadioReaction();
        if (escalated && r === getCounterRig()) r.escalateTell(escalated);
      }
      return;
    }
    if (id === 'phone') {
      if (!c || !isCounterRigReady()) {
        showRadioBanner('Dial tone… only call Deputy Vance when a visitor is at the counter.', 3.5);
      } else {
        handleDecision('sheriff');
      }
    }
  };

  const handleDecision = (action: 'serve' | 'refuse' | 'sheriff'): void => {
    if (!session || session.ended) return;
    const leavingRig = getCounterRig();
    const res = session.resolveCustomer(action);
    showRadioBanner(res.outcomeText, 5.5);

    leavingRig?.startLeaving();

    if (res.shiftFailed) {
      resTitle.textContent = 'SHIFT TERMINATED';
      resBody.textContent = res.failReason ?? 'You did not survive the shift.';
      resStats.innerHTML = `Night ${session.night} · Clock: ${formatClock(session.clockMin)}<br>SAN ${session.san} · REP ${session.rep} · LAW ${session.law}`;
      resPrimary.textContent = `RETRY NIGHT ${session.night}`;
      resPrimary.onclick = () => startNight(session!.night);
      setScreen('result');
      return;
    }

    if (res.shiftWon) {
      const nextNight = Math.min(5, session.night + 1) as NightNumber;
      writeSave({
        unlockedNight: Math.max(saveState.unlockedNight, nextNight) as NightNumber,
        totalPay: Math.round((saveState.totalPay + session.pay) * 100) / 100,
      });
      const isFinal = session.night === 5;
      resTitle.textContent = isFinal ? 'ALL 5 NIGHTS SURVIVED' : `NIGHT ${session.night} COMPLETE`;
      resBody.textContent = isFinal
        ? '6:00 AM. Sunlight breaks over Route 9. You survived Halloween at the Gas-N-Go.'
        : `6:00 AM. You survived until dawn and earned $${session.pay.toFixed(2)}.`;
      resStats.innerHTML = `Shift Pay: $${session.pay.toFixed(2)}<br>SAN ${session.san} · REP ${session.rep} · LAW ${session.law}`;
      resPrimary.textContent = isFinal ? 'PLAY AGAIN (NIGHT 1)' : `CLOCK IN: NIGHT ${nextNight}`;
      resPrimary.onclick = () => startNight(isFinal ? 1 : nextNight);
      setScreen('result');
      return;
    }

    // Promote all active non-leaving shoppers forward in the queue line
    const activeSession = session;
    if (activeSession) {
      rigs.forEach((r) => {
        if (
          r.activeProfile &&
          r.phase !== 'idle_none' &&
          r.phase !== 'leaving_to_car' &&
          r.phase !== 'driving_out'
        ) {
          const qPos = Math.max(
            0,
            activeSession.customers.indexOf(r.activeProfile) - activeSession.customerIndex,
          );
          r.promoteToCounterCenter(qPos);
        }
      });
    }
    syncHud();
  };

  // Button bindings
  btnClockIn.addEventListener('click', () => startNight(1));
  btnContinue.addEventListener('click', () => startNight(saveState.unlockedNight));
  btnHowto.addEventListener('click', () => setScreen('howto'));
  btnHowtoClose.addEventListener('click', () => setScreen('title'));
  btnSettings.addEventListener('click', () => {
    settingsReturnScreen = 'title';
    btnSettingsQuit.classList.add('hidden');
    setScreen('settings');
  });
  btnSettingsResume.addEventListener('click', () => {
    setScreen(settingsReturnScreen);
    if (settingsReturnScreen === 'playing') tryLockPointer();
  });
  btnSettingsQuit.addEventListener('click', () => setScreen('title'));
  resSecondary.addEventListener('click', () => setScreen('title'));

  optCrt.addEventListener('change', () => crtOverlay.classList.toggle('crt-active', optCrt.checked));
  optBloom.addEventListener('change', () => setBloomEnabled(optBloom.checked));
  optSens.addEventListener('input', () => {
    fps.sensitivity = Number(optSens.value);
  });
  optTouch.addEventListener('change', () => {
    touchEnabled = optTouch.checked;
    syncTouchVisibility();
  });
  optMute.addEventListener('change', () => soundscape.setMuted(optMute.checked));
  optVol.addEventListener('input', () => soundscape.setVolume(Number(optVol.value)));

  cctvClose.addEventListener('click', closeModals);
  for (const btn of cctvCamBtns) {
    btn.addEventListener('click', () => {
      soundscape.playClickCue();
      activeCctvCam = Number(btn.dataset.cam ?? 0);
      for (const b of cctvCamBtns) b.classList.toggle('active', b === btn);
    });
  }

  // Mobile / Touch Controls
  const updateJoystick = (clientX: number, clientY: number): void => {
    const rect = joyZone.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const maxR = 42;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    joyX = dx / maxR;
    joyY = -dy / maxR;
    joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
  };

  joyZone.addEventListener('pointerdown', (e) => {
    if (joyPointerId !== null) return;
    joyPointerId = e.pointerId;
    joyZone.setPointerCapture(e.pointerId);
    updateJoystick(e.clientX, e.clientY);
  });
  joyZone.addEventListener('pointermove', (e) => {
    if (e.pointerId === joyPointerId) updateJoystick(e.clientX, e.clientY);
  });
  const resetJoystick = (e: PointerEvent): void => {
    if (e.pointerId !== joyPointerId) return;
    joyPointerId = null;
    joyX = 0;
    joyY = 0;
    joyKnob.style.transform = 'translate(0px, 0px)';
  };
  joyZone.addEventListener('pointerup', resetJoystick);
  joyZone.addEventListener('pointercancel', resetJoystick);

  lookZone.addEventListener('pointerdown', (e) => {
    if (lookPointerId !== null) return;
    lookPointerId = e.pointerId;
    lookLastX = e.clientX;
    lookLastY = e.clientY;
    lookZone.setPointerCapture(e.pointerId);
  });
  lookZone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== lookPointerId || screen !== 'playing') return;
    const dx = e.clientX - lookLastX;
    const dy = e.clientY - lookLastY;
    lookLastX = e.clientX;
    lookLastY = e.clientY;
    fps.addLookDelta(dx, dy, 0.0055);
  });
  const resetLook = (e: PointerEvent): void => {
    if (e.pointerId === lookPointerId) lookPointerId = null;
  };
  lookZone.addEventListener('pointerup', resetLook);
  lookZone.addEventListener('pointercancel', resetLook);

  btnMobileUse.addEventListener('click', () => {
    if (screen === 'playing' && currentTargetId) inspectObject(currentTargetId);
  });
  btnMobileLog.addEventListener('click', () => {
    if (screen !== 'playing') return;
    if (logbookModal.classList.contains('hidden')) openModal('logbook');
    else closeModals();
  });
  btnMobilePause.addEventListener('click', () => {
    if (screen !== 'playing') return;
    settingsReturnScreen = 'playing';
    btnSettingsQuit.classList.remove('hidden');
    setScreen('settings');
  });

  const bindHoldButton = (el: HTMLElement, setHeld: (v: boolean) => void): void => {
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      setHeld(true);
    });
    const release = (): void => setHeld(false);
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('pointerleave', release);
  };
  bindHoldButton(btnHoldServe, (v) => { pointerServeHeld = v; });
  bindHoldButton(btnHoldRefuse, (v) => { pointerRefuseHeld = v; });
  bindHoldButton(btnHoldSheriff, (v) => { pointerSheriffHeld = v; });

  dlgClose.addEventListener('click', closeModals);
  logClose.addEventListener('click', closeModals);

  window.addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (screen !== 'playing') return;

    if (e.code === 'Tab') {
      e.preventDefault();
      if (logbookModal.classList.contains('hidden')) openModal('logbook');
      else closeModals();
    } else if (e.code === 'KeyP') {
      settingsReturnScreen = 'playing';
      btnSettingsQuit.classList.remove('hidden');
      setScreen('settings');
    } else if (e.code === 'KeyE') {
      if (
        !dialogueModal.classList.contains('hidden') ||
        !logbookModal.classList.contains('hidden') ||
        !cctvModal.classList.contains('hidden')
      ) {
        closeModals();
      } else if (currentTargetId) {
        inspectObject(currentTargetId);
      }
    }
  });

  window.addEventListener('keyup', (e) => keys.delete(e.code));

  window.addEventListener('mousemove', (e) => {
    if (screen === 'playing' && document.pointerLockElement === renderer.domElement) {
      fps.addLookDelta(e.movementX, e.movementY);
    }
  });

  renderer.domElement.addEventListener('mousedown', (e) => {
    if (e.button !== 0 || screen !== 'playing' || touchEnabled) return;
    if (document.pointerLockElement !== renderer.domElement) {
      if (
        dialogueModal.classList.contains('hidden') &&
        logbookModal.classList.contains('hidden') &&
        cctvModal.classList.contains('hidden')
      ) {
        tryLockPointer();
      }
      return;
    }
    if (currentTargetId) inspectObject(currentTargetId);
  });

  const loadStart = performance.now();
  const loadDurationMs = 950;
  let prevTime = performance.now() * 0.001;
  let elapsed = 0;

  const loop = (): void => {
    requestAnimationFrame(loop);

    const frameStart = performance.now();
    const nowSec = frameStart * 0.001;
    const dt = Math.min(0.1, Math.max(0.0001, nowSec - prevTime));
    prevTime = nowSec;
    elapsed += dt;

    if (screen === 'loading') {
      const p = Math.min(1, (frameStart - loadStart) / loadDurationMs);
      vhsBarFill.style.width = `${Math.round(p * 100)}%`;
      vhsStatus.textContent = p < 0.45 ? 'THREADING TAPE…' : 'CALIBRATING HEADS…';
      if (p >= 1) setScreen('title');
    }

    let monsterProximity = false;
    let anyCamShift = false;
    let anyCamStatic = false;

    if (screen === 'playing' && session) {
      const modalOpen =
        !dialogueModal.classList.contains('hidden') ||
        !logbookModal.classList.contains('hidden') ||
        !cctvModal.classList.contains('hidden');

      if (!modalOpen && (touchEnabled || document.pointerLockElement === renderer.domElement)) {
        fps.update(dt, keys, joyX, joyY);
        soundscape.updateFootsteps(dt, fps.isMoving);
      } else {
        soundscape.updateFootsteps(dt, false);
      }

      soundscape.updateEnvironment(session.config.weather, session.powerOutage);

      // Check monster proximity for light flicker + static spike
      staticSpikeCooldown = Math.max(0, staticSpikeCooldown - dt);
      for (const r of rigs) {
        if (!r.activeProfile || !r.group.visible) continue;
        if (r.activeProfile.isMonster) {
          if (r.activeProfile.tells.some((t) => t.id === 'cam_silhouette_shift')) anyCamShift = true;
          if (r.activeProfile.tells.some((t) => t.id === 'cam_static_distortion')) anyCamStatic = true;
          const d = Math.hypot(
            r.group.position.x - fps.position.x,
            r.group.position.z - fps.position.z,
          );
          if (d < 4.5) {
            monsterProximity = true;
            if (staticSpikeCooldown <= 0) {
              soundscape.playStaticSpike();
              staticSpikeCooldown = 3.2;
            }
          }
        }
      }

      if (!cctvModal.classList.contains('hidden')) {
        cctvModalThrottle += dt;
        if (cctvModalThrottle >= 0.05) {
          cctvModalThrottle = 0;
          gasStation.renderCctvModalFeed(
            renderer,
            activeCctvCam,
            cctvCanvas,
            session.config.dateLabel,
            formatClock(session.clockMin),
            anyCamStatic,
            elapsed,
          );
        }
      }

      if (radioTimer > 0) {
        radioTimer -= dt;
        if (radioTimer <= 0) radioBanner.classList.add('hidden');
      }

      currentTargetId = fps.raycastTarget(gasStation.interactables);
      const labelMap: Record<string, string> = {
        customer: '[E / Click] Talk to Visitor',
        register: '[E / Click] Inspect Cash & Item',
        monitors: '[E / Click] Check CCTV Monitors',
        mirror: '[E / Click] Check Shoplift Mirror',
        phone: '[E / Click] Call Sheriff (Wall Phone)',
        radio: '[E / Click] Replay KXRN 104.3 Radio',
        breaker: '[E / Click] Inspect Breaker Panel',
      };
      if (currentTargetId && labelMap[currentTargetId]) {
        hudPrompt.textContent = labelMap[currentTargetId]!;
        hudPrompt.classList.remove('hidden');
        btnMobileUse.classList.remove('hidden');
      } else {
        hudPrompt.classList.add('hidden');
        btnMobileUse.classList.add('hidden');
      }

      if (currentTargetId === 'customer' && isCounterRigReady()) {
        stareTimer += dt;
        if (stareTimer >= 2.5) {
          stareTimer = 0;
          getCounterRig()?.triggerObservationReaction('stare');
        }
      } else {
        stareTimer = 0;
      }

      traffic.update(dt, () => fillShopperSlots());
      fillShopperSlots();

      if (!modalOpen && isCounterRigReady()) {
        const holdRate = dt / 0.65;
        holdServe =
          keys.has('KeyF') || pointerServeHeld
            ? Math.min(1, holdServe + holdRate)
            : Math.max(0, holdServe - dt * 3);
        holdRefuse =
          keys.has('KeyX') || pointerRefuseHeld
            ? Math.min(1, holdRefuse + holdRate)
            : Math.max(0, holdRefuse - dt * 3);
        holdSheriff =
          keys.has('KeyC') || pointerSheriffHeld
            ? Math.min(1, holdSheriff + holdRate)
            : Math.max(0, holdSheriff - dt * 3);

        holdServeFill.style.width = `${Math.round(holdServe * 100)}%`;
        holdRefuseFill.style.width = `${Math.round(holdRefuse * 100)}%`;
        holdSheriffFill.style.width = `${Math.round(holdSheriff * 100)}%`;

        if (holdServe >= 1) {
          holdServe = 0;
          pointerServeHeld = false;
          handleDecision('serve');
        } else if (holdRefuse >= 1) {
          holdRefuse = 0;
          pointerRefuseHeld = false;
          handleDecision('refuse');
        } else if (holdSheriff >= 1) {
          holdSheriff = 0;
          pointerSheriffHeld = false;
          handleDecision('sheriff');
        }
      }
    }

    for (const r of rigs) r.update(dt, elapsed, fps.position, fps, rigPositions);

    gasStation.update(
      dt,
      elapsed,
      session?.config.weather ?? 'rain',
      session?.powerOutage ?? false,
      monsterProximity,
      anyCamShift,
    );
    if (screen === 'playing') {
      gasStation.renderPhysicalMonitorsAndMirrors(renderer, rigs);
    }

    renderMain();
    updatePerf(dt, performance.now() - frameStart);
  };

  setScreen('loading');
  requestAnimationFrame(loop);
}

bootstrap();

const STORAGE_QUESTS_KEY = 'vpm_campus_quests_v1';

const QUEST_POOL = [
  {
    id: 'coffee_break',
    title: 'Morning Brew',
    desc: 'Grab a hot coffee from Barista Kabir at the Cafe',
    reward: 25,
    pinId: 'cafe',
  },
  {
    id: 'submit_print',
    title: 'Lab Submission',
    desc: 'Buy a Printed Lab Manual & submit it at Polytechnic Desk',
    reward: 50,
    pinId: 'polytechnic',
  },
  {
    id: 'submit_sheets',
    title: 'Drawing Critique',
    desc: 'Buy A2 Drawing Sheets & submit at Polytechnic Desk',
    reward: 75,
    pinId: 'polytechnic',
  },
  {
    id: 'canteen_snack',
    title: 'Canteen Break',
    desc: 'Grab a snack or chai at the Campus Canteen',
    reward: 30,
    pinId: 'canteen',
  },
  {
    id: 'kick_ball',
    title: 'Turf Warmup',
    desc: 'Join Turf Football & take a shot on goal',
    reward: 40,
    pinId: 'turf',
  },
];

function loadProgress() {
  try {
    const raw = window.localStorage.getItem(STORAGE_QUESTS_KEY);
    if (!raw) return { idx: 0, completed: 0 };
    const parsed = JSON.parse(raw);
    return {
      idx: Number.isInteger(parsed.idx) ? parsed.idx % QUEST_POOL.length : 0,
      completed: Number.isInteger(parsed.completed) ? parsed.completed : 0,
    };
  } catch {
    return { idx: 0, completed: 0 };
  }
}

function saveProgress(state) {
  try {
    window.localStorage.setItem(STORAGE_QUESTS_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage issues
  }
}

export function createQuestManager({ onReward, onToast, audio }) {
  const hudEl = document.getElementById('questHud');
  const state = loadProgress();
  let markerLookup = {};

  function getActiveQuest() {
    return QUEST_POOL[state.idx % QUEST_POOL.length];
  }

  function render() {
    if (!hudEl) return;
    const q = getActiveQuest();
    hudEl.innerHTML =
      `<div class="quest-title">⭐ Quest #${state.completed + 1}: ${q.title} <span class="quest-reward">+₹${q.reward}</span></div>` +
      `<div class="quest-desc">${q.desc}</div>`;
  }

  function completeEvent(eventId) {
    const active = getActiveQuest();
    if (active.id !== eventId) return false;
    state.completed += 1;
    state.idx = (state.idx + 1) % QUEST_POOL.length;
    saveProgress(state);
    onReward?.(active.reward);
    audio?.playReward?.();
    onToast?.(`🎉 Quest complete: "${active.title}" (+₹${active.reward})!`);
    render();
    return true;
  }

  render();

  return {
    setMarkerPositions(map) {
      markerLookup = map || {};
    },
    getActiveQuest,
    getActiveMarkers() {
      const q = getActiveQuest();
      const pt = markerLookup[q.pinId];
      return pt ? [{ x: pt.x, z: pt.z, label: q.title }] : [];
    },
    notifyCoffeeGrabbed: () => completeEvent('coffee_break'),
    notifyLabSubmitted: (itemId) => {
      if (itemId === 'sheets') return completeEvent('submit_sheets');
      if (itemId === 'print') return completeEvent('submit_print');
      return false;
    },
    notifyCanteenSnack: () => completeEvent('canteen_snack'),
    notifyFootballKick: () => completeEvent('kick_ball'),
    getCompletedCount: () => state.completed,
  };
}

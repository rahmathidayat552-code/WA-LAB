// =============================================
// WA-LAB Notification Sound Module
// Uses Web Audio API — no external audio files needed
// =============================================

let audioCtx = null;

function getAudioContext() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  return audioCtx;
}

// Check if sound is muted
export function isMuted() {
  return localStorage.getItem("walab_mute") === "1";
}

export function toggleMute() {
  const muted = isMuted();
  localStorage.setItem("walab_mute", muted ? "0" : "1");
  return !muted;
}

/**
 * Play a pleasant 2-tone notification sound (like WhatsApp incoming)
 * Tone 1: C5 (523Hz) → Tone 2: E5 (659Hz)
 */
export function playNotificationSound() {
  if (isMuted()) return;

  try {
    const ctx = getAudioContext();
    const now = ctx.currentTime;

    // Tone 1
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = "sine";
    osc1.frequency.setValueAtTime(523.25, now); // C5
    gain1.gain.setValueAtTime(0.25, now);
    gain1.gain.exponentialRampToValueAtTime(0.01, now + 0.12);
    osc1.connect(gain1).connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.12);

    // Tone 2 (slightly delayed)
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = "sine";
    osc2.frequency.setValueAtTime(659.25, now + 0.1); // E5
    gain2.gain.setValueAtTime(0, now);
    gain2.gain.setValueAtTime(0.25, now + 0.1);
    gain2.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
    osc2.connect(gain2).connect(ctx.destination);
    osc2.start(now + 0.1);
    osc2.stop(now + 0.3);
  } catch (e) {
    // Audio not supported or blocked — silently ignore
  }
}

/**
 * Play a more prominent quiz notification sound
 * 3 ascending tones: C5 → E5 → G5
 */
export function playQuizSound() {
  if (isMuted()) return;

  try {
    const ctx = getAudioContext();
    const now = ctx.currentTime;

    const notes = [
      { freq: 523.25, start: 0, end: 0.15 },     // C5
      { freq: 659.25, start: 0.12, end: 0.27 },   // E5
      { freq: 783.99, start: 0.24, end: 0.45 },   // G5
    ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(note.freq, now + note.start);
      gain.gain.setValueAtTime(0, now);
      gain.gain.setValueAtTime(0.22, now + note.start);
      gain.gain.exponentialRampToValueAtTime(0.01, now + note.end);
      osc.connect(gain).connect(ctx.destination);
    }
  } catch (e) {
    // Audio not supported or blocked — silently ignore
  }
}

// =============================================
// Browser Push Notification (Native Notification API)
// =============================================

export async function requestBrowserNotification() {
  if (!("Notification" in window)) return false;
  
  if (Notification.permission === "granted") return true;
  
  if (Notification.permission !== "denied") {
    const permission = await Notification.requestPermission();
    return permission === "granted";
  }
  
  return false;
}

export function showBrowserNotification(title, options = {}) {
  // Only show if supported, granted, and document is hidden (user not actively looking at tab)
  if (!("Notification" in window)) return;
  if (Notification.permission === "granted" && document.hidden) {
    try {
      new Notification(title, {
        icon: "/favicon.svg",
        badge: "/favicon.svg",
        ...options
      });
    } catch (e) {
      // Ignore errors (some browsers might restrict this without service workers)
    }
  }
}

// Subscribe user to Web Push (Service Worker)
export async function subscribeUserToPush(user) {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
    return false;
  }

  try {
    const registration = await navigator.serviceWorker.register("/sw.js");
    await navigator.serviceWorker.ready;

    // Replace with the public VAPID key from your server
    const publicVapidKey = "BIWIkB0NOxDwGdG1hdDQDB0O5gY4voi7zDzNz2w6-aLNJKJnhNlRIWmjNWAZgz2VleCDutRBlhlXSEmE0hq3XEw";
    
    function urlBase64ToUint8Array(base64String) {
      const padding = "=".repeat((4 - base64String.length % 4) % 4);
      const base64 = (base64String + padding)
        .replace(/\-/g, "+")
        .replace(/_/g, "/");
      const rawData = window.atob(base64);
      const outputArray = new Uint8Array(rawData.length);
      for (let i = 0; i < rawData.length; ++i) {
        outputArray[i] = rawData.charCodeAt(i);
      }
      return outputArray;
    }

    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicVapidKey)
    });

    // Send to server
    await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        user_id: user.id,
        kelas: user.kelas,
        subscription
      })
    });

    return true;
  } catch (err) {
    console.error("Gagal berlangganan push notification:", err);
    return false;
  }
}

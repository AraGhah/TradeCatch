"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { claimDemoSound, releaseDemoSound } from "./audio-bus";
import { stateAt, stateKey, type CallState, type Timeline } from "./timeline";

export type FrameListener = (t: number, state: CallState) => void;

export type CallPlayer = {
  timeline: Timeline;
  /** What is on screen; changes only when a step, the stage or the speaker changes. */
  state: CallState;
  /** The call is playing out (false: the finished call is shown, as rendered on the server). */
  live: boolean;
  playing: boolean;
  sound: boolean;
  /** Sound is on and the audio is still arriving: the call waits for it. */
  loading: boolean;
  /** The audio could not be played; the call carries on without sound. */
  audioFailed: boolean;
  reduced: boolean;
  /** Something is moving right now (false: paused, off screen or hidden). */
  running: boolean;
  /** Attach to the demo's outer element: playback without sound holds off screen. */
  attach: (node: HTMLElement | null) => void;
  /** Called every frame while the call plays, and after every seek. */
  onFrame: (fn: FrameListener) => () => void;
  play: () => void;
  pause: () => void;
  toggleSound: () => void;
  restart: () => void;
  seek: (ms: number) => void;
};

/**
 * One call demonstration's clock. Silent and untouched, the clock runs by
 * itself and loops, only while the demo is on screen and the tab is visible,
 * and only where motion is welcome. Once the visitor plays, pauses, seeks or
 * restarts, the call stops on its summary instead of starting over. With sound, the audio element is the clock: the captions,
 * the waveform, the timer and the dashboard all read its position, so they
 * cannot drift from what is heard. The audio file is fetched only when the
 * visitor turns the sound on, never on page load, and nothing plays by itself.
 */
export function useCallPlayer(timeline: Timeline, audioSrc: string): CallPlayer {
  const id = useMemo(() => Symbol("call-demo"), []);
  // The server renders the finished call, so the page reads complete without script.
  const t = useRef(timeline.total);
  const [state, setState] = useState(() => stateAt(timeline, timeline.total));
  const key = useRef(stateKey(state));
  const listeners = useRef(new Set<FrameListener>());
  const audio = useRef<HTMLAudioElement | null>(null);
  const listened = useRef(false);
  // The visitor has taken the controls: the call no longer loops by itself.
  const steered = useRef(false);

  const [live, setLive] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [sound, setSoundState] = useState(false);
  const [loading, setLoadingState] = useState(false);
  const [audioFailed, setAudioFailed] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [inView, setInView] = useState(false);
  const [pageVisible, setPageVisible] = useState(true);
  const soundRef = useRef(false);
  const loadingRef = useRef(false);
  const reducedRef = useRef(false);
  const setSound = (on: boolean) => {
    soundRef.current = on;
    setSoundState(on);
  };
  const setLoading = (on: boolean) => {
    loadingRef.current = on;
    setLoadingState(on);
  };

  const publish = useCallback(
    (now: number) => {
      const next = stateAt(timeline, now);
      const k = stateKey(next);
      if (k !== key.current) {
        key.current = k;
        setState(next);
      }
      for (const fn of listeners.current) fn(now, next);
    },
    [timeline],
  );

  // Start silently where motion is welcome; follow the preference if it changes.
  const started = useRef(false);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => {
      reducedRef.current = query.matches;
      setReduced(query.matches);
      if (query.matches) {
        if (!soundRef.current) {
          setLive(false);
          setPlaying(false);
          t.current = timeline.total;
          publish(t.current);
        }
      } else if (!started.current) {
        started.current = true;
        t.current = 0;
        publish(0);
        setLive(true);
        setPlaying(true);
      }
    };
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, [timeline, publish]);

  const observer = useRef<IntersectionObserver | null>(null);
  const attach = useCallback((node: HTMLElement | null) => {
    observer.current?.disconnect();
    observer.current = null;
    if (!node) return;
    if (typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    observer.current = new IntersectionObserver(([entry]) => setInView(entry!.isIntersecting), {
      threshold: 0.3,
    });
    observer.current.observe(node);
  }, []);

  useEffect(() => {
    const update = () => setPageVisible(document.visibilityState === "visible");
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  // Stop the sound; the call stays where it is.
  const silence = useCallback(() => {
    audio.current?.pause();
    setSound(false);
    setLoading(false);
    releaseDemoSound(id);
  }, [id]);

  // Another demo turned its sound on, or the visitor switched views: pause here.
  const stopFromBus = useCallback(() => {
    audio.current?.pause();
    setSound(false);
    setLoading(false);
    setPlaying(false);
  }, []);

  const ensureAudio = () => {
    if (audio.current) return audio.current;
    const element = new Audio();
    element.preload = "auto";
    element.addEventListener("waiting", () => setLoading(true));
    element.addEventListener("playing", () => setLoading(false));
    element.addEventListener("error", () => {
      setAudioFailed(true);
      setLoading(false);
      setSound(false);
      releaseDemoSound(id);
    });
    element.src = audioSrc;
    audio.current = element;
    return element;
  };

  const startAudioAt = (ms: number) => {
    const element = ensureAudio();
    if (ms >= timeline.audioMs) {
      element.pause();
      return;
    }
    try {
      element.currentTime = Math.max(0, ms) / 1000;
    } catch {
      // Not seekable yet: it starts from the top once loaded.
    }
    if (element.readyState < 3) setLoading(true);
    element.play().then(
      () => setLoading(false),
      (error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setAudioFailed(true);
        silence();
      },
    );
  };

  // Release everything when this demo leaves the page (trade, tab, language).
  useEffect(
    () => () => {
      const element = audio.current;
      if (element) {
        element.pause();
        element.removeAttribute("src");
        element.load();
      }
      audio.current = null;
      releaseDemoSound(id);
    },
    [id],
  );

  const running = live && playing && (sound || (inView && pageVisible));

  useEffect(() => {
    if (!running) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(120, now - last);
      last = now;
      const element = audio.current;
      let next = t.current;
      if (soundRef.current && element && !element.paused && !element.ended && next < timeline.audioMs) {
        next = element.currentTime * 1000;
      } else if (!(soundRef.current && loadingRef.current)) {
        next += dt;
      }
      if (next >= timeline.total) {
        if (soundRef.current || reducedRef.current || steered.current) {
          t.current = timeline.total;
          publish(timeline.total);
          setPlaying(false);
          return;
        }
        next = 0;
      }
      t.current = next;
      publish(next);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [running, timeline, publish]);

  const play = () => {
    steered.current = true;
    if (t.current >= timeline.total - 50) {
      t.current = 0;
      publish(0);
    }
    setLive(true);
    setPlaying(true);
    if (soundRef.current) {
      claimDemoSound(id, stopFromBus);
      startAudioAt(t.current);
    }
  };

  const pause = () => {
    steered.current = true;
    setPlaying(false);
    audio.current?.pause();
  };

  const toggleSound = () => {
    steered.current = true;
    if (soundRef.current) {
      silence();
      return;
    }
    claimDemoSound(id, stopFromBus);
    setAudioFailed(false);
    // The first listen starts the call from the top; after that, sound
    // simply comes back where the call is.
    if (!listened.current || t.current >= timeline.audioMs) {
      t.current = 0;
      publish(0);
    }
    listened.current = true;
    setSound(true);
    setLive(true);
    setPlaying(true);
    startAudioAt(t.current);
  };

  const restart = () => {
    steered.current = true;
    t.current = 0;
    publish(0);
    setLive(true);
    setPlaying(true);
    if (soundRef.current) {
      claimDemoSound(id, stopFromBus);
      startAudioAt(0);
    }
  };

  const seek = (ms: number) => {
    steered.current = true;
    const next = Math.max(0, Math.min(timeline.total, ms));
    t.current = next;
    publish(next);
    setLive(true);
    const element = audio.current;
    if (soundRef.current && element) {
      if (next < timeline.audioMs) {
        element.currentTime = next / 1000;
        if (playing && element.paused) startAudioAt(next);
      } else {
        element.pause();
      }
    }
  };

  const onFrame = useCallback((fn: FrameListener) => {
    listeners.current.add(fn);
    fn(t.current, stateAt(timeline, t.current));
    return () => {
      listeners.current.delete(fn);
    };
  }, [timeline]);

  return {
    timeline,
    state,
    live,
    playing,
    sound,
    loading,
    audioFailed,
    reduced,
    running,
    attach,
    onFrame,
    play,
    pause,
    toggleSound,
    restart,
    seek,
  };
}

import { useCallback, useEffect, useRef, useState } from "react";

export function useSpeech() {
  const supported = typeof window !== "undefined" && "speechSynthesis" in window;
  const [status, setStatus] = useState<"idle" | "playing" | "paused">("idle");
  const [rate, setRate] = useState<number>(1.0);
  const [progress, setProgress] = useState<number>(0);
  const totalLenRef = useRef<number>(1);

  const stop = useCallback(() => {
    if (!supported) return;
    window.speechSynthesis.cancel();
    setStatus("idle");
    setProgress(0);
  }, [supported]);

  const speak = useCallback(
    (text: string, customRate?: number) => {
      if (!supported || !text.trim()) return;
      window.speechSynthesis.cancel();

      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = customRate ?? rate;
      utter.pitch = 1.0;
      totalLenRef.current = Math.max(1, text.length);

      // Prefer a natural English voice when available
      const voices = window.speechSynthesis.getVoices();
      const preferred =
        voices.find((v) => /en-IN|en-US|en-GB/i.test(v.lang) && /natural|google|samantha|microsoft/i.test(v.name)) ||
        voices.find((v) => /^en/i.test(v.lang));
      if (preferred) utter.voice = preferred;

      utter.onstart = () => {
        setStatus("playing");
        setProgress(2);
      };
      utter.onboundary = (event) => {
        if (typeof event.charIndex === "number") {
          setProgress(Math.min(99, Math.round((event.charIndex / totalLenRef.current) * 100)));
        }
      };
      utter.onend = () => {
        setStatus("idle");
        setProgress(100);
      };
      utter.onerror = () => {
        setStatus("idle");
      };

      window.speechSynthesis.speak(utter);
    },
    [rate, supported]
  );

  const pause = useCallback(() => {
    if (!supported) return;
    window.speechSynthesis.pause();
    setStatus("paused");
  }, [supported]);

  const resume = useCallback(() => {
    if (!supported) return;
    window.speechSynthesis.resume();
    setStatus("playing");
  }, [supported]);

  useEffect(() => {
    return () => {
      if (supported) window.speechSynthesis.cancel();
    };
  }, [supported]);

  return { supported, status, rate, setRate, progress, speak, pause, resume, stop };
}


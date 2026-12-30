import { createContext, useContext, useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";

// Le réglage « réduire les animations » de l'appareil. `null` tant qu'on ne le connaît pas : rien ne bouge.
export const ReducedMotionContext = createContext<boolean | null>(null);
export const useReducedMotion = () => useContext(ReducedMotionContext);

// Un seul abonnement natif, même dans une grille de boutons.
export const useSystemReducedMotion = () => {
  const [reduced, setReduced] = useState<boolean | null>(null);
  useEffect(() => {
    let cancelled = false;
    let changed = false;
    void AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => true)
      .then((value) => {
        if (!cancelled && !changed) setReduced(value);
      });
    const listener = AccessibilityInfo.addEventListener("reduceMotionChanged", (value) => {
      changed = true;
      setReduced(value);
    });
    return () => {
      cancelled = true;
      listener.remove();
    };
  }, []);
  return reduced;
};

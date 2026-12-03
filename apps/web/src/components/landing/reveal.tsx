"use client";

import type { ReactNode } from "react";
import { MotionConfig, motion } from "framer-motion";

// Shared deceleration curve: smooth settle without a bounce.
const EASE = [0.22, 1, 0.36, 1] as const;

export function Reveal({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  return (
    // reducedMotion="user" drops the translate when the visitor prefers less motion.
    <MotionConfig reducedMotion="user">
      <motion.div
        className={className}
        initial={{ opacity: 0, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{ duration: 0.6, ease: EASE, delay }}
      >
        {children}
      </motion.div>
    </MotionConfig>
  );
}

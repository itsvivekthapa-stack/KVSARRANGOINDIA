---
title: Fix Splash Screen Exit & Logo Visibility
description: Implementation plan to fix the "stuck" splash screen, refine the Netflix-style cinematic exit, and ensure logo visibility on production.
---

## Problem
1. **Stuck State**: The splash screen feels "stuck" at the end because the ivory background remains opaque even after wipes finish.
2. **Exit Motion**: The current exit lacks a professional "Netflix-style" flow (smooth scale-up reveal).
3. **Production Logo**: The splash logo fails to load on Firebase due to path/caching issues.
4. **Visual Box**: A container/shadow around the logo makes it look "AI-generated" or unpolished.

## Proposed Changes

### 1. Hardened Asset Path (index.html)
- Ensure the logo path is explicitly absolute.
- Remove the `drop-shadow` and `max-width` constraints that create the "box" feel.

### 2. Netflix-Style Motion (index.html & main.tsx)
- **Entrance**: Keep the intro wipes.
- **Exit Sequence**:
  - Apply hardware-accelerated cinematic scale-up (`scale(1.4)`) to the logo content during exit.
  - Synchronize background transparency (`opacity: 0`) with the exit wipes so the live app is revealed *behind* the travelling wipes.
  - Remove the ivory "dead frame" that causes the stuck feeling.

### 3. Execution (main.tsx)
- Refine the `cleanupSplash` function to handle the transition in phases:
  - Phase 1: Trigger Exit Wipes.
  - Phase 2: Start Content Zoom & Background Fade.
  - Phase 3: Immediate DOM removal after the final wipe clears the viewport.

## Technical Details
- Use `translate3d(0,0,0)` to force GPU rendering for jitter-free motion.
- Use `.exiting` class on the container to flip background transparency at the exact moment the exit begins.

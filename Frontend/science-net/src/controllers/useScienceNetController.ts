"use client";

import { useSyncExternalStore } from "react";
import {
  ScienceNetStore,
  type ScienceNetState,
} from "@/src/controllers/scienceNetStore";

export interface UseScienceNetControllerResult {
  state: ScienceNetState;
  controller: ScienceNetStore;
}

export function useScienceNetController(): UseScienceNetControllerResult {
  const controller = ScienceNetStore.getInstance();
  const state = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
    controller.getSnapshot,
  );
  return { state, controller };
}

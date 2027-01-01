import { create } from "zustand";

export type CircleSettingsTab = "general" | "members" | "danger";

type CircleSettingsState = {
  // null while the dialog is closed.
  tab: CircleSettingsTab | null;
  setTab: (tab: CircleSettingsTab | null) => void;
};

// Shared so the members side panel can open the settings dialog that the topics nav renders.
export const useCircleSettings = create<CircleSettingsState>((set) => ({
  tab: null,
  setTab: (tab) => set({ tab }),
}));

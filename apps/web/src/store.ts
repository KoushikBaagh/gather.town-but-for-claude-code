import { create } from 'zustand';
import { DevSnapshot, Frame } from '@mario-office/shared';

interface OfficeStore {
  devs: Record<string, DevSnapshot>;
  connected: boolean;
  applyFrame: (f: Frame) => void;
  setConnected: (c: boolean) => void;
}

export const useOffice = create<OfficeStore>((set) => ({
  devs: {},
  connected: false,
  applyFrame: (f) =>
    set((s) => {
      const devs = { ...s.devs };
      for (const d of f.devs) devs[d.dev] = d;
      return { devs };
    }),
  setConnected: (connected) => set({ connected }),
}));

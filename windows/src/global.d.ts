import type { EditroomBridge } from '../electron/preload';

declare global {
  interface Window {
    editroom?: EditroomBridge;
  }
}

export {};

declare module '@novnc/novnc' {
  export interface RFBCredentials {
    username?: string;
    password?: string;
    target?: string;
  }

  export interface RFBOptions {
    shared?: boolean;
    credentials?: RFBCredentials;
    wsProtocols?: string[];
  }

  export interface RFBEvent extends Event {
    detail: {
      clean?: boolean;
      reason?: string;
      name?: string;
      text?: string;
      capabilities?: unknown;
    };
  }

  export default class RFB {
    constructor(target: HTMLElement, urlOrChannel: string | WebSocket, options?: RFBOptions);
    background: string;
    clipViewport: boolean;
    compressionLevel: number;
    dragViewport: boolean;
    focusOnClick: boolean;
    qualityLevel: number;
    resizeSession: boolean;
    scaleViewport: boolean;
    viewOnly: boolean;
    showDotCursor: boolean;
    readonly capabilities: { power: boolean };
    addEventListener(type: string, listener: (event: RFBEvent) => void): void;
    removeEventListener(type: string, listener: (event: RFBEvent) => void): void;
    disconnect(): void;
    focus(options?: FocusOptions): void;
    blur(): void;
    sendKey(keysym: number, code: string, down?: boolean): void;
    sendCredentials(credentials: RFBCredentials): void;
    clipboardPasteFrom(text: string): void;
    sendCtrlAltDel(): void;
    machineShutdown(): void;
    machineReboot(): void;
    machineReset(): void;
  }
}

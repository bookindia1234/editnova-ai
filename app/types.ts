export type TransitionType = "none" | "fade" | "slide-left" | "slide-up" | "zoom" | "zoom-out" | "circle";

export type Segment = {
  id: string;
  start: number;
  end: number;
  transition: TransitionType;
  isTeaser?: boolean;
  speed?: number;
    removeBg?: boolean;
  bgFill?: string;
};

export type FontStyle = "impact" | "modern" | "serif" | "handwritten" | "mono" | "neon";

export type CaptionItem = {
  id: string;
  text: string;
  start: number;
  end: number;
  x: number;
  y: number;
  scale: number;
  rotation: number;
  endX?: number;
  endY?: number;
  endScale?: number;
  font: FontStyle;
  color: string;
  bgColor: string;
  anim: "none" | "pop" | "fade" | "slide";
};

export type MemeAsset = {
  id: string;
  name: string;
  kind: "video" | "audio" | "builtin-sfx";
  url: string;
};

export type OverlayItem = {
  id: string;
  assetId: string;
  start: number;
  end: number;
  x: number;
  y: number;
  scale: number;
  rotation: number;
    endX?: number;
  endY?: number;
  endScale?: number;
  mode: "visual" | "audio-only";
  chromaKey: boolean;
};

export type MusicItem = {
  id: string;
  name: string;
  url: string;
  start: number;
  end: number;
};

export type LookState = {
  shape: "original" | "9:16" | "1:1" | "16:9";
  speed: number;
  voiceVol: number;
  musicVol: number;
  brightness: number;
  contrast: number;
  saturate: number;
  zoom: number;
  progressBar: boolean;
  enhanceVoice: boolean;
    removeBg?: boolean;
  bgFill?: string;
};

export type CustomSfxItem = {
  id: string;
  start: number;
  wave: "sine" | "square" | "sawtooth" | "triangle";
  freqStart: number;
  freqEnd: number;
  duration: number;
  noiseAmount: number;
};

export type VectorShape = {
  id: string;
  kind: "line" | "curve" | "arrow" | "circle" | "box" | "crosshair";
  start: number;
  end: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  glow?: boolean;
};

export type ProjectState = {
  mode: "video" | "photo-reel";
  look: LookState;
  segs: Segment[];
  captions: CaptionItem[];
  overlays: OverlayItem[];
  music: MusicItem[];
    customSfx?: Array<CustomSfxItem>;
  shapes?: Array<VectorShape>;
    masks?: Array<MaskBox>;
};
export type MaskBox = {
  id: string;
  kind: "blur" | "spotlight" | "blackout";
  start: number;
  end: number;
  x: number;
  y: number;
  w: number;
  h: number;
  endX?: number;
  endY?: number;
  path?: Array<{ t: number; x: number; y: number }>;
};


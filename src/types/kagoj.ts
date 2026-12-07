export type FilterMode = 'original' | 'magic' | 'notes' | 'bw' | 'grayscale' | 'lighten';
export type QualityPreset = 'low' | 'medium' | 'high';
export type AppTab = 'home' | 'files' | 'tools' | 'profile';
export type ToolType = 'merge' | 'split' | 'compress' | 'reorder' | 'lock';
export type PaletteId = 'kagojLime' | 'dhakaMint';
export type Lang = 'en' | 'bn';
export type SortMode = 'newest' | 'largest' | 'name';

export interface CropRect {
  x: number; // 0..1
  y: number; // 0..1
  w: number; // 0..1
  h: number; // 0..1
}

export interface ScannedPage {
  id: string;
  label: string;
  originalDataUrl: string;
  processedDataUrl: string;
  filter: FilterMode;
  brightness: number; // -40..40
  contrast: number; // -40..40
  rotation: number; // 0 | 90 | 180 | 270
  crop: CropRect;
  autoCropRect?: CropRect;
  autoCropped?: boolean;
  paperSizeLabel?: string;
  width: number;
  height: number;
}

export interface DocRecord {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  pageCount: number;
  sizeBytes: number;
  accentColor: string;
  isLocked: boolean;
  passwordHash?: string;
  /** Data URLs of rendered page previews for instant thumbnails & viewer */
  pageThumbnails: string[];
  /** Real PDF binary bytes */
  pdfBytes: Uint8Array;
}

export interface AppSettings {
  darkMode: boolean;
  palette: PaletteId;
  lang: Lang;
  liteMode: boolean;
  scale13: boolean;
  defaultQuality: QualityPreset;
  hasSeenOnboarding: boolean;
}

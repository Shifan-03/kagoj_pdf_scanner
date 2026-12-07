export type FilterMode =
  | 'original'
  | 'magic'
  | 'khataPro'
  | 'vivid'
  | 'bw'
  | 'bookShadow'
  | 'notes'
  | 'grayscale'
  | 'lighten';
export type QualityPreset = 'low' | 'medium' | 'high';
export type AppTab = 'home' | 'files' | 'tools' | 'profile';
export type ToolType = 'merge' | 'split' | 'compress' | 'reorder' | 'lock' | 'cover';
export type OcrLangMode = 'eng+ben' | 'eng' | 'ben';
export type PaletteId = 'kagojLime' | 'dhakaMint';
export type Lang = 'en' | 'bn';
export type SortMode = 'newest' | 'largest' | 'name';

export interface CropRect {
  x: number; // 0..1
  y: number; // 0..1
  w: number; // 0..1
  h: number; // 0..1
}

export interface Point2D {
  x: number; // normalized 0..1 relative to original image width
  y: number; // normalized 0..1 relative to original image height
}

/** Ordered clockwise corners: [Top-Left, Top-Right, Bottom-Right, Bottom-Left] */
export type DocumentQuad = [Point2D, Point2D, Point2D, Point2D];

export interface OcrWordBox {
  text: string;
  /** Normalized 0..1 coordinates from top-left of the scanned page image */
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface OcrPageResult {
  pageIndex: number;
  text: string;
  words: OcrWordBox[];
}

export interface ScannedPage {
  id: string;
  label: string;
  originalDataUrl: string;
  /** Object URL or data URL for fast preview rendering; blob URLs are revoked on replace/unmount */
  processedDataUrl: string;
  filter: FilterMode;
  intensity?: number; // 0..100 (default 100)
  brightness: number; // -40..40
  contrast: number; // -40..40
  sharpness?: number; // 0..40
  rotation: number; // 0 | 90 | 180 | 270
  crop: CropRect;
  autoCropRect?: CropRect;
  /** 4-corner perspective quad in normalized original-image coordinates */
  quad?: DocumentQuad;
  autoQuad?: DocumentQuad;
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

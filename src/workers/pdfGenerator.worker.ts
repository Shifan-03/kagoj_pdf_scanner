import type { OcrPageResult } from '../types/kagoj';
import {
  buildPdfFromImagesCore,
  mergePdfBytesCore,
  reorderAndDeletePdfBytesCore,
  splitPdfBytesCore,
} from '../utils/pdfEngineCore';

export type PdfWorkerRequest =
  | {
      id: string;
      type: 'buildFromImages';
      imageDataUrls: string[];
      title?: string;
      ocrPages?: OcrPageResult[];
    }
  | {
      id: string;
      type: 'mergePdfs';
      buffers: ArrayBuffer[];
      title?: string;
    }
  | {
      id: string;
      type: 'splitPdf';
      buffer: ArrayBuffer;
      mode: 'range' | 'single';
      rangeInput?: string;
    }
  | {
      id: string;
      type: 'reorderPdf';
      buffer: ArrayBuffer;
      keepOrderIndices: number[];
    };

export type PdfWorkerResponse =
  | {
      id: string;
      type: 'progress';
      done: number;
      total: number;
    }
  | {
      id: string;
      type: 'buildResult';
      pdfBuffer: ArrayBuffer;
    }
  | {
      id: string;
      type: 'mergeResult';
      pdfBuffer: ArrayBuffer;
      pageCount: number;
    }
  | {
      id: string;
      type: 'splitResult';
      outputs: Array<{
        pdfBuffer: ArrayBuffer;
        pageIndices: number[];
        labelSuffix: string;
      }>;
    }
  | {
      id: string;
      type: 'reorderResult';
      pdfBuffer: ArrayBuffer;
    }
  | {
      id: string;
      type: 'error';
      error: string;
    };

function toExactArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  if (
    bytes.byteOffset === 0 &&
    bytes.byteLength === bytes.buffer.byteLength &&
    bytes.buffer instanceof ArrayBuffer
  ) {
    return bytes.buffer;
  }
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

self.onmessage = async (event: MessageEvent<PdfWorkerRequest>) => {
  const msg = event.data;
  const emitProgress = (done: number, total: number) => {
    const progress: PdfWorkerResponse = {
      id: msg.id,
      type: 'progress',
      done,
      total,
    };
    self.postMessage(progress);
  };

  try {
    if (msg.type === 'buildFromImages') {
      const pdfBytes = await buildPdfFromImagesCore(msg.imageDataUrls, {
        title: msg.title,
        ocrPages: msg.ocrPages,
        onProgress: emitProgress,
      });
      const pdfBuffer = toExactArrayBuffer(pdfBytes);
      const response: PdfWorkerResponse = {
        id: msg.id,
        type: 'buildResult',
        pdfBuffer,
      };
      self.postMessage(response, { transfer: [pdfBuffer] });
      return;
    }

    if (msg.type === 'mergePdfs') {
      const inputs = msg.buffers.map((b) => new Uint8Array(b));
      const result = await mergePdfBytesCore(inputs, msg.title, emitProgress);
      const pdfBuffer = toExactArrayBuffer(result.pdfBytes);
      const response: PdfWorkerResponse = {
        id: msg.id,
        type: 'mergeResult',
        pdfBuffer,
        pageCount: result.pageCount,
      };
      self.postMessage(response, { transfer: [pdfBuffer] });
      return;
    }

    if (msg.type === 'splitPdf') {
      const raw = await splitPdfBytesCore(
        new Uint8Array(msg.buffer),
        msg.mode,
        msg.rangeInput,
        emitProgress
      );
      const transfers: ArrayBuffer[] = [];
      const outputs = raw.map((item) => {
        const pdfBuffer = toExactArrayBuffer(item.pdfBytes);
        transfers.push(pdfBuffer);
        return {
          pdfBuffer,
          pageIndices: item.pageIndices,
          labelSuffix: item.labelSuffix,
        };
      });
      const response: PdfWorkerResponse = {
        id: msg.id,
        type: 'splitResult',
        outputs,
      };
      self.postMessage(response, { transfer: transfers });
      return;
    }

    if (msg.type === 'reorderPdf') {
      const pdfBytes = await reorderAndDeletePdfBytesCore(
        new Uint8Array(msg.buffer),
        msg.keepOrderIndices
      );
      const pdfBuffer = toExactArrayBuffer(pdfBytes);
      const response: PdfWorkerResponse = {
        id: msg.id,
        type: 'reorderResult',
        pdfBuffer,
      };
      self.postMessage(response, { transfer: [pdfBuffer] });
    }
  } catch (err) {
    const response: PdfWorkerResponse = {
      id: msg.id,
      type: 'error',
      error: err instanceof Error ? err.message : 'PDF worker failed',
    };
    self.postMessage(response);
  }
};

export interface VisualHashRegion {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export interface VisualHashOptions {
  readonly size?: number;
  readonly region?: VisualHashRegion;
}

export function ahashFromPngBytes(
  pngBytes: Buffer,
  options?: VisualHashOptions
): Promise<string>;

export function hammingDistanceHex(aHex: string, bHex: string): number;

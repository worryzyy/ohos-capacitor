export enum CameraResultType { Uri = "uri", Base64 = "base64", DataUrl = "dataUrl" }
export enum CameraSource { Prompt = "PROMPT", Camera = "CAMERA", Photos = "PHOTOS" }
export enum CameraDirection { Rear = "REAR", Front = "FRONT" }
export interface ImageOptions {
  quality?: number;
  resultType: CameraResultType | string;
  source?: CameraSource | string;
  direction?: CameraDirection | string;
}
export interface Photo {
  base64String?: string;
  dataUrl?: string;
  path?: string;
  webPath?: string;
  format: string;
  saved: boolean;
}
export interface GalleryPhoto { path?: string; webPath?: string; format: string; }
export interface GalleryPhotos { photos: GalleryPhoto[]; }
export interface CameraPermissionStatus { camera: string; photos: string; }
export interface CameraPlugin {
  getPhoto(options: ImageOptions): Promise<Photo>;
  pickImages(options?: { limit?: number }): Promise<GalleryPhotos>;
  checkPermissions(): Promise<CameraPermissionStatus>;
  requestPermissions(): Promise<CameraPermissionStatus>;
}

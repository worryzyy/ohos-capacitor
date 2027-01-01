export enum CameraResultType {
  Uri = "uri",
  Base64 = "base64",
  DataUrl = "dataUrl",
}

export enum CameraSource {
  Prompt = "PROMPT",
  Camera = "CAMERA",
  Photos = "PHOTOS",
}

export enum CameraDirection {
  Rear = "REAR",
  Front = "FRONT",
}

export interface ImageOptions {
  /** The quality of image to return as JPEG, from 0-100 */
  quality?: number;
  /** Whether to allow the user to crop or make small edits */
  allowEditing?: boolean;
  /** How the data should be returned: uri, base64, or dataUrl */
  resultType: CameraResultType | string;
  /** Whether to save the photo to the device gallery */
  saveToGallery?: boolean;
  /** The desired maximum width of the saved image (preserves aspect ratio) */
  width?: number;
  /** The desired maximum height of the saved image (preserves aspect ratio) */
  height?: number;
  /** Whether to automatically rotate the image to correct orientation */
  correctOrientation?: boolean;
  /** The source to get the photo from: PROMPT, CAMERA, or PHOTOS */
  source?: CameraSource | string;
  /** Preferred camera direction: REAR or FRONT */
  direction?: CameraDirection | string;
  /** iOS presentation style of the camera modal */
  presentationStyle?: "fullscreen" | "popover";
  /** Whether to use web PWA Elements */
  webUseInput?: boolean;
  /** Prompt dialog title when source is PROMPT */
  promptLabelHeader?: string;
  /** Prompt dialog cancel button label */
  promptLabelCancel?: string;
  /** Prompt dialog choose-from-photos label */
  promptLabelPhoto?: string;
  /** Prompt dialog take-picture label */
  promptLabelPicture?: string;
}

export interface GalleryImageOptions {
  /** The quality of image to return as JPEG, from 0-100 */
  quality?: number;
  /** The desired maximum width of each selected image */
  width?: number;
  /** The desired maximum height of each selected image */
  height?: number;
  /** Whether to automatically rotate images to correct orientation */
  correctOrientation?: boolean;
  /** Presentation style */
  presentationStyle?: "fullscreen" | "popover";
  /** Maximum number of images the user can select (default: 0 = unlimited / HarmonyOS max 20) */
  limit?: number;
}

export interface Photo {
  base64String?: string;
  dataUrl?: string;
  path?: string;
  webPath?: string;
  exif?: Record<string, unknown>;
  format: string;
  saved: boolean;
}

export interface GalleryPhoto {
  path?: string;
  webPath?: string;
  exif?: Record<string, unknown>;
  format: string;
}

export interface GalleryPhotos {
  photos: GalleryPhoto[];
}

export type CameraPermissionState = "prompt" | "prompt-with-rationale" | "granted" | "denied" | "limited";
export type CameraPermissionType = "camera" | "photos";

export interface CameraPluginPermissions {
  permissions: CameraPermissionType[];
}

export interface CameraPermissionStatus {
  camera: CameraPermissionState | string;
  photos: CameraPermissionState | string;
}

export enum MediaType {
  Photo = 0,
  Video = 1,
}

export enum MediaTypeSelection {
  Photo = 0,
  Video = 1,
  All = 2,
}

export interface TakePhotoOptions {
  quality?: number;
  allowEditing?: boolean;
  correctOrientation?: boolean;
  targetWidth?: number;
  targetHeight?: number;
  width?: number;
  height?: number;
  cameraDirection?: CameraDirection | number | string;
  direction?: CameraDirection | number | string;
  saveToGallery?: boolean;
  isPersistent?: boolean;
  resultType?: CameraResultType | string;
  includeMetadata?: boolean;
}

export interface ChooseFromGalleryOptions {
  quality?: number;
  allowMultipleSelection?: boolean;
  mediaType?: MediaTypeSelection | "PHOTO" | "VIDEO" | "ALL" | number | string;
  limit?: number;
  maximumImages?: number;
  targetWidth?: number;
  targetHeight?: number;
  includeMetadata?: boolean;
}

export interface RecordVideoOptions {
  maximumDuration?: number;
  cameraDirection?: CameraDirection | number | string;
  direction?: CameraDirection | number | string;
  saveToGallery?: boolean;
  isPersistent?: boolean;
  includeMetadata?: boolean;
}

export interface MediaMetadata {
  format?: string;
  size?: number;
  resolution?: string;
  duration?: number;
}

export interface MediaResult {
  type: MediaType;
  uri: string;
  path?: string;
  webPath?: string;
  format: string;
  saved?: boolean;
  metadata?: MediaMetadata;
  base64String?: string;
  dataUrl?: string;
}

export interface MediaResults {
  results: MediaResult[];
  photos?: MediaResult[];
}

export interface CameraPlugin {
  /** Prompt the user to pick a photo from an album, or take a new photo with the camera. */
  getPhoto(options: ImageOptions): Promise<Photo>;
  /** Capture a photo directly using the device camera (`@capacitor/camera` v8.1+). */
  takePhoto(options?: TakePhotoOptions): Promise<MediaResult>;
  /** Choose photos and/or videos directly from the gallery (`@capacitor/camera` v8.1+). */
  chooseFromGallery(options?: ChooseFromGalleryOptions): Promise<MediaResults>;
  /** Record a video using the device camera (`@capacitor/camera` v8.1+). */
  recordVideo(options?: RecordVideoOptions): Promise<MediaResult>;
  /** Play a video file via the native video player (`@capacitor/camera` v8.1+). */
  playVideo(options: { uri: string }): Promise<void>;
  /** Edit a base64 image (unimplemented natively on HarmonyOS). */
  editPhoto(options: { inputImage: string }): Promise<MediaResult>;
  /** Edit an image at URI (unimplemented natively on HarmonyOS). */
  editURIPhoto(options: { uri: string }): Promise<MediaResult>;
  /** Allows the user to pick multiple pictures from the photo gallery. */
  pickImages(options?: GalleryImageOptions): Promise<GalleryPhotos>;
  /** Return images from the limited library (iOS 14+ compatibility; delegates to pickImages on HarmonyOS). */
  pickLimitedLibraryPhotos(): Promise<GalleryPhotos>;
  /** Return already selected limited library photos (returns empty array on HarmonyOS). */
  getLimitedLibraryPhotos(): Promise<GalleryPhotos>;
  /** Check camera and photo library permissions. */
  checkPermissions(): Promise<CameraPermissionStatus>;
  /** Request camera and photo library permissions. */
  requestPermissions(permissions?: CameraPluginPermissions): Promise<CameraPermissionStatus>;
}

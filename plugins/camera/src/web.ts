import {
  MediaType,
  type CameraPermissionStatus,
  type CameraPlugin,
  type ChooseFromGalleryOptions,
  type GalleryPhotos,
  type ImageOptions,
  type MediaResult,
  type MediaResults,
  type Photo,
  type RecordVideoOptions,
  type TakePhotoOptions,
} from "./definitions.js";

export class CameraWeb implements CameraPlugin {
  async getPhoto(_options: ImageOptions): Promise<Photo> {
    return { format: "jpeg", saved: false, webPath: "" };
  }
  async takePhoto(_options?: TakePhotoOptions): Promise<MediaResult> {
    return { type: MediaType.Photo, uri: "", format: "jpeg", saved: false, webPath: "" };
  }
  async chooseFromGallery(_options?: ChooseFromGalleryOptions): Promise<MediaResults> {
    return { results: [], photos: [] };
  }
  async recordVideo(_options?: RecordVideoOptions): Promise<MediaResult> {
    throw new Error("recordVideo is not supported on web");
  }
  async playVideo(_options: { uri: string }): Promise<void> {
    throw new Error("playVideo is not supported on web");
  }
  async editPhoto(_options: { inputImage: string }): Promise<MediaResult> {
    throw new Error("editPhoto is not supported on web");
  }
  async editURIPhoto(_options: { uri: string }): Promise<MediaResult> {
    throw new Error("editURIPhoto is not supported on web");
  }
  async pickImages(): Promise<GalleryPhotos> { return { photos: [] }; }
  async pickLimitedLibraryPhotos(): Promise<GalleryPhotos> { return { photos: [] }; }
  async getLimitedLibraryPhotos(): Promise<GalleryPhotos> { return { photos: [] }; }
  async checkPermissions(): Promise<CameraPermissionStatus> { return { camera: "granted", photos: "granted" }; }
  async requestPermissions(): Promise<CameraPermissionStatus> { return { camera: "granted", photos: "granted" }; }
}

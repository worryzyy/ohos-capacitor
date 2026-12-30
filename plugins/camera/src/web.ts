import type { CameraPermissionStatus, CameraPlugin, GalleryPhotos, ImageOptions, Photo } from "./definitions.js";

export class CameraWeb implements CameraPlugin {
  async getPhoto(_options: ImageOptions): Promise<Photo> {
    return { format: "jpeg", saved: false, webPath: "" };
  }
  async pickImages(): Promise<GalleryPhotos> { return { photos: [] }; }
  async pickLimitedLibraryPhotos(): Promise<GalleryPhotos> { return { photos: [] }; }
  async getLimitedLibraryPhotos(): Promise<GalleryPhotos> { return { photos: [] }; }
  async checkPermissions(): Promise<CameraPermissionStatus> { return { camera: "granted", photos: "granted" }; }
  async requestPermissions(): Promise<CameraPermissionStatus> { return { camera: "granted", photos: "granted" }; }
}

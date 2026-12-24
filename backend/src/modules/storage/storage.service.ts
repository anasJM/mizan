import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v2 as cloudinary, type UploadApiResponse } from 'cloudinary';
import type { Env } from '../../config/env.validation.js';

/** How long a download link stays valid. */
const LINK_TTL_SECONDS = 5 * 60;
/** Someone is waiting for the preview: 10 MB at most, from Cloudinary to Render. */
const DOWNLOAD_TIMEOUT_MS = 20_000;

/**
 * Files on Cloudinary, stored as PRIVATE raw resources: nobody can open them by URL.
 * After its own access check, the app hands out a signed link that expires after 5 minutes.
 */
@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  readonly folder: string;

  constructor(config: ConfigService<Env, true>) {
    cloudinary.config({
      cloud_name: config.get('CLOUDINARY_CLOUD_NAME', { infer: true }),
      api_key: config.get('CLOUDINARY_API_KEY', { infer: true }),
      api_secret: config.get('CLOUDINARY_API_SECRET', { infer: true }),
      secure: true,
    });
    this.folder = config.get('CLOUDINARY_FOLDER', { infer: true });
  }

  /** `publicId` includes the folder and the extension (raw files keep it), e.g. `mizan/documents/<id>.pdf`. */
  upload(buffer: Buffer, publicId: string): Promise<UploadApiResponse> {
    // With Cloudinary's "dynamic folders", the path in the public id doesn't place the file in a
    // Media Library folder: `asset_folder` does. Same path, so the console matches the id.
    const assetFolder = publicId.slice(0, publicId.lastIndexOf('/'));
    return new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          public_id: publicId,
          asset_folder: assetFolder,
          resource_type: 'raw',
          type: 'private',
          overwrite: false,
        },
        (error, result) => {
          if (error || !result) reject(new Error(error?.message ?? 'Cloudinary upload returned nothing'));
          else resolve(result);
        },
      );
      stream.end(buffer);
    });
  }

  /** The file itself, for the server's own use (DOCX preview). Throws when it can't be read. */
  async download(publicId: string): Promise<Buffer> {
    const response = await fetch(this.signedUrl(publicId, false), {
      signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
    });
    // The status only: the link in the error would give access to the file.
    if (!response.ok) throw new Error(`Cloudinary answered ${response.status}`);
    return Buffer.from(await response.arrayBuffer());
  }

  /** Best effort: a file left behind is only wasted space, so failures are logged, never thrown. */
  async remove(publicId: string): Promise<void> {
    try {
      await cloudinary.uploader.destroy(publicId, {
        resource_type: 'raw',
        type: 'private',
        invalidate: true,
      });
    } catch (error) {
      this.logger.error(
        `Could not delete ${publicId} from Cloudinary`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  /** A signed link to the private file, valid LINK_TTL_SECONDS. `attachment` makes the browser download it. */
  signedUrl(publicId: string, attachment: boolean): string {
    return cloudinary.utils.private_download_url(publicId, '', {
      resource_type: 'raw',
      type: 'private',
      expires_at: Math.floor(Date.now() / 1000) + LINK_TTL_SECONDS,
      attachment,
    });
  }
}

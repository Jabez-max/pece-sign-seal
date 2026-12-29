
import { randomUUID } from 'node:crypto';
import { v2 as cloudinary } from 'cloudinary';

const SERVICE_MEDIA_FOLDER = 'pece-sign-seal/services/';
const PROMOTION_MEDIA_FOLDER = 'pece-sign-seal/promotions/';

function configureCloudinary() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;

  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error(
      'Cloudinary credentials are not configured.'
    );
  }

  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });
}

// ===========================================
// SERVICE MEDIA
// ===========================================

export async function uploadServiceMedia(
  buffer: Buffer,
  mimeType: string,
  resourceType: 'image' | 'video'
) {
  configureCloudinary();

  const dataUri =
    `data:${mimeType};base64,${buffer.toString('base64')}`;

  const result = await cloudinary.uploader.upload(dataUri, {
    folder: 'pece-sign-seal/services',
    resource_type: resourceType,
    use_filename: false,
    unique_filename: true,
    overwrite: false,
  });

  return {
    url: result.secure_url,
    publicId: result.public_id,
    resourceType: result.resource_type as 'image' | 'video',
    format: result.format,
    bytes: result.bytes,
  };
}

export async function deleteServiceMedia(
  publicId: string,
  resourceType: 'image' | 'video'
) {
  configureCloudinary();

  if (!publicId.startsWith(SERVICE_MEDIA_FOLDER)) {
    throw new Error('Invalid service media folder.');
  }

  return cloudinary.uploader.destroy(publicId, {
    resource_type: resourceType,
    type: 'upload',
    invalidate: true,
  });
}

// ===========================================
// PROMOTION IMAGES
// ===========================================

export async function uploadPromotionImage(
  buffer: Buffer,
  mimeType: string
) {
  configureCloudinary();

  const dataUri =
    `data:${mimeType};base64,${buffer.toString('base64')}`;

  const result = await cloudinary.uploader.upload(dataUri, {
    folder: 'pece-sign-seal/promotions',
    public_id: `promotion-${randomUUID()}`,
    resource_type: 'image',
    use_filename: false,
    unique_filename: false,
    overwrite: false,
  });

  return {
    url: result.secure_url,
    publicId: result.public_id,
    resourceType: 'image' as const,
    format: result.format,
    bytes: result.bytes,
  };
}

export async function deletePromotionImage(
  publicId: string
) {
  configureCloudinary();

  if (!publicId.startsWith(PROMOTION_MEDIA_FOLDER)) {
    throw new Error('Invalid promotion media folder.');
  }

  return cloudinary.uploader.destroy(publicId, {
    resource_type: 'image',
    type: 'upload',
    invalidate: true,
  });
}

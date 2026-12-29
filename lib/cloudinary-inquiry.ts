import { v2 as cloudinary } from 'cloudinary';

function configureCloudinary() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();

  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error('Cloudinary is not configured.');
  }

  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });

  return cloudinary;
}

/**
 * Creates a five-minute signed download URL for an authenticated inquiry file.
 * The API route must authenticate the administrator and load publicId and
 * mimeType from the inquiry record before calling this helper.
 */
export function generatePrivateInquiryFileUrl(
  publicId: string,
  mimeType: string,
  attachment = false
): string {
  const client = configureCloudinary();

  const allowedFormats: Record<string, string> = {
    'application/pdf': 'pdf',
    'image/jpeg': 'jpg',
    'image/png': 'png',
  };

  const format = allowedFormats[mimeType];
  const normalizedPublicId = publicId.trim();

  if (!format) {
    throw new Error('UNSUPPORTED_INQUIRY_ATTACHMENT_TYPE');
  }

  if (!normalizedPublicId.startsWith('pece-sign-seal/inquiries/')) {
    throw new Error('INVALID_INQUIRY_ATTACHMENT_PUBLIC_ID');
  }

  return client.utils.private_download_url(normalizedPublicId, format, {
    resource_type: 'raw',
    type: 'authenticated',
    expires_at: Math.floor(Date.now() / 1000) + 5 * 60,
    attachment,
  });
}

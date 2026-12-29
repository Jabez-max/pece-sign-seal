import { v2 as cloudinary } from 'cloudinary';
import { randomUUID } from 'node:crypto';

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

export async function uploadAuthenticatedSamplePdf(buffer: Buffer) {
  const client = configureCloudinary();
  const dataUri = `data:application/pdf;base64,${buffer.toString('base64')}`;

  // Authenticated delivery protects the original PDF and its derivatives.
  // The PDF is not publicly accessible through an unsigned Cloudinary URL.
  return client.uploader.upload(dataUri, {
    resource_type: 'image',
    type: 'authenticated',
    folder: 'pece-sign-seal/public-samples',
    public_id: `sample-${randomUUID()}`,
    overwrite: false,
    use_filename: false,
    unique_filename: false,
    tags: ['pece-sign-seal', 'public-sample-document'],
  });
}

export function createAuthenticatedSamplePdfDownloadUrl(publicId: string) {
  const client = configureCloudinary();

  // The signed download URL expires after five minutes.
  return client.utils.private_download_url(publicId, 'pdf', {
    resource_type: 'image',
    type: 'authenticated',
    expires_at: Math.floor(Date.now() / 1000) + 5 * 60,
  });
}

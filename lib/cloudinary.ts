
import { v2 as cloudinary } from 'cloudinary';
import { randomBytes } from 'node:crypto';

function configureCloudinary() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;

  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error('CLOUDINARY_NOT_CONFIGURED');
  }

  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });
}

export function isCloudinaryConfigured(): boolean {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET
  );
}

// =====================================================
// PRIVATE CUSTOMER INQUIRY DOCUMENT UPLOAD
// =====================================================

export async function uploadPrivateInquiryFile(
  buffer: Buffer,
  referenceNumber: string
): Promise<{
  publicId: string;
  resourceType: string;
  bytes: number;
}> {
  configureCloudinary();

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        resource_type: 'raw',
        type: 'authenticated',
        folder: 'pece-sign-seal/inquiries',
        public_id:
          `${referenceNumber}-${randomBytes(4).toString('hex')}`,
        overwrite: false,
      },
      (error, result) => {
        if (error) {
          reject(error);
          return;
        }

        if (!result) {
          reject(
            new Error('Cloudinary returned no upload result.')
          );
          return;
        }

        resolve({
          publicId: result.public_id,
          resourceType: result.resource_type,
          bytes: result.bytes,
        });
      }
    );

    stream.end(buffer);
  });
}

// =====================================================
// PUBLIC PROJECT IMAGE UPLOAD
// =====================================================

export async function uploadProjectImage(
  buffer: Buffer,
  projectNumber: string,
  mimeType: string
): Promise<{
  publicId: string;
  secureUrl: string;
  resourceType: string;
  bytes: number;
  width: number;
  height: number;
  format: string;
}> {
  configureCloudinary();

  const supportedTypes = [
    'image/jpeg',
    'image/png',
    'image/webp',
  ];

  if (!supportedTypes.includes(mimeType)) {
    throw new Error('UNSUPPORTED_PROJECT_IMAGE_TYPE');
  }

  const safeProjectNumber = projectNumber.replace(
    /[^a-zA-Z0-9_-]/g,
    ''
  );

  if (!safeProjectNumber) {
    throw new Error('INVALID_PROJECT_NUMBER');
  }

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        resource_type: 'image',
        type: 'upload',
        folder: 'pece-sign-seal/projects',

        public_id:
          `${safeProjectNumber}-${randomBytes(4).toString('hex')}`,

        overwrite: false,

        allowed_formats: [
          'jpg',
          'jpeg',
          'png',
          'webp',
        ],
      },
      (error, result) => {
        if (error) {
          reject(error);
          return;
        }

        if (!result) {
          reject(
            new Error('Cloudinary returned no project image result.')
          );
          return;
        }

        if (!result.secure_url) {
          reject(
            new Error('Cloudinary did not return a secure image URL.')
          );
          return;
        }

        // Generate an optimized delivery URL.
        const optimizedUrl = cloudinary.url(
          result.public_id,
          {
            secure: true,
            resource_type: 'image',
            type: 'upload',
            version: result.version,
            transformation: [
              {
                quality: 'auto:good',
              },
              {
                fetch_format: 'auto',
              },
            ],
          }
        );

        resolve({
          publicId: result.public_id,
          secureUrl: optimizedUrl,
          resourceType: result.resource_type,
          bytes: result.bytes,
          width: result.width ?? 0,
          height: result.height ?? 0,
          format: result.format ?? '',
        });
      }
    );

    stream.end(buffer);
  });
}

// =====================================================
// DELETE PROJECT IMAGE
// =====================================================

export async function deleteProjectImage(
  publicId: string
): Promise<{
  result: string;
}> {
  configureCloudinary();

  const normalizedPublicId = publicId.trim();

  if (!normalizedPublicId) {
    throw new Error('PROJECT_IMAGE_PUBLIC_ID_REQUIRED');
  }

  const result = await cloudinary.uploader.destroy(
    normalizedPublicId,
    {
      resource_type: 'image',
      type: 'upload',
      invalidate: true,
    }
  );

  return {
    result: result.result,
  };
}

 // =====================================================
// PRIVATE PAYMENT PROOF UPLOAD
// =====================================================

export async function uploadPrivatePaymentProof(
  buffer: Buffer,
  referenceNumber: string,
  extension: string
): Promise<{
  publicId: string;
  assetId: string;
  resourceType: string;
  bytes: number;
  format: string;
}> {
  configureCloudinary();

  const safeReference = referenceNumber.replace(
    /[^a-zA-Z0-9_-]/g,
    ''
  );

  const allowedExtensions = [
    'pdf',
    'jpg',
    'jpeg',
    'png',
    'webp',
  ];

  const safeExtension = extension
    .toLowerCase()
    .replace(/^\./, '');

  if (!safeReference) {
    throw new Error('INVALID_PAYMENT_REFERENCE');
  }

  if (!allowedExtensions.includes(safeExtension)) {
    throw new Error('UNSUPPORTED_PAYMENT_PROOF_TYPE');
  }

  const publicId =
    `${safeReference}-${randomBytes(6).toString('hex')}.${safeExtension}`;

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        resource_type: 'raw',
        type: 'authenticated',
        folder: 'pece-sign-seal/payment-proofs',
        public_id: publicId,
        overwrite: false,
      },
      (error, result) => {
        if (error) {
          reject(error);
          return;
        }

        if (!result) {
          reject(
            new Error('Cloudinary returned no payment proof result.')
          );
          return;
        }

        resolve({
          publicId: result.public_id,
          assetId: result.asset_id ?? '',
          resourceType: result.resource_type,
          bytes: result.bytes,
          format: result.format ?? safeExtension,
        });
      }
    );

    stream.end(buffer);
  });
}

// =====================================================
// DELETE PRIVATE PAYMENT PROOF
// =====================================================

export async function deletePrivatePaymentProof(
  publicId: string
): Promise<{
  result: string;
}> {
  configureCloudinary();

  const normalizedPublicId = publicId.trim();

  if (!normalizedPublicId) {
    throw new Error('PAYMENT_PROOF_PUBLIC_ID_REQUIRED');
  }

  const result = await cloudinary.uploader.destroy(
    normalizedPublicId,
    {
      resource_type: 'raw',
      type: 'authenticated',
      invalidate: true,
    }
  );

  return {
    result: result.result,
  };
}


// =====================================================
// GENERATE TEMPORARY PRIVATE PAYMENT PROOF URL
// =====================================================

export function generatePrivatePaymentProofUrl(
  publicId: string,
  format: string,
  attachment = false
): string {
  configureCloudinary();

  const allowedFormats = [
    'pdf',
    'jpg',
    'jpeg',
    'png',
    'webp',
  ];

  const safeFormat = format.toLowerCase();

  if (!allowedFormats.includes(safeFormat)) {
    throw new Error('UNSUPPORTED_PAYMENT_PROOF_FORMAT');
  }

  if (!publicId || !publicId.startsWith('pece-sign-seal/payment-proofs/')) {
    throw new Error('INVALID_PAYMENT_PROOF_PUBLIC_ID');
  }

  return cloudinary.utils.private_download_url(
    publicId,
    safeFormat,
    {
      resource_type: 'raw',
      type: 'authenticated',
      expires_at: Math.floor(Date.now() / 1000) + 300,
      attachment,
    }
  );
}

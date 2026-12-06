import { createHash, randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import sharp from 'sharp';
import { AppError } from '../utils/appError.js';

export const ALLOWED_IMAGE_MIME_TYPES = Object.freeze([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

const SUPPORTED_SHARP_FORMATS = Object.freeze({
  jpeg: { ext: 'jpg', contentType: 'image/jpeg' },
  png: { ext: 'png', contentType: 'image/png' },
  webp: { ext: 'webp', contentType: 'image/webp' },
});

export const MAX_IMAGE_SIZE_BYTES = Number(process.env.MAX_IMAGE_SIZE_BYTES) || 10 * 1024 * 1024;

let cachedSupabaseClient = null;
let cachedSupabaseConfigKey = null;

function getBucketConfig() {
  return {
    privateBucket: process.env.SUPABASE_PRIVATE_BUCKET?.trim() || 'product-originals',
    publicBucket: process.env.SUPABASE_PUBLIC_BUCKET?.trim() || 'product-public',
  };
}

function getSupabaseCredentials() {
  const supabaseUrl = process.env.SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!supabaseUrl || !serviceRoleKey) {
    throw new AppError(
      'Supabase Storage is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.',
      500,
    );
  }

  return { supabaseUrl, serviceRoleKey };
}

function getSupabaseAdminClient() {
  const { supabaseUrl, serviceRoleKey } = getSupabaseCredentials();
  const configKey = `${supabaseUrl}::${serviceRoleKey}`;

  if (!cachedSupabaseClient || cachedSupabaseConfigKey !== configKey) {
    cachedSupabaseClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
    cachedSupabaseConfigKey = configKey;
  }

  return cachedSupabaseClient;
}

export function computeSha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

export async function validateImageBuffer(buffer, mimeType) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new AppError('Image file is empty or missing', 400);
  }

  if (buffer.length > MAX_IMAGE_SIZE_BYTES) {
    throw new AppError(
      `Image exceeds maximum allowed size of ${Math.round(MAX_IMAGE_SIZE_BYTES / (1024 * 1024))}MB`,
      400,
    );
  }

  if (mimeType && !ALLOWED_IMAGE_MIME_TYPES.includes(mimeType.toLowerCase())) {
    throw new AppError('Unsupported image MIME type. Allowed: JPEG, PNG, WebP', 400);
  }

  let metadata;
  try {
    metadata = await sharp(buffer).metadata();
  } catch {
    throw new AppError('Invalid or corrupted image file', 400);
  }

  const formatInfo = metadata?.format ? SUPPORTED_SHARP_FORMATS[metadata.format] : null;
  if (!formatInfo || !metadata.width || !metadata.height) {
    throw new AppError('Unsupported image format. Allowed: JPEG, PNG, WebP', 400);
  }

  return {
    format: metadata.format,
    ext: formatInfo.ext,
    contentType: formatInfo.contentType,
    width: metadata.width,
    height: metadata.height,
  };
}

export async function compressImageToWebp(buffer) {
  try {
    // .rotate() applies EXIF orientation; omitting .withMetadata() strips EXIF/GPS metadata.
    return await sharp(buffer)
      .rotate()
      .resize({
        width: 1600,
        height: 1600,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality: 80 })
      .toBuffer();
  } catch {
    throw new AppError('Failed to process and compress image', 400);
  }
}

export async function removeUploadedImages({ originalPrivateKey, publicKey, supabaseClient } = {}) {
  try {
    const { privateBucket, publicBucket } = getBucketConfig();
    const supabase = supabaseClient || getSupabaseAdminClient();

    const tasks = [];
    if (originalPrivateKey) {
      tasks.push(supabase.storage.from(privateBucket).remove([originalPrivateKey]));
    }
    if (publicKey) {
      tasks.push(supabase.storage.from(publicBucket).remove([publicKey]));
    }
    await Promise.allSettled(tasks);
  } catch (cleanupErr) {
    console.error('Supabase storage cleanup failed:', cleanupErr.message);
  }
}

export async function uploadProductImage({ productId, fileBuffer, mimeType, supabaseClient }) {
  const imageMeta = await validateImageBuffer(fileBuffer, mimeType);
  const sha256Hash = computeSha256(fileBuffer);
  const compressedBuffer = await compressImageToWebp(fileBuffer);

  const { privateBucket, publicBucket } = getBucketConfig();
  const supabase = supabaseClient || getSupabaseAdminClient();

  const fileId = `${Date.now()}-${randomUUID()}`;
  const originalPrivateKey = `products/${productId}/${fileId}-original.${imageMeta.ext}`;
  const publicKey = `products/${productId}/${fileId}.webp`;

  const { error: privateUploadError } = await supabase.storage
    .from(privateBucket)
    .upload(originalPrivateKey, fileBuffer, {
      contentType: imageMeta.contentType,
      upsert: false,
    });

  if (privateUploadError) {
    throw new AppError(
      `Failed to upload original image to private storage: ${privateUploadError.message}`,
      502,
    );
  }

  const { error: publicUploadError } = await supabase.storage
    .from(publicBucket)
    .upload(publicKey, compressedBuffer, {
      contentType: 'image/webp',
      upsert: false,
    });

  if (publicUploadError) {
    await removeUploadedImages({ originalPrivateKey, supabaseClient: supabase });
    throw new AppError(
      `Failed to upload compressed image to public storage: ${publicUploadError.message}`,
      502,
    );
  }

  const { data: publicUrlData } = supabase.storage
    .from(publicBucket)
    .getPublicUrl(publicKey);

  const publicUrl = publicUrlData?.publicUrl;
  if (!publicUrl) {
    await removeUploadedImages({ originalPrivateKey, publicKey, supabaseClient: supabase });
    throw new AppError('Failed to resolve public URL for compressed image', 502);
  }

  return {
    sha256Hash,
    originalPrivateKey,
    publicKey,
    publicUrl,
  };
}

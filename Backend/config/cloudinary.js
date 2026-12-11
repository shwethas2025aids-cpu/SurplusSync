const cloudinary = require('cloudinary').v2;
const { AppError } = require('../middleware/errorMiddleware');

/**
 * Configure Cloudinary from environment variables.
 * Never expose these credentials in API responses or frontend code.
 */
function configureCloudinary() {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;

  if (CLOUDINARY_CLOUD_NAME && CLOUDINARY_API_KEY && CLOUDINARY_API_SECRET) {
    cloudinary.config({
      cloud_name: CLOUDINARY_CLOUD_NAME,
      api_key: CLOUDINARY_API_KEY,
      api_secret: CLOUDINARY_API_SECRET,
      secure: true,
    });
    return true;
  }

  return false;
}

/**
 * Check whether Cloudinary credentials are configured in the environment.
 * @returns {boolean}
 */
function isCloudinaryConfigured() {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );
}

/**
 * Upload an in-memory image buffer to Cloudinary via upload_stream.
 * @param {Buffer} buffer
 * @param {string} [folder='surplussync/inventory']
 * @returns {Promise<{ url: string, publicId: string }>}
 */
async function uploadImageBuffer(buffer, folder = 'surplussync/inventory') {
  if (!configureCloudinary()) {
    throw new AppError('Image upload service (Cloudinary) is not configured.', 503);
  }

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: 'image',
        allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
      },
      (error, result) => {
        if (error || !result) {
          return reject(
            new AppError(
              `Image upload failed: ${error ? error.message : 'Empty Cloudinary response'}`,
              502
            )
          );
        }

        return resolve({
          url: result.secure_url,
          publicId: result.public_id,
        });
      }
    );

    stream.end(buffer);
  });
}

/**
 * Delete a single image from Cloudinary by its public ID.
 * Failures are logged so cleanup issues do not crash business workflows.
 * @param {string} publicId
 */
async function deleteCloudinaryImage(publicId) {
  if (!publicId || !configureCloudinary()) {
    return null;
  }

  try {
    return await cloudinary.uploader.destroy(publicId, { resource_type: 'image' });
  } catch (error) {
    if (process.env.NODE_ENV !== 'test') {
      console.error(`Failed to delete Cloudinary image (${publicId}):`, error.message);
    }
    return null;
  }
}

/**
 * Delete multiple Cloudinary images in parallel (used for rollback and listing deletion).
 * @param {string[]} publicIds
 */
async function deleteCloudinaryImages(publicIds = []) {
  const validIds = publicIds.filter(Boolean);
  if (validIds.length === 0) {
    return;
  }
  await Promise.all(validIds.map((id) => deleteCloudinaryImage(id)));
}

module.exports = {
  cloudinary,
  isCloudinaryConfigured,
  uploadImageBuffer,
  deleteCloudinaryImage,
  deleteCloudinaryImages,
};


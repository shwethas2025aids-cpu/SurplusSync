const multer = require('multer');
const { AppError } = require('./errorMiddleware');

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB per image
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

/**
 * Detect actual image format using magic bytes so renamed non-image files are rejected.
 * @param {Buffer} buffer
 * @returns {'image/jpeg'|'image/png'|'image/webp'|null}
 */
function detectImageMimeFromBuffer(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WebP: RIFF....WEBP
  const riffHeader = buffer.toString('ascii', 0, 4);
  const webpMarker = buffer.toString('ascii', 8, 12);
  if (riffHeader === 'RIFF' && webpMarker === 'WEBP') {
    return 'image/webp';
  }

  return null;
}

const storage = multer.memoryStorage();

const upload = multer({
  storage,
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 5,
  },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return cb(new AppError('Only JPEG, PNG, and WebP image files are allowed.', 400));
    }
    return cb(null, true);
  },
});

/**
 * Validate uploaded buffers using magic bytes and normalize Multer errors.
 */
function handleMulterAndValidateFiles(multerMiddleware) {
  return (req, res, next) => {
    multerMiddleware(req, res, (err) => {
      if (err) {
        if (err instanceof multer.MulterError) {
          if (err.code === 'LIMIT_FILE_SIZE') {
            return next(new AppError('Image size exceeds the maximum limit of 5 MB per file.', 400));
          }
          if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
            return next(new AppError(`Upload error: ${err.message}`, 400));
          }
          return next(new AppError(err.message, 400));
        }
        return next(err);
      }

      const files = [];
      if (req.file) {
        files.push(req.file);
      }
      if (Array.isArray(req.files)) {
        files.push(...req.files);
      }

      for (const file of files) {
        const detectedMime = detectImageMimeFromBuffer(file.buffer);
        if (!detectedMime || !ALLOWED_MIME_TYPES.has(detectedMime)) {
          return next(
            new AppError(
              `Invalid image file "${file.originalname}". File content does not match JPEG, PNG, or WebP.`,
              400
            )
          );
        }
      }

      return next();
    });
  };
}

const uploadSingleLogo = handleMulterAndValidateFiles(upload.single('logo'));
const uploadInventoryImages = handleMulterAndValidateFiles(upload.array('images', 5));

module.exports = {
  MAX_FILE_SIZE_BYTES,
  detectImageMimeFromBuffer,
  uploadSingleLogo,
  uploadInventoryImages,
};


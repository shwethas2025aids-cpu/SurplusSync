import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ImagePlus, RotateCcw, Trash2, X } from 'lucide-react';
import {
  MAX_IMAGE_COUNT,
  validateImageFiles,
} from '../../validation/inventorySchemas';

/**
 * Reusable image uploader supporting existing Cloudinary images (for edit mode)
 * and new local file selection (<= 5 MB per JPEG/PNG/WebP, max 5 total images).
 */
export default function ImageUploader({
  existingImages = [],
  removedPublicIds = [],
  onToggleRemoveExisting,
  selectedFiles = [],
  onSelectedFilesChange,
  disabled = false,
}) {
  const inputRef = useRef(null);
  const [uploadErrors, setUploadErrors] = useState([]);

  const keptExistingCount = useMemo(
    () =>
      existingImages.filter((img) => !removedPublicIds.includes(img.publicId)).length,
    [existingImages, removedPublicIds]
  );

  const totalCount = keptExistingCount + selectedFiles.length;

  // Build preview URLs safely and revoke them when files change/unmount
  const previews = useMemo(
    () =>
      selectedFiles.map((file, index) => ({
        key: `${file.name}-${file.size}-${index}`,
        name: file.name,
        sizeKb: Math.round(file.size / 1024),
        url: URL.createObjectURL(file),
      })),
    [selectedFiles]
  );

  useEffect(() => {
    return () => {
      for (const item of previews) {
        URL.revokeObjectURL(item.url);
      }
    };
  }, [previews]);

  function handleFileChange(event) {
    const picked = Array.from(event.target.files || []);
    if (picked.length === 0) return;

    const { validFiles, errors } = validateImageFiles(picked, totalCount);
    setUploadErrors(errors);

    if (validFiles.length > 0) {
      onSelectedFilesChange([...selectedFiles, ...validFiles]);
    }

    // Reset native input so selecting the same filename again still triggers onChange
    if (inputRef.current) {
      inputRef.current.value = '';
    }
  }

  function handleRemoveNewFile(indexToRemove) {
    setUploadErrors([]);
    onSelectedFilesChange(selectedFiles.filter((_, idx) => idx !== indexToRemove));
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-medium text-slate-700">
            Product Images ({totalCount}/{MAX_IMAGE_COUNT})
          </p>
          <p className="text-xs text-slate-500">
            Optional. Upload up to {MAX_IMAGE_COUNT} JPEG, PNG, or WebP images (max 5 MB each).
          </p>
        </div>

        <label
          className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 ${
            disabled || totalCount >= MAX_IMAGE_COUNT
              ? 'pointer-events-none opacity-50'
              : ''
          }`}
        >
          <ImagePlus className="h-4 w-4 text-emerald-600" aria-hidden="true" />
          <span>Select Images</span>
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            disabled={disabled || totalCount >= MAX_IMAGE_COUNT}
            onChange={handleFileChange}
            className="sr-only"
          />
        </label>
      </div>

      {uploadErrors.length > 0 ? (
        <div
          role="alert"
          className="space-y-1 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
        >
          {uploadErrors.map((err, idx) => (
            <div key={idx} className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
              <span>{err}</span>
            </div>
          ))}
        </div>
      ) : null}

      {/* Existing Cloudinary Images (Edit Mode) */}
      {existingImages.length > 0 ? (
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Uploaded Cloud Images
          </p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
            {existingImages.map((img) => {
              const isMarkedRemoved = removedPublicIds.includes(img.publicId);
              return (
                <div
                  key={img.publicId}
                  className={`group relative overflow-hidden rounded-lg border ${
                    isMarkedRemoved
                      ? 'border-rose-300 bg-rose-50/40 opacity-60'
                      : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <img
                    src={img.url}
                    alt="Listing product"
                    className="h-28 w-full object-cover"
                  />
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onToggleRemoveExisting?.(img.publicId)}
                    className={`absolute right-1.5 top-1.5 inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold shadow-xs ${
                      isMarkedRemoved
                        ? 'bg-slate-900 text-white hover:bg-slate-800'
                        : 'bg-rose-600 text-white hover:bg-rose-700'
                    }`}
                  >
                    {isMarkedRemoved ? (
                      <>
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        <span>Undo</span>
                      </>
                    ) : (
                      <>
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                        <span>Remove</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Newly Selected Local Previews */}
      {previews.length > 0 ? (
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
            New Images Pending Upload
          </p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
            {previews.map((item, idx) => (
              <div
                key={item.key}
                className="relative overflow-hidden rounded-lg border border-emerald-200 bg-white"
              >
                <img
                  src={item.url}
                  alt={item.name}
                  className="h-28 w-full object-cover"
                />
                <div className="truncate px-2 py-1.5 text-[11px] text-slate-600">
                  {item.name} ({item.sizeKb} KB)
                </div>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => handleRemoveNewFile(idx)}
                  aria-label={`Remove ${item.name}`}
                  className="absolute right-1.5 top-1.5 rounded-full bg-slate-900/80 p-1 text-white hover:bg-rose-600"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}


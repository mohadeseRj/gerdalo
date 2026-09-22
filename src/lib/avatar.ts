/**
 * Shared avatar validation and constants.
 * Used for both users and webmasters (current user avatar via same API).
 */

export const AVATAR_ALLOWED_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"];
export const AVATAR_MAX_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const AVATAR_MIN_DIM = 100;
export const AVATAR_MAX_DIM = 4000;

export function validateAvatarFile(
  file: File
): Promise<{ valid: boolean; error?: string }> {
  if (!AVATAR_ALLOWED_TYPES.includes(file.type)) {
    return Promise.resolve({ valid: false, error: "invalidType" });
  }
  if (file.size > AVATAR_MAX_SIZE_BYTES) {
    return Promise.resolve({ valid: false, error: "maxSize" });
  }
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      if (
        w < AVATAR_MIN_DIM ||
        h < AVATAR_MIN_DIM ||
        w > AVATAR_MAX_DIM ||
        h > AVATAR_MAX_DIM
      ) {
        resolve({ valid: false, error: "dimensions" });
      } else {
        resolve({ valid: true });
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({ valid: false, error: "dimensions" });
    };
    img.src = url;
  });
}

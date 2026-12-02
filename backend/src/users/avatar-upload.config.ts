import { BadRequestException } from '@nestjs/common';
import { diskStorage } from 'multer';
import { randomUUID } from 'crypto';
import { open, unlink } from 'fs/promises';
import type { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';

const ALLOWED_AVATAR_TYPES: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
};

const AVATAR_SIGNATURES: Record<string, (b: Buffer) => boolean> = {
  'image/png': (b) => b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])),
  'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/webp': (b) => b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP',
};

export const avatarUploadOptions: MulterOptions = {
  storage: diskStorage({
    destination: './uploads/avatars',
    filename: (req, file, cb) => {
      const ext = ALLOWED_AVATAR_TYPES[file.mimetype];
      if (!ext) {
        return cb(new BadRequestException('Only jpg, jpeg, png, and webp image formats are allowed!'), '');
      }
      cb(null, `${randomUUID()}${ext}`);
    },
  }),
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_AVATAR_TYPES[file.mimetype]) {
      return cb(new BadRequestException('Only jpg, jpeg, png, and webp image formats are allowed!'), false);
    }
    cb(null, true);
  },
  limits: {
    fileSize: 2 * 1024 * 1024,
    files: 1,
  },
};

export async function hasValidAvatarSignature(file: Express.Multer.File): Promise<boolean> {
  const check = AVATAR_SIGNATURES[file.mimetype];
  if (!check || !file.path) return false;

  const handle = await open(file.path, 'r');
  try {
    const buffer = Buffer.alloc(12);
    await handle.read(buffer, 0, 12, 0);
    return check(buffer);
  } finally {
    await handle.close();
  }
}

export async function removeUploadedFileSafely(filePath?: string): Promise<void> {
  if (!filePath) return;
  try {
    await unlink(filePath);
  } catch {
    // 忽略清理失败，避免覆盖原始
  }
}
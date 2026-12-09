import express from 'express';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { authRequired, adminRequired } from '../middleware/auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const storage = multer.diskStorage({
  destination: path.join(__dirname, '..', 'uploads'),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `cover-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
  },
});
const ALLOWED_EXTS = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.ico', '.avif', '.bmp'];

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (/^image\//.test(file.mimetype) && ALLOWED_EXTS.includes(ext)) cb(null, true);
    else cb(new Error('仅支持图片文件'));
  },
});

const AVATAR_MAX_BYTES = 10 * 1024 * 1024;
const avatarUpload = multer({
  storage,
  limits: { fileSize: AVATAR_MAX_BYTES },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (/^image\/(jpeg|png)$/.test(file.mimetype) && ['.jpg', '.jpeg', '.png'].includes(ext)) cb(null, true);
    else cb(new Error('头像仅支持 jpg 和 png 格式'));
  },
});

function multerErrorHandler(err, _req, res, next) {
  if (err) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: '头像图片不能超过 10MB' });
    }
    return res.status(400).json({ error: err.message || '上传失败' });
  }
  next();
}

const router = express.Router();

// POST /api/upload/cover — admin upload cover image
router.post('/cover', authRequired, adminRequired, upload.single('cover'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: '请上传图片文件' });
  }
  const url = `/uploads/${req.file.filename}`;
  res.json({ url });
}, multerErrorHandler);

// POST /api/upload/avatar — user or admin upload avatar (jpg/png only, max 10MB)
router.post('/avatar', authRequired, avatarUpload.single('avatar'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: '请上传图片文件' });
  }
  const url = `/uploads/${req.file.filename}`;
  res.json({ url });
}, multerErrorHandler);

// POST /api/upload/medal — admin upload medal image (1:1)
router.post('/medal', authRequired, adminRequired, upload.single('medal'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: '请上传图片文件' });
  }
  const url = `/uploads/${req.file.filename}`;
  res.json({ url });
}, multerErrorHandler);

export default router;

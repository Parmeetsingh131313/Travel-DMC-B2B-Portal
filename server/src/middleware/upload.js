import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import multer from 'multer';
import { config } from '../config.js';
import { HttpError } from './errors.js';

const ALLOWED = {
  'application/pdf': ['.pdf'],
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
};

export const DOCUMENT_FIELDS = {
  tradeLicence: { docType: 'trade_licence', label: 'Trade licence' },
  idProof: { docType: 'id_proof', label: 'ID proof' },
};

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, config.uploads.dir),
  // The name on disk is random; the user's file name is stored only as text in the database.
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${crypto.randomUUID()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: config.uploads.maxBytes, files: 2, fields: 30 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const allowedExts = ALLOWED[file.mimetype];
    if (!allowedExts || !allowedExts.includes(ext)) {
      const message = 'Only PDF, JPG or PNG files are accepted.';
      return cb(
        new HttpError(400, message, { code: 'UPLOAD_ERROR', errors: { [file.fieldname]: message } }),
      );
    }
    cb(null, true);
  },
});

export const documentUpload = upload.fields(
  Object.keys(DOCUMENT_FIELDS).map((name) => ({ name, maxCount: 1 })),
);

/** Flat list of the files multer saved for this request. */
export const uploadedFiles = (req) => Object.values(req.files ?? {}).flat();

/** Delete files saved for a request that then failed validation. */
export async function discardUploads(req) {
  await Promise.all(uploadedFiles(req).map((f) => fs.unlink(f.path).catch(() => {})));
}

const SIGNATURES = {
  'application/pdf': [Buffer.from('%PDF-')],
  'image/jpeg': [Buffer.from([0xff, 0xd8, 0xff])],
  'image/png': [Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
};

/**
 * The browser-supplied MIME type and extension can be faked, so also check the
 * first bytes of each saved file against the real file signature.
 */
export async function assertFileSignatures(req) {
  for (const file of uploadedFiles(req)) {
    const handle = await fs.open(file.path, 'r');
    const head = Buffer.alloc(8);
    await handle.read(head, 0, 8, 0);
    await handle.close();
    const matches = SIGNATURES[file.mimetype].some((sig) => head.subarray(0, sig.length).equals(sig));
    if (!matches) {
      const message = 'This file is not a valid PDF, JPG or PNG.';
      throw new HttpError(400, message, { code: 'UPLOAD_ERROR', errors: { [file.fieldname]: message } });
    }
  }
}

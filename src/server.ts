import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import {join} from 'node:path';
import multer from 'multer';
import fs from 'node:fs';

const browserDistFolder = join(import.meta.dirname, '../browser');
const uploadsFolder = join(process.cwd(), 'public/uploads');
const metadataFile = join(uploadsFolder, 'metadata.json');

// Ensure uploads folder exists
if (!fs.existsSync(uploadsFolder)) {
  fs.mkdirSync(uploadsFolder, { recursive: true });
}

// Helper to read/write metadata
const getMetadata = () => {
  if (!fs.existsSync(metadataFile)) return {};
  try {
    return JSON.parse(fs.readFileSync(metadataFile, 'utf8'));
  } catch {
    return {};
  }
};

const saveMetadata = (data: Record<string, unknown>) => {
  fs.writeFileSync(metadataFile, JSON.stringify(data, null, 2));
};

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsFolder);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, uniqueSuffix + '-' + file.originalname);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 100 * 1024 * 1024, // 100MB limit
  },
});

const app = express();
app.use(express.json()); // Support JSON bodies
const angularApp = new AngularNodeAppEngine();

/**
 * API endpoints for video management
 */
app.post('/api/upload', upload.single('video'), (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'No file uploaded' });
    return;
  }

  const { userName, userAvatar, caption } = req.body;

  const metadata = getMetadata();
  metadata[req.file.filename] = {
    likes: 0,
    comments: 0,
    userName: userName || 'Invitado',
    userAvatar: userAvatar || `https://picsum.photos/seed/${req.file.filename}/100/100`,
    caption: caption || '',
  };
  saveMetadata(metadata);

  res.json({
    message: 'File uploaded successfully',
    filename: req.file.filename,
    url: `/uploads/${req.file.filename}`,
  });
});

app.get('/api/videos', (req, res) => {
  fs.readdir(uploadsFolder, (err, files) => {
    if (err) {
      res.status(500).json({ error: 'Unable to scan directory' });
      return;
    }
    const metadata = getMetadata();
    const videos = files
      .filter((file) => /\.(mp4|webm|ogg)$/i.test(file))
      .map((file) => ({
        name: file,
        url: `/uploads/${file}`,
        size: fs.statSync(join(uploadsFolder, file)).size,
        createdAt: fs.statSync(join(uploadsFolder, file)).birthtime,
        likes: metadata[file]?.likes || 0,
        comments: metadata[file]?.comments || 0,
        caption: metadata[file]?.caption || '',
        user: {
          name: metadata[file]?.userName || 'Usuario Anónimo',
          avatar: metadata[file]?.userAvatar || `https://picsum.photos/seed/${file}/100/100`,
        },
      }))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    res.json(videos);
  });
});

app.post('/api/videos/:filename/like', (req, res) => {
  const { filename } = req.params;
  const metadata = getMetadata();
  if (metadata[filename]) {
    metadata[filename].likes = (metadata[filename].likes || 0) + 1;
    saveMetadata(metadata);
    res.json({ success: true, likes: metadata[filename].likes });
  } else {
    res.status(404).json({ error: 'Video not found' });
  }
});

app.delete('/api/videos/:filename', (req, res) => {
  const { filename } = req.params;
  const filePath = join(uploadsFolder, filename);

  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
    const metadata = getMetadata();
    delete metadata[filename];
    saveMetadata(metadata);
    res.json({ success: true });
  } else {
    res.status(404).json({ error: 'Video not found' });
  }
});

/**
 * Serve static files from /browser and /uploads
 */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  }),
);

// Specifically serve the uploads folder
app.use('/uploads', express.static(uploadsFolder));

/**
 * Handle all other requests by rendering the Angular application.
 */
app.use((req, res, next) => {
  angularApp
    .handle(req)
    .then((response) =>
      response ? writeResponseToNodeResponse(response, res) : next(),
    )
    .catch(next);
});

/**
 * Start the server if this module is the main entry point, or it is ran via PM2.
 * The server listens on the port defined by the `PORT` environment variable, or defaults to 4000.
 */
if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = process.env['PORT'] || 4000;
  app.listen(port, (error) => {
    if (error) {
      throw error;
    }

    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

/**
 * Request handler used by the Angular CLI (for dev-server and during build) or Firebase Cloud Functions.
 */
export const reqHandler = createNodeRequestHandler(app);

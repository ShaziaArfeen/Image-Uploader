import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import mongoose from 'mongoose';

dotenv.config();

const app = express();
const JWT_SECRET = process.env.JWT_SECRET || 'fallback_dev_secret_key_change_in_prod';

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed!'), false);
    }
  },
});

let isMongoConnected = false;

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
});

const postSchema = new mongoose.Schema({
  title: { type: String, required: true },
  caption: { type: String, default: '' },
  imageUrl: { type: String, required: true },
  userId: { type: String, required: true },
  authorName: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
});

const UserModel = mongoose.models.User || mongoose.model('User', userSchema);
const PostModel = mongoose.models.Post || mongoose.model('Post', postSchema);

const memoryStore = {
  users: [
    {
      _id: 'demo-user-1',
      name: 'Demo Creator',
      email: 'demo@example.com',
      password: bcrypt.hashSync('password123', 10),
      createdAt: new Date().toISOString(),
    },
  ],
  posts: [
    {
      _id: 'sample-1',
      title: 'Neon Nights in Karachi',
      caption: 'City lights after evening rain.',
      imageUrl: 'https://images.unsplash.com/photo-1514565131-fce0801e5785?auto=format&fit=crop&w=900&q=80',
      userId: 'demo-user-1',
      authorName: 'Demo Creator',
      createdAt: new Date(Date.now() - 3600000 * 5).toISOString(),
    },
    {
      _id: 'sample-2',
      title: 'Northern Peaks',
      caption: 'Karakoram highway morning mist.',
      imageUrl: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=900&q=80',
      userId: 'demo-user-1',
      authorName: 'Demo Creator',
      createdAt: new Date(Date.now() - 3600000 * 2).toISOString(),
    },
  ],
};

async function connectDB() {
  if (isMongoConnected) return true;
  if (!process.env.MONGODB_URI) return false;
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    isMongoConnected = true;
    return true;
  } catch (err) {
    return false;
  }
}

function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Access denied. Please log in.' });

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: 'Invalid or expired session token.' });
    req.user = user;
    next();
  });
}

app.get('/api/health', async (req, res) => {
  const dbReady = await connectDB();
  res.json({
    status: 'ok',
    storageMode: dbReady ? 'MongoDB Atlas (Persistent)' : 'In-Memory Demo Mode',
    timestamp: new Date().toISOString(),
  });
});

app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email, and password are required.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const dbReady = await connectDB();

    if (dbReady) {
      const existing = await UserModel.findOne({ email: normalizedEmail });
      if (existing) return res.status(409).json({ error: 'Email is already registered.' });

      const hashedPassword = await bcrypt.hash(password, 10);
      const newUser = await UserModel.create({
        name: name.trim(),
        email: normalizedEmail,
        password: hashedPassword,
      });

      const token = jwt.sign(
        { id: newUser._id.toString(), name: newUser.name, email: newUser.email },
        JWT_SECRET,
        { expiresIn: '7d' }
      );
      return res.status(201).json({
        token,
        user: { id: newUser._id.toString(), name: newUser.name, email: newUser.email },
      });
    } else {
      const existing = memoryStore.users.find((u) => u.email === normalizedEmail);
      if (existing) return res.status(409).json({ error: 'Email is already registered.' });

      const hashedPassword = await bcrypt.hash(password, 10);
      const newUser = {
        _id: 'user-' + Date.now(),
        name: name.trim(),
        email: normalizedEmail,
        password: hashedPassword,
        createdAt: new Date().toISOString(),
      };
      memoryStore.users.push(newUser);

      const token = jwt.sign(
        { id: newUser._id, name: newUser.name, email: newUser.email },
        JWT_SECRET,
        { expiresIn: '7d' }
      );
      return res.status(201).json({
        token,
        user: { id: newUser._id, name: newUser.name, email: newUser.email },
      });
    }
  } catch (err) {
    res.status(500).json({ error: err.message || 'Server error during registration.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const dbReady = await connectDB();

    let user = null;
    if (dbReady) {
      user = await UserModel.findOne({ email: normalizedEmail });
    } else {
      user = memoryStore.users.find((u) => u.email === normalizedEmail);
    }

    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const userId = user._id.toString();
    const token = jwt.sign(
      { id: userId, name: user.name, email: user.email },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      token,
      user: { id: userId, name: user.name, email: user.email },
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Server error during login.' });
  }
});

app.get('/api/auth/me', authenticateToken, (req, res) => {
  res.json({ user: req.user });
});

app.get('/api/posts', async (req, res) => {
  try {
    const dbReady = await connectDB();
    if (dbReady) {
      const posts = await PostModel.find().sort({ createdAt: -1 }).limit(50);
      return res.json({ posts });
    }
    const sorted = [...memoryStore.posts].sort(
      (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
    );
    res.json({ posts: sorted });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load gallery posts.' });
  }
});

app.post('/api/posts', authenticateToken, upload.single('image'), async (req, res) => {
  try {
    const { title, caption } = req.body;
    if (!title || !title.trim()) {
      return res.status(400).json({ error: 'Image title is required.' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'Please select an image file to upload.' });
    }

    const base64Image = `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`;

    const dbReady = await connectDB();
    if (dbReady) {
      const post = await PostModel.create({
        title: title.trim(),
        caption: caption ? caption.trim() : '',
        imageUrl: base64Image,
        userId: req.user.id,
        authorName: req.user.name,
      });
      return res.status(201).json({ post });
    } else {
      const post = {
        _id: 'post-' + Date.now(),
        title: title.trim(),
        caption: caption ? caption.trim() : '',
        imageUrl: base64Image,
        userId: req.user.id,
        authorName: req.user.name,
        createdAt: new Date().toISOString(),
      };
      memoryStore.posts.unshift(post);
      return res.status(201).json({ post });
    }
  } catch (err) {
    res.status(500).json({ error: err.message || 'Image upload failed.' });
  }
});

app.delete('/api/posts/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const dbReady = await connectDB();

    if (dbReady) {
      const post = await PostModel.findById(id);
      if (!post) return res.status(404).json({ error: 'Image not found.' });
      if (post.userId !== req.user.id) {
        return res.status(403).json({ error: 'You can only delete your own images.' });
      }
      await post.deleteOne();
      return res.json({ message: 'Image deleted successfully.' });
    } else {
      const index = memoryStore.posts.findIndex((p) => p._id === id);
      if (index === -1) return res.status(404).json({ error: 'Image not found.' });
      if (memoryStore.posts[index].userId !== req.user.id) {
        return res.status(403).json({ error: 'You can only delete your own images.' });
      }
      memoryStore.posts.splice(index, 1);
      return res.json({ message: 'Image deleted successfully.' });
    }
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete image.' });
  }
});

app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'Image must be smaller than 4MB.' });
    }
    return res.status(400).json({ error: err.message });
  }
  if (err) {
    return res.status(400).json({ error: err.message });
  }
  next();
});

if (process.env.VERCEL !== '1') {
  const PORT = process.env.PORT || 5000;
  app.listen(PORT, () => {
    console.log(`Express API running locally on http://localhost:${PORT}`);
  });
}

export default app;

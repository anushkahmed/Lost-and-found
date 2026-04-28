// routes/items.js  — Feature 1: Post Items | Feature 2: Search & Filter
const express = require('express');
const router  = express.Router();
const multer  = require('multer');
const path    = require('path');
const fs      = require('fs');
const Item    = require('../models/Item');
const { protect, adminOnly } = require('../middleware/auth');

// ─── Multer Setup (image uploads) ────────────────────────────
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = 'uploads/items';
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    cb(null, `item-${Date.now()}${path.extname(file.originalname)}`);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB max
  fileFilter: (req, file, cb) => {
    const allowed = /jpeg|jpg|png|webp/;
    const ok = allowed.test(path.extname(file.originalname).toLowerCase());
    ok ? cb(null, true) : cb(new Error('Images only'));
  }
});

// ─── GET /api/items ── Feature 2: Search & Filter ────────────
router.get('/', async (req, res) => {
  try {
    const { search, category, colour, location, date, status, page = 1, limit = 12 } = req.query;
    const query = {};

    if (search)   query.$text = { $search: search };
    if (category) query.category = category;
    if (colour)   query.colour = { $regex: colour, $options: 'i' };
    if (location) query.foundLocation = { $regex: location, $options: 'i' };
    if (status)   query.status = status;
    if (date) {
      const start = new Date(date);
      const end   = new Date(date);
      end.setDate(end.getDate() + 1);
      query.date = { $gte: start, $lt: end };
    }

    const total = await Item.countDocuments(query);
    const items = await Item.find(query)
      .populate('postedBy', 'name email')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit));

    res.json({ items, total, page: Number(page), pages: Math.ceil(total / limit) });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ─── GET /api/items/:id ───────────────────────────────────────
router.get('/:id', async (req, res) => {
  try {
    const item = await Item.findById(req.params.id).populate('postedBy', 'name email');
    if (!item) return res.status(404).json({ message: 'Item not found' });
    res.json(item);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ─── POST /api/items ── Feature 1: Post Found Item ───────────
router.post('/', protect, upload.array('images', 5), async (req, res) => {
  try {
    const { name, category, colour, brand, description, foundLocation, storageLocation, date } = req.body;
    // Normalize path separators (Windows uses backslash, URLs need forward slash)
    const imagePaths = req.files ? req.files.map(f => f.path.split(path.sep).join('/')) : [];

    const item = await Item.create({
      name, category, colour, brand, description,
      foundLocation, storageLocation, date,
      images: imagePaths,
      postedBy: req.user._id
    });

    req.io.emit('item:new', { item, message: `New item posted: ${name}` });
    res.status(201).json(item);
  } catch (error) {
    // FIX 1: Return validation errors with 400 not 500
    if (error.name === 'ValidationError') {
      return res.status(400).json({ message: error.message });
    }
    res.status(500).json({ message: error.message });
  }
});

// ─── PUT /api/items/:id ── Update item ───────────────────────
router.put('/:id', protect, async (req, res) => {
  try {
    const item = await Item.findById(req.params.id);
    if (!item) return res.status(404).json({ message: 'Item not found' });

    const isOwner = item.postedBy.toString() === req.user._id.toString();
    if (!isOwner && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Not allowed' });
    }

    // FIX 2: Whitelist updatable fields — prevent overwriting postedBy, images, _id etc.
    const ALLOWED = ['name','category','colour','brand','description',
                     'foundLocation','storageLocation','date','status'];
    const updates = {};
    ALLOWED.forEach(field => {
      if (req.body[field] !== undefined) updates[field] = req.body[field];
    });

    const updated = await Item.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });

    if (updates.status) {
      req.io.emit('item:status', { itemId: req.params.id, status: updates.status });
    }

    res.json(updated);
  } catch (error) {
    if (error.name === 'ValidationError') {
      return res.status(400).json({ message: error.message });
    }
    res.status(500).json({ message: error.message });
  }
});

// ─── DELETE /api/items/:id ────────────────────────────────────
router.delete('/:id', protect, adminOnly, async (req, res) => {
  try {
    const item = await Item.findByIdAndDelete(req.params.id);
    if (!item) return res.status(404).json({ message: 'Item not found' });
    res.json({ message: 'Item deleted' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;

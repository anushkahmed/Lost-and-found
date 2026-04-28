// routes/announcements.js — Feature 5: Announcements & Broadcasting
const express = require('express');
const router  = express.Router();
const { Announcement, Notification } = require('../models/OtherModels');
const User    = require('../models/User');
const { protect, adminOnly } = require('../middleware/auth');

// GET /api/announcements — paginated, public
router.get('/', async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const total         = await Announcement.countDocuments();
    const announcements = await Announcement.find()
      .populate('postedBy', 'name')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit));
    res.json({ announcements, total, page: Number(page), pages: Math.ceil(total / limit) });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// POST /api/announcements — admin only
router.post('/', protect, adminOnly, async (req, res) => {
  try {
    const { title, body, priority, audience } = req.body;
    if (!title || !body) {
      return res.status(400).json({ message: 'title and body are required' });
    }

    const announcement = await Announcement.create({
      title, body, priority, audience,
      postedBy: req.user._id
    });

    // FIX: Save a notification for EVERY user so they see it when they poll
    const allUsers = await User.find({}, '_id');
    const notifDocs = allUsers.map(u => ({
      userId:  u._id,
      type:    'announcement',
      title:   `📢 ${title}`,
      message: body,
      read:    false,
    }));
    await Notification.insertMany(notifDocs);

    // Also emit socket event for real-time toast
    req.io.emit('announcement:new', {
      title,
      message: body,
      priority,
      id: announcement._id
    });

    res.status(201).json(announcement);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// PUT /api/announcements/:id — admin edit
router.put('/:id', protect, adminOnly, async (req, res) => {
  try {
    const { title, body, priority, audience } = req.body;
    const updated = await Announcement.findByIdAndUpdate(
      req.params.id,
      { title, body, priority, audience },
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(404).json({ message: 'Announcement not found' });
    res.json(updated);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// DELETE /api/announcements/:id — admin only
router.delete('/:id', protect, adminOnly, async (req, res) => {
  try {
    const deleted = await Announcement.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ message: 'Announcement not found' });
    res.json({ message: 'Deleted' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;
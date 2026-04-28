// routes/notifications.js — Feature 4: Notification Alerts
const express = require('express');
const router  = express.Router();
const { Notification } = require('../models/OtherModels');
const { protect } = require('../middleware/auth');

// GET /api/notifications — get my notifications
router.get('/', protect, async (req, res) => {
  try {
    const notifications = await Notification.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .limit(50);
    res.json(notifications);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// PUT /api/notifications/read-all — MUST stay above /:id routes
router.put('/read-all', protect, async (req, res) => {
  try {
    await Notification.updateMany({ userId: req.user._id, read: false }, { read: true });
    res.json({ message: 'All marked as read' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// FIX 12: DELETE /api/notifications/clear-all — let users clear their notifications
router.delete('/clear-all', protect, async (req, res) => {
  try {
    await Notification.deleteMany({ userId: req.user._id });
    res.json({ message: 'All notifications cleared' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// PUT /api/notifications/:id/read — mark one as read
router.put('/:id/read', protect, async (req, res) => {
  try {
    // FIX 13: Ensure user can only mark their OWN notifications as read
    const notif = await Notification.findOne({ _id: req.params.id, userId: req.user._id });
    if (!notif) return res.status(404).json({ message: 'Notification not found' });
    notif.read = true;
    await notif.save();
    res.json({ message: 'Marked as read' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// FIX 14: DELETE /api/notifications/:id — delete a single notification
router.delete('/:id', protect, async (req, res) => {
  try {
    const notif = await Notification.findOneAndDelete({ _id: req.params.id, userId: req.user._id });
    if (!notif) return res.status(404).json({ message: 'Notification not found' });
    res.json({ message: 'Deleted' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;

// TEST ONLY: POST /api/notifications/test — creates a test notification for logged-in user
router.post('/test', protect, async (req, res) => {
  try {
    const notif = await Notification.create({
      userId:  req.user._id,
      type:    'status',
      title:   '🧪 Test notification!',
      message: `This confirms notifications are working for ${req.user.name}`,
      read:    false,
    });
    res.status(201).json({ success: true, notif });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});
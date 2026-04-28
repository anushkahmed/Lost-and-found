// routes/claims.js — Part of Feature 4 (Notifications triggered here)
const express = require('express');
const router  = express.Router();
const Item    = require('../models/Item');
const User    = require('../models/User');
const { Claim, Notification } = require('../models/OtherModels');
const { protect, adminOnly } = require('../middleware/auth');

// POST /api/claims — Submit a claim
router.post('/', protect, async (req, res) => {
  try {
    const { itemId, description } = req.body;
    if (!itemId || !description) {
      return res.status(400).json({ message: 'itemId and description are required' });
    }

    const item = await Item.findById(itemId).populate('postedBy');
    if (!item) return res.status(404).json({ message: 'Item not found' });
    if (item.status !== 'found') return res.status(400).json({ message: 'Item is not available to claim' });

    // Prevent self-claim
    if (item.postedBy._id.toString() === req.user._id.toString()) {
      return res.status(400).json({ message: 'You cannot claim an item you posted' });
    }

    // Prevent duplicate claim
    const alreadyClaimed = await Claim.findOne({ itemId, claimantId: req.user._id });
    if (alreadyClaimed) {
      return res.status(400).json({ message: 'You already submitted a claim for this item' });
    }

    const claim = await Claim.create({ itemId, claimantId: req.user._id, description });

    // FIX: Notify ALL admins (not just item poster) so nothing is missed
    const admins = await User.find({ role: 'admin' }, '_id');
    const notifMsg = `${req.user.name} claimed "${item.name}": "${description}"`;

    const notifDocs = admins.map(admin => ({
      userId:  admin._id,
      type:    'claim',
      title:   `New claim on "${item.name}"`,
      message: notifMsg,
      itemId:  item._id,
      read:    false,
    }));
    await Notification.insertMany(notifDocs);

    // Emit socket to each admin room
    admins.forEach(admin => {
      req.io.to(admin._id.toString()).emit('item:claim', {
        message: `New claim on "${item.name}" by ${req.user.name}`,
        claimId: claim._id
      });
    });

    res.status(201).json(claim);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// GET /api/claims — Admin: all | User: their own
router.get('/', protect, async (req, res) => {
  try {
    const query = req.user.role === 'admin' ? {} : { claimantId: req.user._id };
    const claims = await Claim.find(query)
      .populate('itemId')
      .populate('claimantId', 'name email')
      .sort({ createdAt: -1 });
    res.json(claims);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// PUT /api/claims/:id — Approve or reject
router.put('/:id', protect, adminOnly, async (req, res) => {
  try {
    const { status } = req.body;
    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ message: 'status must be approved or rejected' });
    }

    const claim = await Claim.findByIdAndUpdate(req.params.id, { status }, { new: true })
      .populate('itemId').populate('claimantId', 'name email');

    if (!claim) return res.status(404).json({ message: 'Claim not found' });

    if (status === 'approved') {
      await Item.findByIdAndUpdate(claim.itemId._id, { status: 'returned' });

      await Notification.create({
        userId:  claim.claimantId._id,
        type:    'status',
        title:   '✅ Claim approved!',
        message: `Your claim for "${claim.itemId.name}" was approved. Please collect it.`,
        itemId:  claim.itemId._id,
        read:    false,
      });

      req.io.to(claim.claimantId._id.toString()).emit('claim:approved', {
        message: `Your claim for "${claim.itemId.name}" was approved!`
      });

    } else if (status === 'rejected') {
      await Notification.create({
        userId:  claim.claimantId._id,
        type:    'status',
        title:   '❌ Claim not approved',
        message: `Your claim for "${claim.itemId.name}" was not approved this time.`,
        itemId:  claim.itemId._id,
        read:    false,
      });

      req.io.to(claim.claimantId._id.toString()).emit('claim:rejected', {
        message: `Your claim for "${claim.itemId.name}" was not approved.`
      });
    }

    res.json(claim);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;
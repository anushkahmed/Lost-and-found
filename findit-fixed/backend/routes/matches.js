// routes/matches.js — Feature 3: Matching System
const express = require('express');
const router  = express.Router();
const Item    = require('../models/Item');
const { Match, Notification, LostReport } = require('../models/OtherModels');
const { protect, adminOnly } = require('../middleware/auth');

// ─── Matching Algorithm ───────────────────────────────────────
function calculateMatchScore(foundItem, lostReport) {
  let score = 0;

  // 1. Category match (40 points)
  if (foundItem.category === lostReport.category) score += 40;

  // 2. Colour match (25 points)
  if (foundItem.colour && lostReport.colour) {
    const f = foundItem.colour.toLowerCase();
    const l = lostReport.colour.toLowerCase();
    if (f === l) score += 25;
    else if (f.includes(l) || l.includes(f)) score += 15;
  }

  // 3. Location proximity (20 points)
  if (foundItem.foundLocation && lostReport.lostLocation) {
    const fWords = foundItem.foundLocation.toLowerCase().split(/\s+/);
    const lWords = lostReport.lostLocation.toLowerCase().split(/\s+/);
    const overlap = fWords.filter(w => lWords.includes(w) && w.length > 2);
    if (overlap.length > 0) score += Math.min(20, overlap.length * 7);
  }

  // 4. Date proximity (15 points)
  if (foundItem.date && lostReport.date) {
    const diff = Math.abs(new Date(foundItem.date) - new Date(lostReport.date));
    const days = diff / (1000 * 60 * 60 * 24);
    if (days <= 1) score += 15;
    else if (days <= 3) score += 10;
    else if (days <= 7) score += 5;
  }

  return score;
}

// ─── POST /api/matches/report-lost ── Must be BEFORE /:id routes ──
router.post('/report-lost', protect, async (req, res) => {
  try {
    const { name, category, colour, description, lostLocation, date } = req.body;
    // FIX 3: Validate required fields before creating
    if (!name || !category || !lostLocation || !date) {
      return res.status(400).json({ message: 'name, category, lostLocation and date are required' });
    }
    const report = await LostReport.create({
      name, category, colour, description, lostLocation, date,
      reportedBy: req.user._id
    });
    res.status(201).json(report);
  } catch (error) {
    if (error.name === 'ValidationError') {
      return res.status(400).json({ message: error.message });
    }
    res.status(500).json({ message: error.message });
  }
});

// ─── POST /api/matches/run ── Admin triggers matching ────────
router.post('/run', protect, adminOnly, async (req, res) => {
  try {
    const foundItems  = await Item.find({ status: 'found' });
    const lostReports = await LostReport.find({ status: 'searching' });
    const newMatches  = [];

    for (const found of foundItems) {
      for (const lost of lostReports) {
        const score = calculateMatchScore(found, lost);

        if (score >= 60) {
          const exists = await Match.findOne({ foundItem: found._id, lostReport: lost._id });
          if (!exists) {
            const match = await Match.create({ foundItem: found._id, lostReport: lost._id, score });
            newMatches.push(match);

            await Notification.create({
              userId:  lost.reportedBy,
              type:    'match',
              title:   'Possible match found!',
              message: `Your lost "${lost.name}" may have been found. Match score: ${score}%`,
              itemId:  found._id
            });

            req.io.to(lost.reportedBy.toString()).emit('match:found', {
              message: `Possible match for your "${lost.name}" — score ${score}%`,
              matchId: match._id
            });
          }
        }
      }
    }

    res.json({ message: `Matching complete. ${newMatches.length} new matches found.`, matches: newMatches });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ─── GET /api/matches ── FIX 4: Admin sees all; user sees their own ──
router.get('/', protect, async (req, res) => {
  try {
    let matches;
    if (req.user.role === 'admin') {
      matches = await Match.find()
        .populate('foundItem')
        .populate('lostReport')
        .sort({ score: -1 });
    } else {
      // Find lost reports belonging to this user, then return matches for them
      const userReports = await LostReport.find({ reportedBy: req.user._id }).select('_id');
      const reportIds   = userReports.map(r => r._id);
      matches = await Match.find({ lostReport: { $in: reportIds } })
        .populate('foundItem')
        .populate('lostReport')
        .sort({ score: -1 });
    }
    res.json(matches);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ─── GET /api/matches/my-reports ── User's own lost reports ──
router.get('/my-reports', protect, async (req, res) => {
  try {
    const reports = await LostReport.find({ reportedBy: req.user._id }).sort({ createdAt: -1 });
    res.json(reports);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ─── PUT /api/matches/:id ── Confirm or reject ───────────────
router.put('/:id', protect, adminOnly, async (req, res) => {
  try {
    const { status } = req.body;
    if (!['confirmed', 'rejected'].includes(status)) {
      return res.status(400).json({ message: 'status must be confirmed or rejected' });
    }

    const match = await Match.findByIdAndUpdate(
      req.params.id,
      { status, confirmedBy: req.user._id },
      { new: true }
    ).populate('foundItem').populate('lostReport');

    if (!match) return res.status(404).json({ message: 'Match not found' });

    if (status === 'confirmed') {
      await Item.findByIdAndUpdate(match.foundItem._id, { status: 'claimed', matchedWith: match.lostReport._id });
      await LostReport.findByIdAndUpdate(match.lostReport._id, { status: 'matched' });

      const notif = await Notification.create({
        userId:  match.lostReport.reportedBy,
        type:    'match',
        title:   'Match confirmed!',
        message: `Your lost "${match.lostReport.name}" has been matched and confirmed.`,
        itemId:  match.foundItem._id
      });

      // FIX 5: Also emit socket event on confirm so the user gets real-time alert
      req.io.to(match.lostReport.reportedBy.toString()).emit('claim:approved', {
        message: `Your match for "${match.lostReport.name}" was confirmed!`,
        notifId: notif._id
      });
    }

    res.json(match);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;

// models/Item.js
const mongoose = require('mongoose');

const itemSchema = new mongoose.Schema({
  // Basic Info
  name: {
    type: String,
    required: [true, 'Item name is required'],
    trim: true
  },
  category: {
    type: String,
    required: true,
    enum: ['Electronics', 'Clothing', 'Documents', 'Accessories', 'Keys', 'Bags', 'Other']
  },
  colour: {
    type: String,
    default: ''
  },
  brand: {
    type: String,
    default: ''
  },
  description: {
    type: String,
    default: ''
  },

  // Location & Date
  foundLocation: {
    type: String,
    required: [true, 'Found location is required']
  },
  storageLocation: {
    type: String,
    default: 'Security Office'
  },
  date: {
    type: Date,
    required: [true, 'Date found is required']
  },

  // Status
  status: {
    type: String,
    enum: ['found', 'claimed', 'returned', 'expired'],
    default: 'found'
  },

  // Images (file paths)
  images: [{ type: String }],

  // Who posted this item
  postedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },

  // Matched lost report (if any)
  matchedWith: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'LostReport',
    default: null
  }

}, { timestamps: true });

// Create text index for search
itemSchema.index({ name: 'text', description: 'text', foundLocation: 'text' });

module.exports = mongoose.model('Item', itemSchema);

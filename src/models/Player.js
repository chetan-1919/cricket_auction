import mongoose from 'mongoose';

const playerSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  phone: { type: String, trim: true, default: null },
  role: { type: String, enum: ['Batter', 'Bowler', 'All-rounder', 'Wicketkeeper', 'Unspecified'], default: 'Unspecified' },
  basePrice: { type: Number, min: 1, default: 50 },
  isActive: { type: Boolean, default: true },
  createdBy: { type: String, required: true }
}, { timestamps: true });

export default mongoose.model('Player', playerSchema);

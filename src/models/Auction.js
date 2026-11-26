
import mongoose from 'mongoose';

// TEAM SCHEMA
const teamSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  captainUid: {
    type: String,
    required: true
  },
  purse: {
    type: Number,
    required: true,
    default: 5000
  },
  initialPurse: {
    type: Number,
    required: true,
    default: 5000
  },
  squadLimit: {
    type: Number,
    required: true
  },
  playerIds: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Player'
  }]
}, { _id: true });

// AUCTION PLAYER SCHEMA
const auctionPlayerSchema = new mongoose.Schema({
  playerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Player',
    required: true
  },
  basePrice: {
    type: Number,
    required: true
  },
  status: {
    type: String,
    enum: ['queued', 'active', 'unsold', 'sold', 'shared'],
    default: 'queued'
  },
  soldToTeamId: {
    type: mongoose.Schema.Types.ObjectId,
    default: null
  },
  soldPrice: {
    type: Number,
    default: null
  },
  roundNumber: {
    type: Number,
    default: 1
  }
}, { _id: true });

// BID HISTORY SCHEMA
const bidSchema = new mongoose.Schema({
  playerEntryId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true
  },
  teamId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true
  },
  captainUid: {
    type: String,
    required: true
  },
  amount: {
    type: Number,
    required: true,
    min: 1
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
}, { _id: true });

// MAIN AUCTION SCHEMA
const auctionSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  roomCode: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  createdBy: {
    type: String,
    required: true
  },
  status: {
    type: String,
    enum: ['setup', 'live', 'paused', 'completed', 'blocked'],
    default: 'setup'
  },

  initialPurse: {
    type: Number,
    default: 5000
  },
  minBidIncrement: {
    type: Number,
    default: 20
  },
  defaultBasePrice: {
    type: Number,
    default: 50
  },

  teamCount: {
    type: Number,
    required: true,
    min: 2
  },

  teams: [teamSchema],
  players: [auctionPlayerSchema],

  // All bids are stored here
  bidHistory: [bidSchema],

  sharedPlayerIds: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Player'
  }],

  currentPlayerEntryId: {
    type: mongoose.Schema.Types.ObjectId,
    default: null
  },
  currentBid: {
    type: Number,
    default: null
  },
  highestBidTeamId: {
    type: mongoose.Schema.Types.ObjectId,
    default: null
  },

  roundNumber: {
    type: Number,
    default: 0
  }
}, { timestamps: true });

export default mongoose.model('Auction', auctionSchema);

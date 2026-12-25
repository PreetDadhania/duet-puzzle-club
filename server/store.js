import mongoose from 'mongoose';

const Room = mongoose.model('Room', new mongoose.Schema({
  code: { type: String, unique: true, required: true },
  passHash: String,
  players: [{ _id: false, name: String, token: String }],
  progress: { type: mongoose.Schema.Types.Mixed, default: {} },
}, { timestamps: true, minimize: false }));

const memory = new Map();
let useDb = false;

export async function connect(uri) {
  if (!uri) return console.warn('MONGODB_URI not set: progress is kept in memory and lost on restart.');
  await mongoose.connect(uri);
  useDb = true;
  console.log('Connected to MongoDB');
}

export async function findRoom(code) {
  if (!useDb) return memory.get(code) || null;
  return Room.findOne({ code }).lean();
}

export async function saveRoom(room) {
  if (!useDb) return void memory.set(room.code, room);
  const { code, passHash, players, progress } = room;
  await Room.updateOne({ code }, { code, passHash, players, progress }, { upsert: true });
}

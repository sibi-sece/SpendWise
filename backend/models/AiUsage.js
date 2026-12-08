import mongoose from 'mongoose'

const aiUsageSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    unique: true,
  },
  windowStartedAt: {
    type: Date,
    required: true,
  },
  requestCount: {
    type: Number,
    required: true,
  },
})

export default mongoose.model('AiUsage', aiUsageSchema)

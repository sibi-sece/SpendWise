import mongoose from 'mongoose'

const chatMessageSchema = new mongoose.Schema(
  {
    workspace: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
      index: true,
    },
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    clientMessageId: {
      type: String,
      required: true,
      maxlength: 128,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
)

chatMessageSchema.index(
  { workspace: 1, sender: 1, clientMessageId: 1 },
  { unique: true },
)
chatMessageSchema.index({ workspace: 1, createdAt: -1, _id: -1 })

export default mongoose.model('ChatMessage', chatMessageSchema)

import mongoose from 'mongoose'

const attachmentSchema = new mongoose.Schema(
  {
    secureUrl: {
      type: String,
      required: true,
      match: /^https:\/\/.+/,
    },
    publicId: {
      type: String,
      required: true,
    },
    originalFilename: {
      type: String,
      trim: true,
      maxlength: 255,
    },
  },
  { timestamps: true },
)

const taskSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    status: {
      type: String,
      enum: ['pending', 'in-progress', 'completed'],
      default: 'pending',
    },
    dueDate: {
      type: Date,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    attachments: {
      type: [attachmentSchema],
      default: [],
    },
  },
  { timestamps: true },
)

export default mongoose.model('Task', taskSchema)

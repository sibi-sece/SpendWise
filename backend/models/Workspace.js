import mongoose from 'mongoose'

const workspaceMemberSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    role: {
      type: String,
      enum: ['owner', 'member'],
      required: true,
    },
    joinedAt: {
      type: Date,
      default: Date.now,
    },
    lastReadAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false },
)

const workspaceSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    personalOwner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: undefined,
    },
    inviteCodeHash: {
      type: String,
      required: true,
      select: false,
    },
    members: {
      type: [workspaceMemberSchema],
      validate: {
        validator: (members) => members.length > 0,
        message: 'A workspace must have at least one member.',
      },
    },
  },
  { timestamps: true },
)

workspaceSchema.index({ personalOwner: 1 }, { unique: true, sparse: true })
workspaceSchema.index({ 'members.user': 1 })

export default mongoose.model('Workspace', workspaceSchema)

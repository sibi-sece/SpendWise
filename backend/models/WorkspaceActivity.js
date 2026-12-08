import mongoose from 'mongoose'

const workspaceActivitySchema = new mongoose.Schema(
  {
    workspace: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
      index: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    action: {
      type: String,
      required: true,
      enum: [
        'auth.login',
        'auth.logout',
        'expense.created',
        'expense.updated',
        'expense.deleted',
        'workspace.created',
        'workspace.member_joined',
        'workspace.member_removed',
        'workspace.member_left',
        'workspace.invite_regenerated',
      ],
    },
    description: {
      type: String,
      required: true,
      maxlength: 240,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
)

workspaceActivitySchema.index({ workspace: 1, createdAt: -1, _id: -1 })

export default mongoose.model('WorkspaceActivity', workspaceActivitySchema)

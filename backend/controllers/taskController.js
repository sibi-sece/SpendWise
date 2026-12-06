import asyncHandler from '../middleware/asyncHandler.js'
import httpError from '../middleware/httpError.js'
import { MAX_ATTACHMENTS_PER_TASK, validateImageContent } from '../middleware/uploadTaskAttachments.js'
import { deleteImages, uploadImage } from '../services/cloudinary.js'
import Task from '../models/Task.js'

const editableFields = ['title', 'description', 'status', 'dueDate']

function getTaskFields(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw httpError(400, 'Request body must be a JSON object.')
  }

  const fields = Object.fromEntries(
    editableFields
      .filter((field) => Object.hasOwn(body, field))
      .map((field) => [field, body[field]]),
  )

  if (fields.dueDate === '') {
    delete fields.dueDate
  }
  return fields
}

async function uploadFiles(files) {
  validateImageContent(files)
  const uploaded = []
  try {
    for (const file of files) {
      uploaded.push(await uploadImage(file))
    }
    return uploaded
  } catch (error) {
    if (uploaded.length > 0) {
      try {
        await deleteImages(uploaded)
      } catch (cleanupError) {
        console.error('Failed to clean up uploaded task images:', cleanupError)
        throw httpError(
          502,
          'The upload failed and temporary images could not be cleaned up.',
          true,
        )
      }
    }
    throw error
  }
}

async function saveTaskWithUploads(task, files) {
  if (files.length === 0) {
    await task.save()
    return task
  }

  if (task.attachments.length + files.length > MAX_ATTACHMENTS_PER_TASK) {
    throw httpError(
      400,
      `A task can have at most ${MAX_ATTACHMENTS_PER_TASK} image attachments.`,
    )
  }

  const uploaded = await uploadFiles(files)
  task.attachments.push(...uploaded)
  try {
    await task.save()
    return task
  } catch (error) {
    try {
      await deleteImages(uploaded)
    } catch (cleanupError) {
      console.error('Failed to clean up task images after a database error:', cleanupError)
      throw httpError(
        502,
        'The task could not be saved and uploaded images could not be cleaned up.',
        true,
      )
    }
    throw error
  }
}

export const createTask = asyncHandler(async (req, res) => {
  const fields = getTaskFields(req.body)
  const uploaded = await uploadFiles(req.files || [])
  let task
  try {
    task = await Task.create({
      ...fields,
      user: req.user.id,
      attachments: uploaded,
    })
  } catch (error) {
    if (uploaded.length > 0) {
      try {
        await deleteImages(uploaded)
      } catch (cleanupError) {
        console.error('Failed to clean up task images after a database error:', cleanupError)
        throw httpError(
          502,
          'The task could not be saved and uploaded images could not be cleaned up.',
          true,
        )
      }
    }
    throw error
  }
  res.status(201).json(task)
})

export const getTasks = asyncHandler(async (req, res) => {
  const tasks = await Task.find({ user: req.user.id }).sort({ createdAt: -1 })
  res.json(tasks)
})

export const getTaskById = asyncHandler(async (req, res) => {
  const task = await Task.findOne({ _id: req.params.id, user: req.user.id })
  if (!task) {
    throw httpError(404, 'Task not found.')
  }
  res.json(task)
})

export const updateTask = asyncHandler(async (req, res) => {
  const fields = getTaskFields(req.body)
  const files = req.files || []
  if (Object.keys(fields).length === 0 && files.length === 0) {
    throw httpError(400, 'Provide at least one task field or image attachment.')
  }

  const task = await Task.findOne({ _id: req.params.id, user: req.user.id })
  if (!task) {
    throw httpError(404, 'Task not found.')
  }
  task.set(fields)
  res.json(await saveTaskWithUploads(task, files))
})

export const uploadTaskAttachments = asyncHandler(async (req, res) => {
  const task = await Task.findOne({ _id: req.params.id, user: req.user.id })
  if (!task) {
    throw httpError(404, 'Task not found.')
  }
  if (!req.files?.length) {
    throw httpError(400, 'Select at least one image to upload.')
  }
  res.status(201).json(await saveTaskWithUploads(task, req.files))
})

export const deleteTaskAttachment = asyncHandler(async (req, res) => {
  const task = await Task.findOne({ _id: req.params.id, user: req.user.id })
  if (!task) {
    throw httpError(404, 'Task not found.')
  }

  const attachment = task.attachments.id(req.params.attachmentId)
  if (!attachment) {
    throw httpError(404, 'Attachment not found.')
  }

  await deleteImages([attachment])
  attachment.deleteOne()
  await task.save()
  res.json(task)
})

export const deleteTask = asyncHandler(async (req, res) => {
  const task = await Task.findOne({ _id: req.params.id, user: req.user.id })
  if (!task) {
    throw httpError(404, 'Task not found.')
  }
  await deleteImages(task.attachments)
  await Task.deleteOne({ _id: task._id, user: req.user.id })
  res.status(204).end()
})

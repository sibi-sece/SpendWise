import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import api from '../api/axios.js'

const MAX_FILE_SIZE = 5 * 1024 * 1024
const MAX_ATTACHMENTS = 10
const allowedTypes = new Map([
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.png', 'image/png'],
  ['.webp', 'image/webp'],
])

function getTaskError(error, fallback) {
  return error.response?.data?.message || fallback
}

export function TaskListPage() {
  const [tasks, setTasks] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    let active = true
    api
      .get('/api/tasks')
      .then(({ data }) => {
        if (active) setTasks(data)
      })
      .catch((requestError) => {
        if (active) setError(getTaskError(requestError, 'Could not load tasks.'))
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  async function removeTask(taskId) {
    if (!window.confirm('Delete this task and its attached images?')) return
    setError('')
    setSuccess('')
    try {
      await api.delete(`/api/tasks/${taskId}`)
      setTasks((current) => current.filter((task) => task._id !== taskId))
      setSuccess('Task and its attachments were deleted.')
    } catch (requestError) {
      setError(getTaskError(requestError, 'Could not delete this task.'))
    }
  }

  return (
    <section className="tasks-section">
      <div className="tasks-heading">
        <h1>Tasks</h1>
        <Link className="task-button" to="/tasks/new">Create task</Link>
      </div>
      {success && <p className="success-message" role="status">{success}</p>}
      {isLoading ? (
        <p role="status">Loading tasks...</p>
      ) : error ? (
        <p className="form-error" role="alert">{error}</p>
      ) : tasks.length === 0 ? (
        <p>No tasks yet. Create a task and add image attachments if needed.</p>
      ) : (
        <div className="task-grid">
          {tasks.map((task) => (
            <article className="task-card" key={task._id}>
              <h2><Link to={`/tasks/${task._id}`}>{task.title}</Link></h2>
              <p>{task.description || 'No description'}</p>
              <p className="task-meta">
                {task.status} · {task.attachments?.length || 0} attachment(s)
              </p>
              <div className="task-actions">
                <Link to={`/tasks/${task._id}/edit`}>Edit</Link>
                <button type="button" onClick={() => removeTask(task._id)}>Delete</button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}

export function TaskEditorPage() {
  const { taskId } = useParams()
  const navigate = useNavigate()
  const isEditing = Boolean(taskId)
  const [form, setForm] = useState({
    title: '',
    description: '',
    status: 'pending',
    dueDate: '',
  })
  const [attachments, setAttachments] = useState([])
  const [selectedFiles, setSelectedFiles] = useState([])
  const previewUrls = useRef(new Set())
  const [isLoading, setIsLoading] = useState(isEditing)
  const [isSaving, setIsSaving] = useState(false)
  const [progress, setProgress] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!isEditing) return undefined

    let active = true
    api
      .get(`/api/tasks/${taskId}`)
      .then(({ data }) => {
        if (!active) return
        setForm({
          title: data.title || '',
          description: data.description || '',
          status: data.status || 'pending',
          dueDate: data.dueDate ? data.dueDate.slice(0, 10) : '',
        })
        setAttachments(data.attachments || [])
      })
      .catch((requestError) => {
        if (active) setError(getTaskError(requestError, 'Could not load this task.'))
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [isEditing, taskId])

  useEffect(
    () => () => {
      previewUrls.current.forEach((url) => URL.revokeObjectURL(url))
      previewUrls.current.clear()
    },
    [],
  )

  function chooseFiles(event) {
    const selected = Array.from(event.target.files || [])
    event.target.value = ''
    const valid = []
    let validationMessage = ''

    for (const file of selected) {
      const extension = file.name.slice(file.name.lastIndexOf('.')).toLowerCase()
      if (allowedTypes.get(extension) !== file.type) {
        validationMessage = `${file.name}: choose a JPG, JPEG, PNG, or WEBP image.`
        continue
      }
      if (file.size > MAX_FILE_SIZE) {
        validationMessage = `${file.name}: image must be 5 MB or smaller.`
        continue
      }
      valid.push(file)
    }

    if (attachments.length + selectedFiles.length + valid.length > MAX_ATTACHMENTS) {
      setError(`A task can have at most ${MAX_ATTACHMENTS} image attachments.`)
      return
    }
    setError(validationMessage)
    const preparedFiles = valid.map((file) => {
      const previewUrl = URL.createObjectURL(file)
      previewUrls.current.add(previewUrl)
      return { file, previewUrl }
    })
    setSelectedFiles((current) => [...current, ...preparedFiles])
  }

  function removeSelectedFile(index) {
    setSelectedFiles((current) => {
      const removed = current[index]
      if (removed) {
        URL.revokeObjectURL(removed.previewUrl)
        previewUrls.current.delete(removed.previewUrl)
      }
      return current.filter((_, fileIndex) => fileIndex !== index)
    })
  }

  function updateField(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }))
  }

  async function saveTask(event) {
    event.preventDefault()
    setError('')
    setIsSaving(true)
    setProgress(0)

    const body = new FormData()
    body.append('title', form.title.trim())
    body.append('description', form.description)
    body.append('status', form.status)
    if (form.dueDate) body.append('dueDate', form.dueDate)
    selectedFiles.forEach(({ file }) => body.append('attachments', file))

    try {
      const config = {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 120000,
        onUploadProgress(eventProgress) {
          if (eventProgress.total) {
            setProgress(Math.round((eventProgress.loaded * 100) / eventProgress.total))
          }
        },
      }
      const { data } = isEditing
        ? await api.patch(`/api/tasks/${taskId}`, body, config)
        : await api.post('/api/tasks', body, config)
      navigate(`/tasks/${data._id}`, {
        replace: true,
        state: { successMessage: isEditing ? 'Task updated successfully.' : 'Task created successfully.' },
      })
    } catch (requestError) {
      setError(getTaskError(requestError, 'Could not save this task.'))
    } finally {
      setIsSaving(false)
      setProgress(null)
    }
  }

  if (isLoading) return <p role="status">Loading task...</p>

  return (
    <section className="tasks-section">
      <h1>{isEditing ? 'Edit task' : 'Create task'}</h1>
      {error && <p className="form-error" role="alert">{error}</p>}
      <form className="task-form" onSubmit={saveTask}>
        <label htmlFor="task-title">Title</label>
        <input
          id="task-title"
          name="title"
          maxLength={200}
          onChange={updateField}
          required
          value={form.title}
        />

        <label htmlFor="task-description">Description</label>
        <textarea
          id="task-description"
          name="description"
          onChange={updateField}
          rows={4}
          value={form.description}
        />

        <label htmlFor="task-status">Status</label>
        <select id="task-status" name="status" onChange={updateField} value={form.status}>
          <option value="pending">Pending</option>
          <option value="in-progress">In progress</option>
          <option value="completed">Completed</option>
        </select>

        <label htmlFor="task-due-date">Due date</label>
        <input
          id="task-due-date"
          name="dueDate"
          onChange={updateField}
          type="date"
          value={form.dueDate}
        />

        <label htmlFor="task-attachments">Image attachments</label>
        <input
          id="task-attachments"
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          multiple
          onChange={chooseFiles}
          type="file"
        />
        <p className="task-help">JPG, JPEG, PNG, or WEBP. Maximum 5 MB per image; up to 10 per task.</p>

        {attachments.length > 0 && (
          <div className="attachment-grid" aria-label="Existing attachments">
            {attachments.map((attachment) => (
              <figure key={attachment._id}>
                <img src={attachment.secureUrl} alt={attachment.originalFilename || 'Task attachment'} />
                <figcaption>{attachment.originalFilename || 'Existing image'}</figcaption>
              </figure>
            ))}
          </div>
        )}

        {selectedFiles.length > 0 && (
          <div className="attachment-grid" aria-label="Selected image previews">
            {selectedFiles.map((selection, index) => (
              <figure key={`${selection.file.name}-${selection.file.lastModified}-${index}`}>
                <img src={selection.previewUrl} alt={`Selected image ${index + 1}`} />
                <figcaption>
                  {selection.file.name}
                  <button type="button" onClick={() => removeSelectedFile(index)}>Remove</button>
                </figcaption>
              </figure>
            ))}
          </div>
        )}

        {isSaving && progress !== null && (
          <div className="upload-progress">
            <label htmlFor="upload-progress">Uploading: {progress}%</label>
            <progress id="upload-progress" max="100" value={progress} />
          </div>
        )}
        <div className="task-actions">
          <button disabled={isSaving} type="submit">
            {isSaving ? 'Saving...' : isEditing ? 'Save changes' : 'Create task'}
          </button>
          <Link to={isEditing ? `/tasks/${taskId}` : '/tasks'}>Cancel</Link>
        </div>
      </form>
    </section>
  )
}

export function TaskDetailsPage() {
  const { taskId } = useParams()
  const location = useLocation()
  const [task, setTask] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(location.state?.successMessage || '')

  useEffect(() => {
    let active = true
    api
      .get(`/api/tasks/${taskId}`)
      .then(({ data }) => {
        if (active) setTask(data)
      })
      .catch((requestError) => {
        if (active) setError(getTaskError(requestError, 'Could not load this task.'))
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [taskId])

  async function removeAttachment(attachmentId) {
    setError('')
    setSuccess('')
    try {
      const { data } = await api.delete(
        `/api/tasks/${taskId}/attachments/${attachmentId}`,
      )
      setTask(data)
      setSuccess('Image attachment removed.')
    } catch (requestError) {
      setError(getTaskError(requestError, 'Could not remove this image.'))
    }
  }

  if (isLoading) return <p role="status">Loading task...</p>
  if (!task) {
    return (
      <section className="tasks-section">
        <p className="form-error" role="alert">{error || 'Task not found.'}</p>
        <Link to="/tasks">Back to tasks</Link>
      </section>
    )
  }

  return (
    <section className="tasks-section task-details">
      <div className="tasks-heading">
        <h1>{task.title}</h1>
        <Link className="task-button" to={`/tasks/${taskId}/edit`}>Edit task</Link>
      </div>
      {success && <p className="success-message" role="status">{success}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <p>{task.description || 'No description'}</p>
      <p className="task-meta">Status: {task.status}</p>
      {task.dueDate && (
        <p className="task-meta">Due: {new Date(task.dueDate).toLocaleDateString()}</p>
      )}
      <h2>Attachments</h2>
      {(task.attachments || []).length === 0 ? (
        <p>No image attachments.</p>
      ) : (
        <div className="attachment-grid">
          {task.attachments.map((attachment) => (
            <figure key={attachment._id}>
              <a href={attachment.secureUrl} target="_blank" rel="noreferrer">
                <img src={attachment.secureUrl} alt={attachment.originalFilename || 'Task attachment'} />
              </a>
              <figcaption>
                {attachment.originalFilename || 'Image attachment'}
                <button
                  type="button"
                  onClick={() => removeAttachment(attachment._id)}
                >
                  Remove
                </button>
              </figcaption>
            </figure>
          ))}
        </div>
      )}
      <Link to="/tasks">Back to tasks</Link>
    </section>
  )
}

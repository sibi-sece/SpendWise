import { useCallback, useEffect, useRef, useState } from 'react'
import api from '../api/axios.js'
import { getSocket } from '../api/socket.js'

function getErrorMessage(error, fallback) {
  return error.response?.data?.message || fallback
}

function formatTime(value) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

function WorkspaceActivity({
  user,
  workspaces: initialWorkspaces,
  onWorkspacesChange,
  unreadCounts,
}) {
  const [workspaces, setWorkspaces] = useState(initialWorkspaces)
  const [workspaceId, setWorkspaceId] = useState('')
  const [activities, setActivities] = useState([])
  const [messages, setMessages] = useState([])
  const [members, setMembers] = useState([])
  const [activityCursor, setActivityCursor] = useState(null)
  const [messageCursor, setMessageCursor] = useState(null)
  const [hasMoreActivities, setHasMoreActivities] = useState(false)
  const [hasMoreMessages, setHasMoreMessages] = useState(false)
  const [loadingWorkspaces, setLoadingWorkspaces] = useState(true)
  const [loadedWorkspaceId, setLoadedWorkspaceId] = useState('')
  const [activityLoadingMore, setActivityLoadingMore] = useState(false)
  const [messageLoadingMore, setMessageLoadingMore] = useState(false)
  const [connection, setConnection] = useState('connecting')
  const [error, setError] = useState('')
  const [workspaceName, setWorkspaceName] = useState('')
  const [inviteToJoin, setInviteToJoin] = useState('')
  const [inviteCode, setInviteCode] = useState('')
  const [messageText, setMessageText] = useState('')
  const [sending, setSending] = useState(false)
  const [busy, setBusy] = useState(false)
  const messageEndRef = useRef(null)
  const pendingMessageRef = useRef(null)

  const updateWorkspaces = useCallback((items, preferredId) => {
    setWorkspaces(items)
    onWorkspacesChange(items)
    setWorkspaceId((current) => {
      if (preferredId && items.some((item) => item.id === preferredId)) {
        return preferredId
      }
      if (current && items.some((item) => item.id === current)) return current
      return items[0]?.id || ''
    })
  }, [onWorkspacesChange])

  const refreshWorkspaces = useCallback(async (preferredId) => {
    const { data } = await api.get('/api/workspaces')
    updateWorkspaces(data.workspaces, preferredId)
    return data.workspaces
  }, [updateWorkspaces])

  useEffect(() => {
    let active = true
    api.get('/api/workspaces')
      .then(({ data }) => {
        if (active) updateWorkspaces(data.workspaces)
      })
      .catch((requestError) => {
        if (active) setError(getErrorMessage(requestError, 'Could not load workspaces.'))
      })
      .finally(() => {
        if (active) setLoadingWorkspaces(false)
      })
    return () => {
      active = false
    }
  }, [user.id, updateWorkspaces])

  useEffect(() => {
    const socket = getSocket()
    const setConnected = () => setConnection('connected')
    const setDisconnected = () => setConnection('reconnecting')
    const onConnectError = () => setConnection('reconnecting')
    socket.on('connect', setConnected)
    socket.on('disconnect', setDisconnected)
    socket.on('connect_error', onConnectError)
    if (socket.connected) Promise.resolve().then(setConnected)
    if (!socket.connected) socket.connect()

    return () => {
      socket.off('connect', setConnected)
      socket.off('disconnect', setDisconnected)
      socket.off('connect_error', onConnectError)
    }
  }, [])

  useEffect(() => {
    if (!workspaceId) return undefined

    let active = true
    Promise.all([
      api.get(`/api/workspaces/${workspaceId}/activities`),
      api.get(`/api/workspaces/${workspaceId}/messages`),
      api.get(`/api/workspaces/${workspaceId}/members`),
    ])
      .then(async ([activityResponse, messageResponse, membersResponse]) => {
        if (!active) return
        setActivities(activityResponse.data.activities)
        setActivityCursor(activityResponse.data.nextCursor)
        setHasMoreActivities(activityResponse.data.hasMore)
        setMessages(messageResponse.data.messages)
        setMessageCursor(messageResponse.data.nextCursor)
        setHasMoreMessages(messageResponse.data.hasMore)
        setMembers(membersResponse.data.members)
        setLoadedWorkspaceId(workspaceId)
        setError('')
        try {
          await api.patch(`/api/workspaces/${workspaceId}/messages/read`)
          await refreshWorkspaces(workspaceId)
        } catch (requestError) {
          if (active) {
            setError(getErrorMessage(requestError, 'Could not update message read status.'))
          }
        }
      })
      .catch((requestError) => {
        if (active) {
          setActivities([])
          setMessages([])
          setMembers([])
          setActivityCursor(null)
          setMessageCursor(null)
          setHasMoreActivities(false)
          setHasMoreMessages(false)
          setLoadedWorkspaceId(workspaceId)
          setError(getErrorMessage(requestError, 'Could not load workspace activity.'))
        }
      })

    return () => {
      active = false
    }
  }, [workspaceId, refreshWorkspaces])

  useEffect(() => {
    if (!workspaceId) return undefined
    const socket = getSocket()
    const joinWorkspace = () => {
      socket.emit('workspace:join', { workspaceId }, (result) => {
        if (!result?.ok) {
          setError(result?.error || 'Could not join this workspace.')
        }
      })
    }
    const onActivity = (activity) => {
      if (activity.workspaceId !== workspaceId) return
      setActivities((current) => [
        activity,
        ...current.filter((item) => item.id !== activity.id),
      ])
    }
    const onMessage = (message) => {
      if (message.workspaceId !== workspaceId) return
      setMessages((current) => {
        if (current.some((item) => item.id === message.id)) return current
        return [...current, message]
      })
      api.patch(`/api/workspaces/${workspaceId}/messages/read`)
        .catch((requestError) => {
          setError(getErrorMessage(requestError, 'Could not update message read status.'))
        })
    }
    const onMembershipRemoved = ({ workspaceId: removedWorkspaceId }) => {
      if (removedWorkspaceId !== workspaceId) return
      refreshWorkspaces().catch((requestError) => {
        setError(getErrorMessage(requestError, 'Workspace access has changed.'))
      })
    }

    socket.on('connect', joinWorkspace)
    socket.on('activity:new', onActivity)
    socket.on('chat:message', onMessage)
    socket.on('workspace:membership_removed', onMembershipRemoved)
    if (socket.connected) joinWorkspace()
    return () => {
      socket.off('connect', joinWorkspace)
      socket.off('activity:new', onActivity)
      socket.off('chat:message', onMessage)
      socket.off('workspace:membership_removed', onMembershipRemoved)
    }
  }, [workspaceId, refreshWorkspaces])

  useEffect(() => {
    messageEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages])

  async function createWorkspace(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { data } = await api.post('/api/workspaces', { name: workspaceName })
      setInviteCode(data.inviteCode)
      setWorkspaceName('')
      await refreshWorkspaces(data.workspace.id)
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Could not create workspace.'))
    } finally {
      setBusy(false)
    }
  }

  async function joinWorkspace(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { data } = await api.post('/api/workspaces/join', {
        inviteCode: inviteToJoin.trim(),
      })
      setInviteCode('')
      setInviteToJoin('')
      await refreshWorkspaces(data.workspace.id)
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Could not join workspace.'))
    } finally {
      setBusy(false)
    }
  }

  async function generateInvite() {
    setBusy(true)
    setError('')
    try {
      const { data } = await api.post(`/api/workspaces/${workspaceId}/invite`)
      setInviteCode(data.inviteCode)
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Could not generate an invite code.'))
    } finally {
      setBusy(false)
    }
  }

  async function removeMember(memberId) {
    setBusy(true)
    setError('')
    try {
      await api.delete(`/api/workspaces/${workspaceId}/members/${memberId}`)
      const { data } = await api.get(`/api/workspaces/${workspaceId}/members`)
      setMembers(data.members)
      await refreshWorkspaces(workspaceId)
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Could not remove workspace member.'))
    } finally {
      setBusy(false)
    }
  }

  async function leaveWorkspace() {
    setBusy(true)
    setError('')
    try {
      await api.delete(`/api/workspaces/${workspaceId}/membership`)
      setInviteCode('')
      await refreshWorkspaces()
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Could not leave workspace.'))
    } finally {
      setBusy(false)
    }
  }

  async function loadOlderActivities() {
    if (!activityCursor) return
    setActivityLoadingMore(true)
    try {
      const { data } = await api.get(
        `/api/workspaces/${workspaceId}/activities`,
        { params: { cursor: activityCursor } },
      )
      setActivities((current) => [
        ...current,
        ...data.activities.filter((item) => !current.some((entry) => entry.id === item.id)),
      ])
      setActivityCursor(data.nextCursor)
      setHasMoreActivities(data.hasMore)
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Could not load older activity.'))
    } finally {
      setActivityLoadingMore(false)
    }
  }

  async function loadOlderMessages() {
    if (!messageCursor) return
    setMessageLoadingMore(true)
    try {
      const { data } = await api.get(
        `/api/workspaces/${workspaceId}/messages`,
        { params: { cursor: messageCursor } },
      )
      setMessages((current) => [
        ...data.messages.filter((item) => !current.some((entry) => entry.id === item.id)),
        ...current,
      ])
      setMessageCursor(data.nextCursor)
      setHasMoreMessages(data.hasMore)
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Could not load older messages.'))
    } finally {
      setMessageLoadingMore(false)
    }
  }

  function sendMessage(event) {
    event.preventDefault()
    const message = messageText.trim()
    if (!message || sending || connection !== 'connected') return
    if (!pendingMessageRef.current || pendingMessageRef.current.message !== message) {
      pendingMessageRef.current = { id: crypto.randomUUID(), message }
    }
    setSending(true)
    setError('')
    getSocket().timeout(10000).emit(
      'chat:send',
      {
        workspaceId,
        message,
        clientMessageId: pendingMessageRef.current.id,
      },
      (timeoutError, result) => {
        setSending(false)
        if (timeoutError || !result?.ok) {
          setError(result?.error || 'Message was not confirmed. Retry safely.')
          return
        }
        pendingMessageRef.current = null
        setMessageText('')
        setMessages((current) => current.some((item) => item.id === result.message.id)
          ? current
          : [...current, result.message])
      },
    )
  }

  const selectedWorkspace = workspaces.find((item) => item.id === workspaceId)
  const loadingContent = Boolean(workspaceId) && loadedWorkspaceId !== workspaceId
  const unreadCount = selectedWorkspace
    ? unreadCounts[selectedWorkspace.id] ?? selectedWorkspace.unreadCount
    : 0

  return (
    <section className="workspace-page">
      <header className="workspace-heading">
        <div>
          <p className="eyebrow">Team collaboration</p>
          <h1>Workspace activity</h1>
          <p>Shared updates and messages. Expense details stay private to each account.</p>
        </div>
        <span className={`connection-status connection-${connection}`} role="status">
          <span aria-hidden="true" />
          {connection === 'connected' ? 'Live' : connection === 'connecting' ? 'Connecting' : 'Reconnecting'}
        </span>
      </header>

      {error && <p className="form-error" role="alert">{error}</p>}

      <div className="workspace-tools">
        <form className="workspace-inline-form" onSubmit={createWorkspace}>
          <label htmlFor="new-workspace-name">Create a workspace</label>
          <div>
            <input
              id="new-workspace-name"
              maxLength={80}
              minLength={2}
              onChange={(event) => setWorkspaceName(event.target.value)}
              placeholder="Workspace name"
              required
              value={workspaceName}
            />
            <button disabled={busy} type="submit">Create</button>
          </div>
        </form>
        <form className="workspace-inline-form" onSubmit={joinWorkspace}>
          <label htmlFor="workspace-invite">Join with an invite code</label>
          <div>
            <input
              id="workspace-invite"
              maxLength={32}
              onChange={(event) => setInviteToJoin(event.target.value)}
              placeholder="Paste invite code"
              required
              value={inviteToJoin}
            />
            <button disabled={busy} type="submit">Join</button>
          </div>
        </form>
      </div>

      {loadingWorkspaces ? (
        <p role="status">Loading workspaces...</p>
      ) : workspaces.length === 0 ? (
        <p className="workspace-empty">Create a workspace or join one using an invite code.</p>
      ) : !selectedWorkspace ? (
        <p className="workspace-empty">Select a workspace to view its activity and chat.</p>
      ) : (
        <>
          <div className="workspace-toolbar">
            <label htmlFor="workspace-picker">Workspace</label>
            <select
              id="workspace-picker"
              onChange={(event) => {
                setInviteCode('')
                setWorkspaceId(event.target.value)
              }}
              value={workspaceId}
            >
              {workspaces.map((workspace) => (
                <option key={workspace.id} value={workspace.id}>
                  {workspace.name}
                  {unreadCounts[workspace.id] ?? workspace.unreadCount
                    ? ` (${unreadCounts[workspace.id] ?? workspace.unreadCount} unread)`
                    : ''}
                </option>
              ))}
            </select>
            <span className="workspace-member-count">
              {selectedWorkspace?.memberCount} members
            </span>
          </div>

          {selectedWorkspace?.role === 'owner' && (
            <div className="workspace-invite-panel">
              <button disabled={busy} onClick={generateInvite} type="button">
                Generate invite code
              </button>
              {inviteCode && (
                <code aria-label="Workspace invite code">{inviteCode}</code>
              )}
            </div>
          )}

          <div className="workspace-content-grid">
            <section aria-labelledby="activity-title" className="workspace-panel activity-panel">
              <header className="workspace-panel-heading">
                <div>
                  <h2 id="activity-title">Activity</h2>
                  <p>Latest workspace updates first</p>
                </div>
              </header>
              {loadingContent ? (
                <p role="status">Loading activity...</p>
              ) : activities.length === 0 ? (
                <p className="workspace-empty">No activity yet. Updates will appear here.</p>
              ) : (
                <ol className="activity-list">
                  {activities.map((activity) => (
                    <li key={activity.id}>
                      <span className="activity-avatar" aria-hidden="true">
                        {activity.user.name.slice(0, 1).toUpperCase()}
                      </span>
                      <div>
                        <p><strong>{activity.user.name}</strong> {activity.description}</p>
                        <time dateTime={activity.createdAt}>{formatTime(activity.createdAt)}</time>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
              {!loadingContent && hasMoreActivities && (
                <button
                  className="workspace-secondary-button"
                  disabled={activityLoadingMore}
                  onClick={loadOlderActivities}
                  type="button"
                >
                  {activityLoadingMore ? 'Loading...' : 'Load older activity'}
                </button>
              )}
            </section>

            <section aria-labelledby="chat-title" className="workspace-panel chat-panel">
              <header className="workspace-panel-heading">
                <div>
                  <h2 id="chat-title">Workspace chat</h2>
                  <p>{unreadCount ? `${unreadCount} unread messages` : 'All caught up'}</p>
                </div>
                {unreadCount > 0 && (
                  <span className="workspace-unread-pill" aria-label={`${unreadCount} unread messages`}>
                    {unreadCount}
                  </span>
                )}
              </header>
              <div aria-live="polite" className="chat-message-list" role="log">
                {!loadingContent && hasMoreMessages && (
                  <button
                    className="workspace-secondary-button"
                    disabled={messageLoadingMore}
                    onClick={loadOlderMessages}
                    type="button"
                  >
                    {messageLoadingMore ? 'Loading...' : 'Load older messages'}
                  </button>
                )}
                {loadingContent ? (
                  <p role="status">Loading messages...</p>
                ) : messages.length === 0 ? (
                  <p className="workspace-empty">No messages yet. Start the conversation.</p>
                ) : messages.map((message) => (
                  <article
                    className={message.sender.id === user.id ? 'chat-message chat-message-own' : 'chat-message'}
                    key={message.id}
                  >
                    <p className="chat-message-author">{message.sender.name}</p>
                    <p className="chat-message-body">{message.message}</p>
                    <time dateTime={message.createdAt}>{formatTime(message.createdAt)}</time>
                  </article>
                ))}
                <div ref={messageEndRef} />
              </div>
              <form className="chat-compose-form" onSubmit={sendMessage}>
                <label className="visually-hidden" htmlFor="workspace-message">Message</label>
                <textarea
                  id="workspace-message"
                  maxLength={2000}
                  onChange={(event) => setMessageText(event.target.value)}
                  placeholder="Write a message..."
                  required
                  rows={2}
                  value={messageText}
                />
                <button
                  disabled={!messageText.trim() || sending || connection !== 'connected'}
                  type="submit"
                >
                  {sending ? 'Sending...' : 'Send'}
                </button>
              </form>
            </section>
          </div>

          <section aria-labelledby="members-title" className="workspace-panel workspace-members">
            <header className="workspace-panel-heading">
              <div>
                <h2 id="members-title">Members</h2>
                <p>Workspace access is limited to these members</p>
              </div>
              {selectedWorkspace?.role === 'member' && (
                <button
                  className="workspace-secondary-button"
                  disabled={busy}
                  onClick={leaveWorkspace}
                  type="button"
                >
                  Leave workspace
                </button>
              )}
            </header>
            <ul>
              {members.map((member) => (
                <li key={member.id}>
                  <span>{member.name}</span>
                  <span className="workspace-member-role">{member.role}</span>
                  {selectedWorkspace?.role === 'owner' && member.role !== 'owner' && (
                    <button
                      className="workspace-remove-button"
                      disabled={busy}
                      onClick={() => removeMember(member.id)}
                      type="button"
                    >
                      Remove
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </section>
  )
}

export default WorkspaceActivity

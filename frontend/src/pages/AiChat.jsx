import { useEffect, useRef, useState } from 'react'
import api from '../api/axios.js'

const suggestedPrompts = [
  'Help me understand how to build a monthly budget.',
  'Explain a financial term in simple language.',
  'Give me a checklist for planning a savings goal.',
]

function getRequestMessages(history, latestMessage) {
  const messages = [...history, latestMessage]
  const characterCount = () =>
    messages.reduce((total, message) => total + message.content.length, 0)

  while (messages.length > 21 || characterCount() > 20000) {
    messages.splice(0, 2)
  }
  return messages
}

export default function AiChat() {
  const [messages, setMessages] = useState([])
  const [draft, setDraft] = useState('')
  const [isSending, setIsSending] = useState(false)
  const [error, setError] = useState('')
  const transcriptEndRef = useRef(null)

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isSending])

  async function sendMessage(event) {
    event.preventDefault()
    const content = draft.trim()
    if (!content || isSending) return

    const userMessage = { role: 'user', content }
    const requestMessages = getRequestMessages(messages, userMessage)
    setMessages((current) => [...current, userMessage])
    setDraft('')
    setError('')
    setIsSending(true)
    try {
      const { data } = await api.post('/api/ai/chat', {
        messages: requestMessages,
      })
      setMessages((current) => [...current, { role: 'assistant', content: data.reply }])
    } catch (requestError) {
      setError(
        requestError.response?.data?.message || 'Could not send your message. Please try again.',
      )
      setMessages((current) => current.slice(0, -1))
      setDraft(content)
    } finally {
      setIsSending(false)
    }
  }

  function startNewChat() {
    if (isSending) return
    setMessages([])
    setDraft('')
    setError('')
  }

  function handleComposerKeyDown(event) {
    if (
      event.key === 'Enter' &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault()
      event.currentTarget.form?.requestSubmit()
    }
  }

  return (
    <section className="ai-chat">
      <header className="ai-chat-header">
        <p className="eyebrow">SpendWise AI</p>
        <div className="ai-chat-title">
          <div>
            <h1>AI Chat</h1>
            <p>Ask a question and continue the conversation with Google Gemini.</p>
          </div>
          <button
            type="button"
            className="ai-chat-new-button"
            onClick={startNewChat}
            disabled={isSending || messages.length === 0}
          >
            New chat
          </button>
        </div>
      </header>
      <div className="ai-chat-transcript" role="log" aria-label="Chat messages" aria-live="polite">
        {messages.length === 0 ? (
          <div className="ai-chat-empty">
            <h2>What would you like help with?</h2>
            <p>Start a general conversation or try a suggestion.</p>
            <div className="ai-chat-suggestions">
              {suggestedPrompts.map((prompt) => (
                <button
                  type="button"
                  key={prompt}
                  onClick={() => setDraft(prompt)}
                  disabled={isSending}
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : messages.map((message, index) => (
          <article
            className={`ai-chat-message ai-chat-message-${message.role}`}
            key={`${message.role}-${index}`}
          >
            <span>{message.role === 'user' ? 'You' : 'Gemini'}</span>
            <p>{message.content}</p>
          </article>
        ))}
        {isSending && <p className="ai-chat-thinking" role="status">Gemini is thinking...</p>}
        <div ref={transcriptEndRef} />
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <form className="ai-chat-composer" onSubmit={sendMessage}>
        <label className="visually-hidden" htmlFor="ai-chat-message">Your message</label>
        <textarea
          id="ai-chat-message"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={handleComposerKeyDown}
          maxLength={4000}
          rows={2}
          placeholder="Message SpendWise AI..."
          disabled={isSending}
          required
        />
        <button type="submit" disabled={isSending || !draft.trim()}>
          {isSending ? 'Sending...' : 'Send'}
        </button>
        <span className="ai-chat-hint">Enter to send; Shift+Enter for a new line</span>
      </form>
    </section>
  )
}

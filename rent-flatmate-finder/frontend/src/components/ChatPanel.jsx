import { useEffect, useRef, useState } from 'react';
import api from '../api';
import { getSocket } from '../socket';
import { useAuth } from '../AuthContext';

export default function ChatPanel() {
  const { user } = useAuth();
  const [threads, setThreads] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const bottomRef = useRef(null);

  useEffect(() => {
    api.get('/api/chat/threads').then(({ data }) => {
      setThreads(data);
      if (data.length && !activeId) setActiveId(data[0].interest_id);
    });
  }, []);

  useEffect(() => {
    if (!activeId) return;
    const socket = getSocket();

    api.get(`/api/chat/threads/${activeId}/messages`).then(({ data }) => setMessages(data));

    socket.emit('chat:join', { interestId: activeId }, (ack) => {
      if (ack?.error) console.error(ack.error);
    });

    const handler = (msg) => {
      if (msg.interest_id === activeId) {
        setMessages((prev) => [...prev, msg]);
      }
    };
    socket.on('chat:message', handler);
    return () => socket.off('chat:message', handler);
  }, [activeId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const send = () => {
    if (!draft.trim() || !activeId) return;
    const socket = getSocket();
    socket.emit('chat:message', { interestId: activeId, body: draft }, (ack) => {
      if (ack?.error) console.error(ack.error);
    });
    setDraft('');
  };

  const activeThread = threads.find((t) => t.interest_id === activeId);

  return (
    <div className="chat-shell">
      <div className="chat-thread-list">
        {threads.length === 0 && (
          <p style={{ fontSize: 13, color: 'var(--text-muted)', padding: 8 }}>
            Chats unlock once an interest request is accepted.
          </p>
        )}
        {threads.map((t) => {
          const otherName = user.role === 'tenant' ? t.owner_name : t.tenant_name;
          return (
            <div
              key={t.interest_id}
              className={`chat-thread-item ${t.interest_id === activeId ? 'active' : ''}`}
              onClick={() => setActiveId(t.interest_id)}
            >
              <div>{otherName}</div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                {t.location} &middot; ₹{t.rent}
              </div>
            </div>
          );
        })}
      </div>
      <div className="chat-panel">
        {activeThread ? (
          <>
            <div className="row-between" style={{ marginBottom: 8 }}>
              <strong>
                {user.role === 'tenant' ? activeThread.owner_name : activeThread.tenant_name}
              </strong>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{activeThread.location}</span>
            </div>
            <div className="chat-messages">
              {messages.map((m) => (
                <div key={m.id} className={`chat-bubble ${m.sender_id === user.id ? 'mine' : 'theirs'}`}>
                  {m.body}
                </div>
              ))}
              <div ref={bottomRef} />
            </div>
            <div className="chat-input-row">
              <input
                placeholder="Type a message..."
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && send()}
              />
              <button className="btn btn-primary" onClick={send}>
                Send
              </button>
            </div>
          </>
        ) : (
          <div className="empty-state">Select a conversation to start chatting.</div>
        )}
      </div>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { io, Socket } from 'socket.io-client';
import { conversationsApi } from '../lib/connectionsApi';
import { useAuthStore } from '../store/authStore';

interface Message {
  id: string;
  senderId: string;
  body: string;
  createdAt: string;
}

export default function ChatPage() {
  const { connectionId } = useParams<{ connectionId: string }>();
  const [messages, setMessages] = useState<Message[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [otherName, setOtherName] = useState('Chat');
  const [body, setBody] = useState('');
  const [loading, setLoading] = useState(true);
  const socketRef = useRef<Socket | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  // Read userId from store (populated on login) and fall back to sessionStorage for page refreshes
  const storeUserId = useAuthStore((s) => s.userId);
  const myId = storeUserId ?? sessionStorage.getItem('userId') ?? '';
  const navigate = useNavigate();

  useEffect(() => {
    if (!connectionId) return;

    conversationsApi.list().then(({ data }) => {
      const convo = data.data.find(
        (c: { conversationId: string; connection: { id?: string; sender?: { profile?: { displayName?: string } }; recipient?: { profile?: { displayName?: string } }; senderId?: string; recipientId?: string } }) =>
          c.connection.id === connectionId,
      );
      if (!convo) return navigate('/connections');
      const cId = convo.conversationId;
      setConversationId(cId);

      // Derive the other person's display name
      const conn = convo.connection;
      const otherIsRecipient = conn.senderId !== myId;
      const derivedName = otherIsRecipient
        ? conn.recipient?.profile?.displayName
        : conn.sender?.profile?.displayName;
      if (derivedName) setOtherName(derivedName);

      conversationsApi.getMessages(cId).then(({ data: d }) => {
        // Messages are returned oldest-first from the server (asc order)
        setMessages(d.data.messages as Message[]);
        setLoading(false);
        setTimeout(() => bottomRef.current?.scrollIntoView(), 50);
      });

      const accessToken = sessionStorage.getItem('accessToken');
      const socket = io('/', { auth: { token: accessToken } });
      socketRef.current = socket;

      socket.on('connect', () => socket.emit('join:conversation', cId));
      socket.on('message:new', (msg: Message) => {
        setMessages((prev) => [...prev, msg]);
        setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
      });
    });

    return () => { socketRef.current?.disconnect(); };
  }, [connectionId]);

  async function sendMessage() {
    if (!body.trim() || !conversationId) return;
    const socket = socketRef.current;
    if (socket?.connected) {
      socket.emit('message:send', { conversationId, body });
    } else {
      await conversationsApi.sendMessage(conversationId, body);
    }
    setBody('');
  }

  function formatTime(iso: string) {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  return (
    <div className="h-screen flex flex-col" style={{ background: 'var(--bg)' }}>
      {/* Header */}
      <div className="bg-white border-b flex items-center gap-3 px-4 py-3" style={{ borderColor: 'var(--border)' }}>
        <button
          onClick={() => navigate('/connections')}
          className="w-8 h-8 rounded-lg flex items-center justify-center transition-colors"
          style={{ color: 'var(--text-muted)' }}
          onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg)')}
          onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
            <path d="M19 12H5M5 12l7 7M5 12l7-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </button>
        <div
          className="w-9 h-9 rounded-xl flex items-center justify-center font-semibold text-sm shrink-0"
          style={{ background: 'var(--brand-light)', color: 'var(--brand)' }}
        >
          {otherName.charAt(0).toUpperCase()}
        </div>
        <div>
          <p className="font-semibold text-sm" style={{ color: 'var(--text)' }}>{otherName}</p>
          <p className="text-xs" style={{ color: 'var(--text-faint)' }}>Connected</p>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-5 space-y-3">
        {loading && (
          <div className="flex justify-center py-8">
            <svg className="animate-spin" width="20" height="20" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="10" stroke="#6C63FF" strokeWidth="3" strokeDasharray="30 70" opacity="0.3"/>
              <path d="M12 2a10 10 0 0110 10" stroke="#6C63FF" strokeWidth="3" strokeLinecap="round"/>
            </svg>
          </div>
        )}
        {messages.map((m) => {
          const isMine = m.senderId === myId;
          return (
            <div key={m.id} className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
              <div
                className="max-w-[72%] px-4 py-2.5 rounded-2xl text-sm"
                style={isMine
                  ? { background: 'var(--brand)', color: '#fff', borderBottomRightRadius: '6px' }
                  : { background: '#fff', color: 'var(--text)', border: '1px solid var(--border)', borderBottomLeftRadius: '6px' }
                }
              >
                <p className="leading-relaxed">{m.body}</p>
                <p
                  className="text-xs mt-1"
                  style={{ color: isMine ? 'rgba(255,255,255,0.6)' : 'var(--text-faint)', textAlign: 'right' }}
                >
                  {formatTime(m.createdAt)}
                </p>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {/* Input bar */}
      <div className="bg-white border-t px-4 py-3" style={{ borderColor: 'var(--border)' }}>
        <div className="flex gap-2 items-end max-w-2xl mx-auto">
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); } }}
            placeholder="Write a message…"
            maxLength={2000}
            rows={1}
            className="input flex-1 resize-none"
            style={{ minHeight: '44px', maxHeight: '120px' }}
          />
          <button
            onClick={sendMessage}
            disabled={!body.trim()}
            className="w-11 h-11 rounded-xl flex items-center justify-center transition-all shrink-0 disabled:opacity-40"
            style={{ background: 'var(--brand)' }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
              <path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}

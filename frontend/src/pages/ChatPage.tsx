import { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { io, Socket } from 'socket.io-client';
import { conversationsApi } from '../lib/connectionsApi';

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
  const [body, setBody] = useState('');
  const [loading, setLoading] = useState(true);
  const socketRef = useRef<Socket | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!connectionId) return;

    // Load conversations to find the one for this connection
    conversationsApi.list().then(({ data }) => {
      const convo = data.data.find(
        (c: { conversationId: string; connection: { id?: string } }) =>
          c.connection.id === connectionId || c.conversationId,
      );
      if (!convo) return navigate('/connections');
      const cId = convo.conversationId;
      setConversationId(cId);

      // Load message history
      conversationsApi.getMessages(cId).then(({ data: d }) => {
        setMessages((d.data.messages as Message[]).reverse());
        setLoading(false);
      });

      // Set up Socket.IO
      const accessToken = sessionStorage.getItem('accessToken');
      const socket = io('/', { auth: { token: accessToken } });
      socketRef.current = socket;

      socket.on('connect', () => {
        socket.emit('join:conversation', cId);
      });

      socket.on('message:new', (msg: Message) => {
        setMessages((prev) => [...prev, msg]);
        setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
      });

      socket.on('error', (err: { message: string }) => {
        console.error('Socket error:', err.message);
      });
    });

    return () => {
      socketRef.current?.disconnect();
    };
  }, [connectionId]);

  async function sendMessage() {
    if (!body.trim() || !conversationId) return;
    const socket = socketRef.current;
    if (socket?.connected) {
      socket.emit('message:send', { conversationId, body });
    } else {
      // Fallback to HTTP
      await conversationsApi.sendMessage(conversationId, body);
    }
    setBody('');
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <nav className="bg-white border-b border-gray-200 px-4 py-3 flex items-center justify-between">
        <button onClick={() => navigate('/connections')} className="text-sm text-blue-600 hover:underline">
          ← Connections
        </button>
        <span className="text-sm font-semibold text-gray-900">Chat</span>
        <div />
      </nav>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 max-w-2xl mx-auto w-full">
        {loading && <p className="text-sm text-gray-400">Loading messages…</p>}
        {messages.map((m) => (
          <div key={m.id} className="flex">
            <div className="max-w-xs bg-white border border-gray-200 rounded-lg px-3 py-2 shadow-sm">
              <p className="text-sm text-gray-900">{m.body}</p>
              <p className="text-xs text-gray-400 mt-1">
                {new Date(m.createdAt).toLocaleTimeString()}
              </p>
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="bg-white border-t border-gray-200 px-4 py-3">
        <div className="max-w-2xl mx-auto flex gap-2">
          <input
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && sendMessage()}
            placeholder="Type a message…"
            maxLength={2000}
            className="flex-1 border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button
            onClick={sendMessage}
            disabled={!body.trim()}
            className="bg-blue-600 text-white rounded px-4 py-2 text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
          >
            Send
          </button>
        </div>
      </div>
    </div>
  );
}

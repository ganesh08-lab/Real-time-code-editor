import React, { useState, useRef, useEffect } from 'react';
import { AiOutlineMessage, AiOutlineSend, AiOutlineUser } from 'react-icons/ai';

interface ChatMessage {
  id: string;
  message: string;
  userId: string;
  userName: string;
  timestamp: string;
}

interface ChatProps {
  messages: ChatMessage[];
  onSendMessage: (message: string) => void;
  currentUserId: string;
}

const Chat: React.FC<ChatProps> = ({
  messages,
  onSendMessage,
  currentUserId
}) => {
  const [newMessage, setNewMessage] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSendMessage = () => {
    if (newMessage.trim()) {
      onSendMessage(newMessage);
      setNewMessage('');
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const formatTime = (timestamp: string) => {
    return new Date(timestamp).toLocaleTimeString([], { 
      hour: '2-digit', 
      minute: '2-digit' 
    });
  };

  return (
    <div className="flex flex-col h-full">
      <h3 className="text-lg font-semibold mb-3 flex items-center space-x-2">
        <AiOutlineMessage className="text-blue-400" />
        <span>Group Chat</span>
      </h3>
      {/* Chat Messages */}
      <div className="bg-gray-700 rounded-lg p-3 flex-1 min-h-0 overflow-y-auto border border-gray-600 mb-3">
        {messages.length > 0 ? (
          <div className="space-y-2">
            {messages.map((msg, index) => (
              <div key={index} className={`flex ${msg.userId === currentUserId ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-xs p-2 rounded-lg ${msg.userId === currentUserId ? 'bg-blue-500 text-white' : 'bg-gray-600 text-gray-200'}`}>
                  <div className="flex items-center space-x-2 mb-1">
                    <AiOutlineUser className="text-xs opacity-75" />
                    <span className="text-xs opacity-75">{msg.userName}</span>
                    <span className="text-xs opacity-50">{formatTime(msg.timestamp)}</span>
                  </div>
                  <div className="text-sm break-words">{msg.message}</div>
                </div>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>
        ) : (
          <div className="text-center py-8">
            <AiOutlineMessage className="text-gray-500 text-2xl mx-auto mb-2" />
            <p className="text-gray-500 text-sm">No messages yet</p>
            <p className="text-gray-600 text-xs">Start the conversation!</p>
          </div>
        )}
      </div>
      {/* Chat Input */}
      <div className="flex space-x-2">
        <input
          type="text"
          value={newMessage}
          onChange={(e) => setNewMessage(e.target.value)}
          onKeyPress={handleKeyPress}
          placeholder="Type a message..."
          className="flex-1 bg-gray-700 text-white px-3 py-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm border border-gray-600"
        />
        <button
          onClick={handleSendMessage}
          disabled={!newMessage.trim()}
          className="bg-blue-500 hover:bg-blue-600 disabled:bg-gray-600 disabled:cursor-not-allowed text-white px-3 py-2 rounded-lg transition-colors"
        >
          <AiOutlineSend />
        </button>
      </div>
    </div>
  );
};

export default Chat; 
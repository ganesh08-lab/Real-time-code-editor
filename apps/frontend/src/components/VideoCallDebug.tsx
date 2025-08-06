import React, { useState, useEffect } from 'react';

interface VideoCallDebugProps {
  socket: WebSocket | null;
  userId: string;
  userName: string;
  roomId: string;
}

const VideoCallDebug: React.FC<VideoCallDebugProps> = ({ socket, userId, userName, roomId }) => {
  const [messages, setMessages] = useState<string[]>([]);
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    if (!socket) return;

    const handleMessage = (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data);
        const timestamp = new Date().toLocaleTimeString();
        
        if (data.type.includes('video') || data.type === 'users') {
          setMessages(prev => [...prev, `[${timestamp}] Received: ${data.type} - ${JSON.stringify(data)}`]);
        }
      } catch (error) {
        console.error('Debug: Error parsing message:', error);
      }
    };

    const handleOpen = () => {
      setIsConnected(true);
      setMessages(prev => [...prev, `[${new Date().toLocaleTimeString()}] WebSocket connected`]);
    };

    const handleClose = () => {
      setIsConnected(false);
      setMessages(prev => [...prev, `[${new Date().toLocaleTimeString()}] WebSocket disconnected`]);
    };

    socket.addEventListener('message', handleMessage);
    socket.addEventListener('open', handleOpen);
    socket.addEventListener('close', handleClose);

    // Check current state
    if (socket.readyState === WebSocket.OPEN) {
      setIsConnected(true);
    }

    return () => {
      socket.removeEventListener('message', handleMessage);
      socket.removeEventListener('open', handleOpen);
      socket.removeEventListener('close', handleClose);
    };
  }, [socket]);

  const testVideoCallJoin = () => {
    if (socket && socket.readyState === WebSocket.OPEN) {
      const message = {
        type: 'video-call-join',
        userId,
        userName,
        roomId,
        isVideoEnabled: true,
        isAudioEnabled: true
      };
      
      socket.send(JSON.stringify(message));
      setMessages(prev => [...prev, `[${new Date().toLocaleTimeString()}] Sent: video-call-join`]);
    } else {
      setMessages(prev => [...prev, `[${new Date().toLocaleTimeString()}] ERROR: WebSocket not connected`]);
    }
  };

  const testVideoToggle = () => {
    if (socket && socket.readyState === WebSocket.OPEN) {
      const message = {
        type: 'video-toggle',
        userId,
        isVideoEnabled: false
      };
      
      socket.send(JSON.stringify(message));
      setMessages(prev => [...prev, `[${new Date().toLocaleTimeString()}] Sent: video-toggle`]);
    }
  };

  const clearMessages = () => {
    setMessages([]);
  };

  return (
    <div className="bg-gray-800 p-4 rounded-lg">
      <h3 className="text-white font-bold mb-2">Video Call Debug</h3>
      
      <div className="mb-4">
        <div className={`inline-block px-2 py-1 rounded text-xs ${
          isConnected ? 'bg-green-600 text-white' : 'bg-red-600 text-white'
        }`}>
          WebSocket: {isConnected ? 'Connected' : 'Disconnected'}
        </div>
        <div className="text-xs text-gray-400 mt-1">
          User: {userName} ({userId}) | Room: {roomId}
        </div>
      </div>

      <div className="space-x-2 mb-4">
        <button
          onClick={testVideoCallJoin}
          className="px-3 py-1 bg-blue-600 text-white rounded text-xs hover:bg-blue-700"
        >
          Test Video Join
        </button>
        <button
          onClick={testVideoToggle}
          className="px-3 py-1 bg-purple-600 text-white rounded text-xs hover:bg-purple-700"
        >
          Test Video Toggle
        </button>
        <button
          onClick={clearMessages}
          className="px-3 py-1 bg-gray-600 text-white rounded text-xs hover:bg-gray-700"
        >
          Clear
        </button>
      </div>

      <div className="bg-gray-900 p-2 rounded max-h-40 overflow-y-auto">
        <div className="text-xs text-gray-300 font-mono">
          {messages.length === 0 ? (
            <div className="text-gray-500">No messages yet...</div>
          ) : (
            messages.map((msg, index) => (
              <div key={index} className="mb-1">{msg}</div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export default VideoCallDebug;

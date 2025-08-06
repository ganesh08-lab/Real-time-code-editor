import React, { useState, useEffect, useRef } from 'react';
import Peer, { MediaConnection } from 'peerjs';
import { AiOutlineVideoCamera } from 'react-icons/ai';
import { IP_ADDRESS } from '../Globle';
import { BsCameraVideo, BsCameraVideoOff, BsMic, BsMicMute } from 'react-icons/bs';

interface VideoCallProps {
  roomId: string;
  userId: string;
  userName: string;
  socket: WebSocket | null;
}

interface PeerConnection {
  peerId: string;
  userName: string;
  call?: MediaConnection;
  stream?: MediaStream;
  isVideoEnabled?: boolean;
  isAudioEnabled?: boolean;
}

const VideoCall: React.FC<VideoCallProps> = ({ roomId, userId, userName, socket }) => {
  const [peer, setPeer] = useState<Peer | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [peerConnections, setPeerConnections] = useState<Map<string, PeerConnection>>(new Map());
  const [isVideoEnabled, setIsVideoEnabled] = useState(true);
  const [isAudioEnabled, setIsAudioEnabled] = useState(true);
  const [isCallActive, setIsCallActive] = useState(false);
  
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideosRef = useRef<Map<string, HTMLVideoElement>>(new Map());

  // Initialize peer connection
  useEffect(() => {
    const initializePeer = async () => {
      try {
        console.log('🎥 [INIT] Initializing peer for user:', userName, 'ID:', userId);
        
        const newPeer = new Peer(userId, {
          host: IP_ADDRESS,
          port: 9001,
          path: '/myapp',
          config: {
            iceServers: [
              { urls: 'stun:stun.l.google.com:19302' },
              { urls: 'stun:stun1.l.google.com:19302' }
            ]
          }
        });

        newPeer.on('open', (id) => {
          console.log('🎥 [PEER] Peer opened with ID:', id);
          setPeer(newPeer);
          // Auto-start video call
          setTimeout(() => {
            startVideoCall();
          }, 1000);
        });

        newPeer.on('call', (call) => {
          console.log('🎥 [INCOMING] Received call from:', call.peer);
          handleIncomingCall(call);
        });

        newPeer.on('error', (error) => {
          console.error('🎥 [ERROR] PeerJS error:', error);
        });

      } catch (error) {
        console.error('🎥 [ERROR] Failed to initialize peer:', error);
      }
    };

    if (userId && roomId) {
      initializePeer();
    }

    return () => {
      if (peer) {
        peer.destroy();
      }
    };
  }, [userId, roomId]);

  // Start video call
  const startVideoCall = async () => {
    console.log('🎥 [START] Starting video call');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true
      });
      
      setLocalStream(stream);
      setIsCallActive(true);
      
      // Send join message
      if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({
          type: 'video-call-join',
          userId,
          userName,
          roomId,
          isVideoEnabled: true,
          isAudioEnabled: true
        }));
      }
      
    } catch (error) {
      console.error('🎥 [ERROR] Media access failed:', error);
      setIsCallActive(true);
      // Still send join message even without media
      if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({
          type: 'video-call-join',
          userId,
          userName,
          roomId,
          isVideoEnabled: false,
          isAudioEnabled: false
        }));
      }
    }
  };

  // Handle incoming call
  const handleIncomingCall = (call: MediaConnection) => {
    console.log('🎥 [INCOMING] Handling call from:', call.peer);
    
    call.answer(localStream ?? new MediaStream());
    
    call.on('stream', (remoteStream) => {
      console.log('🎥 [STREAM] Received stream from:', call.peer);
      addRemoteStream(call.peer, remoteStream, call);
    });
    
    call.on('close', () => {
      console.log('🎥 [CLOSE] Call closed:', call.peer);
      removeRemoteStream(call.peer);
    });
  };

  // Add remote stream
  const addRemoteStream = (peerId: string, stream: MediaStream, call: MediaConnection, userName?: string) => {
    console.log('🎥 [REMOTE] Adding stream for:', peerId);
    setPeerConnections(prev => {
      const newMap = new Map(prev);
      newMap.set(peerId, {
        peerId,
        userName: userName || 'Unknown User',
        call,
        stream,
        isVideoEnabled: true,
        isAudioEnabled: true
      });
      return newMap;
    });
  };

  // Remove remote stream
  const removeRemoteStream = (peerId: string) => {
    console.log('🎥 [REMOVE] Removing stream for:', peerId);
    setPeerConnections(prev => {
      const newMap = new Map(prev);
      newMap.delete(peerId);
      return newMap;
    });
  };

  // Call peer
  const callPeer = (peerId: string, peerName: string) => {
    if (!peer || !peerId || peerId === userId) return;
    
    console.log('🎥 [CALL] Calling peer:', peerId, peerName);
    
    const stream = localStream ?? new MediaStream();
    const call = peer.call(peerId, stream);
    
    call.on('stream', (remoteStream) => {
      console.log('🎥 [STREAM] Received stream from called peer:', peerId);
      addRemoteStream(peerId, remoteStream, call, peerName);
    });
    
    call.on('close', () => {
      console.log('🎥 [CLOSE] Call closed with:', peerId);
      removeRemoteStream(peerId);
    });
    
    call.on('error', (error) => {
      console.error('🎥 [ERROR] Call error:', error);
    });
  };

  // Listen for WebSocket messages
  useEffect(() => {
    if (!socket) return;

    const handleMessage = (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data);
        
        if (data.type === 'video-call-user-joined') {
          console.log('🎥 [JOIN] User joined:', data.userId, data.userName);
          if (data.userId !== userId) {
            setTimeout(() => {
              callPeer(data.userId, data.userName);
            }, 1000);
          }
        } else if (data.type === 'video-call-user-list') {
          console.log('🎥 [LIST] Received user list:', data.users);
          data.users.forEach((user: any) => {
            if (user.userId !== userId) {
              setTimeout(() => {
                callPeer(user.userId, user.userName);
              }, 1000);
            }
          });
        }
      } catch (error) {
        console.error('🎥 [ERROR] Message handling error:', error);
      }
    };

    socket.addEventListener('message', handleMessage);
    return () => socket.removeEventListener('message', handleMessage);
  }, [socket, peer, userId]);

  // Assign local stream to video element
  useEffect(() => {
    if (localStream && localVideoRef.current) {
      localVideoRef.current.srcObject = localStream;
      localVideoRef.current.play().catch(console.error);
    }
  }, [localStream]);

  // Toggle video
  const toggleVideo = () => {
    if (localStream) {
      const videoTrack = localStream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.enabled = !videoTrack.enabled;
        setIsVideoEnabled(videoTrack.enabled);
      }
    }
  };

  // Toggle audio
  const toggleAudio = () => {
    if (localStream) {
      const audioTrack = localStream.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled;
        setIsAudioEnabled(audioTrack.enabled);
      }
    }
  };

  // Calculate grid layout
  const totalParticipants = 1 + peerConnections.size;
  const getGridCols = () => {
    if (totalParticipants <= 1) return 1;
    if (totalParticipants <= 4) return 2;
    if (totalParticipants <= 9) return 3;
    return 4;
  };

  return (
    <div className="h-full flex flex-col">
      {/* Video Call Header */}
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-lg font-semibold flex items-center space-x-2">
          <AiOutlineVideoCamera className="text-blue-400" />
          <span>Video Call</span>
        </h3>
        
        {/* Control Buttons */}
        <div className="flex space-x-2">
          <button
            onClick={toggleVideo}
            className={`p-2 rounded-lg transition-colors ${
              isVideoEnabled 
                ? 'bg-blue-600 hover:bg-blue-700' 
                : 'bg-red-600 hover:bg-red-700'
            }`}
            title={isVideoEnabled ? 'Turn off camera' : 'Turn on camera'}
          >
            {isVideoEnabled ? (
              <BsCameraVideo className="w-4 h-4" />
            ) : (
              <BsCameraVideoOff className="w-4 h-4" />
            )}
          </button>
          
          <button
            onClick={toggleAudio}
            className={`p-2 rounded-lg transition-colors ${
              isAudioEnabled 
                ? 'bg-blue-600 hover:bg-blue-700' 
                : 'bg-red-600 hover:bg-red-700'
            }`}
            title={isAudioEnabled ? 'Mute microphone' : 'Unmute microphone'}
          >
            {isAudioEnabled ? (
              <BsMic className="w-4 h-4" />
            ) : (
              <BsMicMute className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {/* Video Grid */}
      <div className="flex-1 bg-gray-900 rounded-lg overflow-hidden">
        <div 
          className="grid gap-1 h-full p-2"
          style={{
            gridTemplateColumns: `repeat(${getGridCols()}, 1fr)`,
            gridTemplateRows: `repeat(${Math.ceil(totalParticipants / getGridCols())}, 1fr)`
          }}
        >
          {/* Local Video */}
          <div className="relative bg-gray-800 rounded-lg overflow-hidden">
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className="w-full h-full object-cover"
            />
            <div className="absolute bottom-2 left-2 bg-black bg-opacity-50 text-white text-xs px-2 py-1 rounded">
              {userName} (You)
            </div>
            {!isVideoEnabled && (
              <div className="absolute inset-0 bg-gray-800 flex items-center justify-center">
                <BsCameraVideoOff className="w-8 h-8 text-gray-400" />
              </div>
            )}
          </div>

          {/* Remote Videos */}
          {Array.from(peerConnections.entries()).map(([peerId, connection]) => (
            <div key={peerId} className="relative bg-gray-800 rounded-lg overflow-hidden">
              {connection.stream ? (
                <video
                  ref={(el) => {
                    if (el && connection.stream) {
                      el.srcObject = connection.stream;
                      el.play().catch(console.error);
                    }
                  }}
                  autoPlay
                  playsInline
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-gray-700">
                  <div className="text-center">
                    <BsCameraVideoOff className="w-8 h-8 text-gray-400 mx-auto mb-2" />
                    <p className="text-xs text-gray-400">Connecting...</p>
                  </div>
                </div>
              )}
              <div className="absolute bottom-2 left-2 bg-black bg-opacity-50 text-white text-xs px-2 py-1 rounded">
                {connection.userName}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Status Info */}
      <div className="mt-2 text-center">
        <div className="text-xs text-gray-500">
          Peer ID: {peer?.id || 'Connecting...'} | Local Stream: {localStream ? '✓' : '✗'} | Connections: {peerConnections.size}
        </div>
        {peerConnections.size > 0 && (
          <div className="text-xs text-gray-500">
            Connected to: {Array.from(peerConnections.keys()).map(id => 
              peerConnections.get(id)?.userName || id
            ).join(', ')}
          </div>
        )}
      </div>
    </div>
  );
};

export default VideoCall;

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

interface RemoteVideoProps {
  stream: MediaStream;
  peerId: string;
  userName: string;
  isVideoEnabled: boolean;
}

// Component for rendering remote video streams
const RemoteVideo: React.FC<RemoteVideoProps> = ({ stream, peerId, userName, isVideoEnabled }) => {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (videoRef.current && stream) {
      console.log('🎥 [REMOTE_VIDEO] Setting stream for:', peerId, 'Stream ID:', stream.id);
      videoRef.current.srcObject = stream;
      videoRef.current.play().catch((error) => {
        console.error('🎥 [REMOTE_VIDEO] Error playing video for:', peerId, error);
      });
    }
  }, [stream, peerId]);

  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      className="w-full h-full object-cover"
      onLoadedMetadata={() => {
        console.log('🎥 [REMOTE_VIDEO] Video metadata loaded for:', peerId);
      }}
      onCanPlay={() => {
        console.log('🎥 [REMOTE_VIDEO] Video can play for:', peerId);
      }}
      onError={(e) => {
        console.error('🎥 [REMOTE_VIDEO] Video error for:', peerId, e);
      }}
    />
  );
};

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
          // Don't auto-start video call - let user manually start it
          console.log('🎥 [PEER] Peer ready. User can now start video call manually.');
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
    console.log('🎥 [START] Starting video call - requesting media access...');
    
    try {
      // Request media permissions with more specific constraints
      console.log('🎥 [MEDIA] Requesting camera and microphone access...');
      
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640, max: 1280 },
          height: { ideal: 480, max: 720 },
          facingMode: 'user'
        },
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });
      
      console.log('🎥 [MEDIA] Successfully obtained media stream:', {
        id: stream.id,
        videoTracks: stream.getVideoTracks().length,
        audioTracks: stream.getAudioTracks().length,
        active: stream.active
      });
      
      setLocalStream(stream);
      setIsCallActive(true);
      setIsVideoEnabled(stream.getVideoTracks().length > 0);
      setIsAudioEnabled(stream.getAudioTracks().length > 0);
      
      // Send join message after successfully getting media
      if (socket && socket.readyState === WebSocket.OPEN) {
        console.log('🎥 [JOIN] Sending video call join message with media');
        socket.send(JSON.stringify({
          type: 'video-call-join',
          userId,
          userName,
          roomId,
          isVideoEnabled: stream.getVideoTracks().length > 0,
          isAudioEnabled: stream.getAudioTracks().length > 0
        }));
      }
      
    } catch (error: any) {
      console.error('🎥 [ERROR] Media access failed:', error);
      
      // Handle specific error types
      let errorMessage = 'Failed to access camera/microphone.';
      if (error.name === 'NotReadableError' || error.message.includes('Device in use')) {
        errorMessage = 'Camera/microphone is already in use by another application or browser tab. Please close other video apps or tabs and try again.';
      } else if (error.name === 'NotAllowedError') {
        errorMessage = 'Camera/microphone access was denied. Please allow permissions in your browser settings and refresh the page.';
      } else if (error.name === 'NotFoundError') {
        errorMessage = 'No camera/microphone found. Please connect a camera and microphone and try again.';
      }
      
      // Try audio-only fallback
      try {
        console.log('🎥 [FALLBACK] Trying audio-only mode...');
        const audioStream = await navigator.mediaDevices.getUserMedia({
          video: false,
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true
          }
        });
        
        console.log('🎥 [FALLBACK] Audio-only stream obtained');
        setLocalStream(audioStream);
        setIsCallActive(true);
        setIsVideoEnabled(false);
        setIsAudioEnabled(true);
        
        // Show warning about video
        alert(`Video unavailable: ${errorMessage}\n\nJoining with audio only.`);
        
        if (socket && socket.readyState === WebSocket.OPEN) {
          console.log('🎥 [JOIN] Sending video call join message (audio-only)');
          socket.send(JSON.stringify({
            type: 'video-call-join',
            userId,
            userName,
            roomId,
            isVideoEnabled: false,
            isAudioEnabled: true
          }));
        }
        
      } catch (audioError: any) {
        console.error('🎥 [ERROR] Audio access also failed:', audioError);
        
        // Handle audio-specific errors
        let audioErrorMessage = 'Failed to access microphone.';
        if (audioError.name === 'NotReadableError' || audioError.message.includes('Device in use')) {
          audioErrorMessage = 'Microphone is already in use by another application.';
        }
        
        // Show comprehensive error message
        alert(`Media Access Failed:\n\nVideo: ${errorMessage}\nAudio: ${audioErrorMessage}\n\nTroubleshooting:\n1. Close other video/audio apps\n2. Close other browser tabs using camera/mic\n3. Refresh this page\n4. Check browser permissions\n\nJoining call without media for text chat only.`);
        
        // Still join the call without media (for chat/screen sharing)
        setIsCallActive(true);
        setIsVideoEnabled(false);
        setIsAudioEnabled(false);
        
        if (socket && socket.readyState === WebSocket.OPEN) {
          console.log('🎥 [JOIN] Sending video call join message (no media)');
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
    }
  };

  // End video call
  const endVideoCall = () => {
    console.log('🎥 [END] Ending video call');
    
    // Stop local stream
    if (localStream) {
      localStream.getTracks().forEach(track => {
        console.log('🎥 [END] Stopping track:', track.kind);
        track.stop();
      });
      setLocalStream(null);
    }
    
    // Close all peer connections
    peerConnections.forEach((connection, peerId) => {
      console.log('🎥 [END] Closing connection to:', peerId);
      if (connection.call) {
        connection.call.close();
      }
    });
    
    // Clear peer connections
    setPeerConnections(new Map());
    
    // Update state
    setIsCallActive(false);
    setIsVideoEnabled(true);
    setIsAudioEnabled(true);
    
    // Notify server about leaving
    if (socket && socket.readyState === WebSocket.OPEN) {
      console.log('🎥 [END] Notifying server about leaving video call');
      socket.send(JSON.stringify({
        type: 'video-call-leave',
        userId,
        userName,
        roomId
      }));
    }
    
    console.log('🎥 [END] Video call ended successfully');
  };

  // Handle incoming call
  const handleIncomingCall = (call: MediaConnection) => {
    console.log('🎥 [INCOMING] Handling call from:', call.peer, 'Local stream available:', !!localStream);
    
    // Always answer the call, with or without local stream
    const streamToAnswer = localStream || new MediaStream();
    call.answer(streamToAnswer);
    
    console.log('🎥 [INCOMING] Answered call from:', call.peer, 'with stream tracks:', streamToAnswer.getTracks().length);
    
    // Set timeout for receiving remote stream
    const streamTimeout = setTimeout(() => {
      console.error('🎥 [TIMEOUT] No stream received from:', call.peer, 'within 10 seconds');
    }, 10000);
    
    call.on('stream', (remoteStream) => {
      clearTimeout(streamTimeout);
      console.log('🎥 [STREAM] Received stream from incoming call:', call.peer);
      console.log('🎥 [STREAM] Remote stream details:', {
        id: remoteStream.id,
        videoTracks: remoteStream.getVideoTracks().length,
        audioTracks: remoteStream.getAudioTracks().length,
        active: remoteStream.active
      });
      
      // Find the user name from existing connections or use peer ID
      const existingConnection = peerConnections.get(call.peer);
      const userName = existingConnection?.userName || call.peer;
      
      addRemoteStream(call.peer, remoteStream, call, userName);
    });
    
    call.on('close', () => {
      clearTimeout(streamTimeout);
      console.log('🎥 [CLOSE] Incoming call closed:', call.peer);
      removeRemoteStream(call.peer);
    });
    
    call.on('error', (error) => {
      clearTimeout(streamTimeout);
      console.error('🎥 [ERROR] Incoming call error from', call.peer, ':', error);
      removeRemoteStream(call.peer);
    });
  };

  // Add remote stream
  const addRemoteStream = (peerId: string, stream: MediaStream, call: MediaConnection, userName?: string) => {
    console.log('🎥 [REMOTE] Adding stream for:', peerId, 'Stream tracks:', stream.getTracks().length);
    console.log('🎥 [REMOTE] Video tracks:', stream.getVideoTracks().length, 'Audio tracks:', stream.getAudioTracks().length);
    
    setPeerConnections(prev => {
      const newMap = new Map(prev);
      const connection = {
        peerId,
        userName: userName || 'Unknown User',
        call,
        stream,
        isVideoEnabled: stream.getVideoTracks().length > 0 && stream.getVideoTracks()[0].enabled,
        isAudioEnabled: stream.getAudioTracks().length > 0 && stream.getAudioTracks()[0].enabled
      };
      newMap.set(peerId, connection);
      console.log('🎥 [REMOTE] Updated peer connections:', Array.from(newMap.keys()));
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
    if (!peer || !peerId || peerId === userId) {
      console.log('🎥 [CALL] Skipping call - invalid conditions:', { peer: !!peer, peerId, userId });
      return;
    }
    
    // Check if we already have a connection to this peer
    if (peerConnections.has(peerId)) {
      console.log('🎥 [CALL] Already connected to peer:', peerId);
      return;
    }
    
    console.log('🎥 [CALL] Calling peer:', peerId, peerName, 'Local stream:', !!localStream);
    
    try {
      // Always call with local stream if available, otherwise with empty stream
      const streamToSend = localStream || new MediaStream();
      const call = peer.call(peerId, streamToSend);
      
      // Set a timeout for the call to establish
      const callTimeout = setTimeout(() => {
        console.error('🎥 [TIMEOUT] Call to', peerId, 'timed out');
        call.close();
      }, 10000); // 10 second timeout
      
      call.on('stream', (remoteStream) => {
        clearTimeout(callTimeout);
        console.log('🎥 [STREAM] Received stream from called peer:', peerId, 'Tracks:', remoteStream.getTracks().length);
        addRemoteStream(peerId, remoteStream, call, peerName);
      });
      
      call.on('close', () => {
        clearTimeout(callTimeout);
        console.log('🎥 [CLOSE] Call closed with:', peerId);
        removeRemoteStream(peerId);
      });
      
      call.on('error', (error) => {
        clearTimeout(callTimeout);
        console.error('🎥 [ERROR] Call error with', peerId, ':', error);
        removeRemoteStream(peerId);
      });
      
      // Store the call temporarily to track it
      setPeerConnections(prev => {
        const newMap = new Map(prev);
        newMap.set(peerId, {
          peerId,
          userName: peerName,
          call,
          stream: undefined, // Will be set when stream is received
          isVideoEnabled: true,
          isAudioEnabled: true
        });
        return newMap;
      });
      
    } catch (error) {
      console.error('🎥 [ERROR] Failed to call peer:', peerId, error);
    }
  };

  // Listen for WebSocket messages
  useEffect(() => {
    if (!socket) return;

    const handleMessage = (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data);
        
        if (data.type === 'video-call-user-joined') {
          console.log('🎥 [JOIN] User joined:', data.userId, data.userName);
          if (data.userId !== userId && peer && peer.open) {
            // Wait a bit longer to ensure both peers are ready
            setTimeout(() => {
              console.log('🎥 [JOIN] Attempting to call newly joined user:', data.userId);
              callPeer(data.userId, data.userName);
            }, 2000); // Increased delay for better reliability
          }
        } else if (data.type === 'video-call-user-list') {
          console.log('🎥 [LIST] Received user list:', data.users);
          if (peer && peer.open) {
            data.users.forEach((user: any, index: number) => {
              if (user.userId !== userId) {
                // Stagger the calls to avoid overwhelming the connection
                setTimeout(() => {
                  console.log('🎥 [LIST] Attempting to call existing user:', user.userId);
                  callPeer(user.userId, user.userName);
                }, 1500 + (index * 500)); // Staggered delays
              }
            });
          }
        } else if (data.type === 'video-call-user-left') {
          console.log('🎥 [LEAVE] User left:', data.userId, data.userName);
          removeRemoteStream(data.userId);
        }
      } catch (error) {
        console.error('🎥 [ERROR] Message handling error:', error);
      }
    };

    socket.addEventListener('message', handleMessage);
    return () => socket.removeEventListener('message', handleMessage);
  }, [socket, peer, userId, peerConnections]);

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
          {/* Start/Stop Video Call Button */}
          <button
            onClick={isCallActive ? endVideoCall : startVideoCall}
            className={`px-3 py-2 rounded-lg transition-colors font-medium ${
              isCallActive 
                ? 'bg-red-600 hover:bg-red-700 text-white' 
                : 'bg-green-600 hover:bg-green-700 text-white'
            }`}
            title={isCallActive ? 'End video call' : 'Start video call'}
          >
            {isCallActive ? 'End Call' : 'Start Call'}
          </button>
          
          {/* Video Toggle - only show when call is active */}
          {isCallActive && (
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
          )}
          
          {/* Audio Toggle - only show when call is active */}
          {isCallActive && (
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
          )}
        </div>
      </div>

      {/* Video Grid */}
      <div className="flex-1 bg-gray-900 rounded-lg overflow-hidden">
        {isCallActive ? (
          <div 
            className="grid gap-1 h-full p-2"
            style={{
              gridTemplateColumns: `repeat(${getGridCols()}, 1fr)`,
              gridTemplateRows: `repeat(${Math.ceil(totalParticipants / getGridCols())}, 1fr)`
            }}
          >
            {/* Local Video */}
            <div className="relative bg-gray-800 rounded-lg overflow-hidden">
              {localStream && isVideoEnabled ? (
                <video
                  ref={localVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-gray-700">
                  <div className="text-center">
                    <BsCameraVideoOff className="w-12 h-12 text-gray-400 mx-auto mb-2" />
                    <p className="text-sm text-gray-300">{userName}</p>
                    <p className="text-xs text-gray-400">
                      {!localStream ? 'No camera access' : 'Camera off'}
                    </p>
                  </div>
                </div>
              )}
              <div className="absolute bottom-2 left-2 bg-black bg-opacity-50 text-white text-xs px-2 py-1 rounded">
                {userName} (You)
              </div>
              {!isAudioEnabled && (
                <div className="absolute top-2 right-2 bg-red-500 text-white rounded-full p-1">
                  <BsMicMute className="text-xs" />
                </div>
              )}
            </div>

          {/* Remote Videos */}
          {Array.from(peerConnections.entries()).map(([peerId, connection]) => {
            console.log('🎥 [RENDER] Rendering remote video for:', peerId, 'Has stream:', !!connection.stream);
            return (
              <div key={peerId} className="relative bg-gray-800 rounded-lg overflow-hidden">
                {connection.stream ? (
                  <RemoteVideo 
                    key={`${peerId}-${connection.stream.id}`}
                    stream={connection.stream} 
                    peerId={peerId}
                    userName={connection.userName}
                    isVideoEnabled={connection.isVideoEnabled ?? true}
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-gray-700">
                    <div className="text-center">
                      <BsCameraVideoOff className="w-8 h-8 text-gray-400 mx-auto mb-2" />
                      <p className="text-xs text-gray-400">Connecting...</p>
                      <p className="text-xs text-gray-500">{connection.userName}</p>
                    </div>
                  </div>
                )}
                <div className="absolute bottom-2 left-2 bg-black bg-opacity-50 text-white text-xs px-2 py-1 rounded">
                  {connection.userName}
                </div>
                {!connection.isVideoEnabled && connection.stream && (
                  <div className="absolute inset-0 bg-gray-800 flex items-center justify-center">
                    <BsCameraVideoOff className="w-8 h-8 text-gray-400" />
                  </div>
                )}
              </div>
            );
          })}
          </div>
        ) : (
          <div className="h-full flex items-center justify-center">
            <div className="text-center">
              <BsCameraVideoOff className="w-16 h-16 text-gray-400 mx-auto mb-4" />
              <p className="text-gray-300 text-lg mb-2">Video Call</p>
              <p className="text-gray-500 text-sm">Click "Start Call" to begin video conference</p>
            </div>
          </div>
        )}
      </div>

      {/* Status Info */}
      <div className="mt-2 text-center">
        <div className="text-xs text-gray-500">
          Peer ID: {peer?.id || 'Connecting...'} | Local Stream: {localStream ? '✓' : '✗'} | Connections: {peerConnections.size}
        </div>
        {peerConnections.size > 0 && (
          <div className="text-xs text-gray-500">
            Connected to: {Array.from(peerConnections.keys()).map(id => {
              const conn = peerConnections.get(id);
              return `${conn?.userName || id} (${conn?.stream ? 'stream' : 'no stream'})`;
            }).join(', ')}
          </div>
        )}
        <div className="text-xs text-gray-400 mt-1">
          Call Active: {isCallActive ? '✓' : '✗'} | 
          Video: {isVideoEnabled ? '✓' : '✗'} | 
          Audio: {isAudioEnabled ? '✓' : '✗'}
        </div>
      </div>
    </div>
  );
};

export default VideoCall;

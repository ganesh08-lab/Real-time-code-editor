import { useEffect, useState } from 'react';
import { useRecoilState } from 'recoil';
import { userAtom } from '../atoms/userAtom';
import { useNavigate, useParams } from 'react-router-dom';
import { socketAtom } from '../atoms/socketAtom';
import { connectedUsersAtom } from '../atoms/connectedUsersAtom';
import { IP_ADDRESS } from '../Globle';
import { AiOutlineUser, AiOutlineCode, AiOutlineTeam, AiOutlineLoading3Quarters } from 'react-icons/ai';

const Register = () => {
    const [name, setName] = useState<string>("");
    const [roomId, setRoomId] = useState<string>("");

    const parms = useParams();
    const [user, setUser] = useRecoilState(userAtom);
    const [socket, setSocket] = useRecoilState<WebSocket | null>(socketAtom);
    const [connectedUsers, setConnectedUsers] = useRecoilState<any[]>(connectedUsersAtom);

    const [loading, setLoading] = useState<boolean>(false);

    const navigate = useNavigate();

    const generateId = () => {
        const id = Math.floor(Math.random() * 100000);
        return id.toString();
    }

    const initializeSocket = () => {
        setLoading(true);
        let GeneratedId = "";
        if (user.id == "") {
            GeneratedId = generateId();
            setUser({
                id: GeneratedId,
                name: name,
                roomId: ""
            });
        }

        if (!socket || socket.readyState === WebSocket.CLOSED) {
            const u = {
                id: user.id == "" ? GeneratedId : user.id,
                name: name
            }
            if(name == "") {
                alert("Please enter a name to continue");
                setLoading(false);
                return;
            }
            // For new rooms, don't send roomId in the URL - let the server generate it
            const wsUrl = roomId && roomId.length === 6 
                      ? `ws://${IP_ADDRESS}:5001?roomId=${roomId}&id=${u.id}&name=${u.name}`
        : `ws://${IP_ADDRESS}:5001?id=${u.id}&name=${u.name}`;
            
            console.log("Creating WebSocket with URL:", wsUrl);
            const ws = new WebSocket(wsUrl);
          
            setSocket(ws);


            ws.onopen = () => {
                console.log("Connected to WebSocket");
            };

            ws.onmessage = (event) => {
                try {
                    const data = JSON.parse(event.data);
                    console.log("WebSocket message received:", data);
                    
                    if (data.type === "roomId") {
                        if (data.roomId) {
                            // Room created or joined successfully
                            setRoomId(data.roomId);
                            console.log("Room ID : ", data.roomId);
                            setUser({
                                id: user.id === "" ? GeneratedId : user.id,
                                name: name,
                                roomId: data.roomId
                            });
                           
                            setLoading(false);
                            alert(data.message);
                            navigate("/code/" + data.roomId);
                        } else {
                            // Room doesn't exist
                            setLoading(false);
                            alert(data.message || "Room not found");
                        }
                    } else if (data.type === "error") {
                        setLoading(false);
                        alert(data.message || "An error occurred");
                    } else if (data.type.startsWith("video-call") || data.type === "video-toggle" || data.type === "audio-toggle") {
                        // Let VideoCall component handle these messages
                        // Don't log as ignored
                    } else if (data.type === "users") {
                        // Update connected users state for CodeEditor to use
                        console.log("📝 [DEBUG] Updating connected users in Register:", data.users);
                        setConnectedUsers(data.users);
                        console.log("Users message received in Register, allowing passthrough:", data.users?.length, "users");
                    } else {
                        // Ignore other message types (like code, etc.)
                        console.log("Ignoring message type:", data.type);
                    }
                } catch (error) {
                    console.error("Error parsing WebSocket message:", error);
                    setLoading(false);
                }
            };
            ws.onclose = () => {
                console.log("WebSocket connection closed from register page");
                setLoading(false);
            };
            ws.onerror = (err) => {
                console.error("WebSocket error:", err);
                setLoading(false);
                alert("Failed to connect to the server. Please check your network or try again later.");
            };

        }
        else {

            setLoading(false);
        }
    }

    const handleNewRoom = () => {
        if (!loading)
            initializeSocket();

    }

    const handleJoinRoom = () => {
        if (roomId != "" && roomId.length == 6 && !loading) {

            initializeSocket();

        }
        else {
            alert("Please enter a room ID to join a room");
        }

    }

    useEffect(() => {
        setRoomId(parms.roomId || "");
    }, []);

    return (
        <div className="min-h-screen bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 flex items-center justify-center p-4">
            <div className="w-full max-w-md">
                {/* Header */}
                <div className="text-center mb-8">
                    <div className="flex items-center justify-center space-x-3 mb-4">
                        <AiOutlineCode className="text-4xl text-blue-400" />
                        <h1 className="text-3xl font-bold text-white">CodeCollab</h1>
                    </div>
                    <p className="text-gray-400 text-sm">Real-time collaborative coding platform</p>
                </div>

                {/* Main Card */}
                <div className="bg-gray-800/50 backdrop-blur-sm rounded-2xl p-8 border border-gray-700 shadow-2xl">
                    <div className="space-y-6">
                        {/* Name Input */}
                        <div>
                            <label className="block text-sm font-medium text-gray-300 mb-2 flex items-center space-x-2">
                                <AiOutlineUser className="text-blue-400" />
                                <span>Your Name</span>
                            </label>
                            <input
                                type="text"
                                placeholder="Enter your name"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                className="w-full p-4 bg-gray-700 border border-gray-600 rounded-xl text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all duration-200"
                                disabled={loading}
                            />
                        </div>

                        {/* Room ID Input */}
                        <div>
                            <label className="block text-sm font-medium text-gray-300 mb-2 flex items-center space-x-2">
                                <AiOutlineTeam className="text-green-400" />
                                <span>Room ID (Optional)</span>
                            </label>
                            <input
                                type="text"
                                placeholder="Enter 6-digit room code"
                                value={roomId}
                                onChange={(e) => setRoomId(e.target.value)}
                                maxLength={6}
                                className="w-full p-4 bg-gray-700 border border-gray-600 rounded-xl text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent transition-all duration-200 font-mono text-center text-lg tracking-wider"
                                disabled={loading}
                            />
                            {roomId.length > 0 && roomId.length < 6 && (
                                <p className="text-yellow-400 text-xs mt-1">Room ID must be 6 digits</p>
                            )}
                        </div>

                        {/* Action Buttons */}
                        <div className="space-y-3 pt-4">
                            <button
                                disabled={loading}
                                onClick={handleNewRoom}
                                className="w-full py-4 bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white rounded-xl font-semibold shadow-lg hover:shadow-xl transition-all duration-300 transform hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
                            >
                                {loading ? (
                                    <span className="flex items-center justify-center space-x-2">
                                        <AiOutlineLoading3Quarters className="animate-spin" />
                                        <span>Creating Room...</span>
                                    </span>
                                ) : (
                                    <span className="flex items-center justify-center space-x-2">
                                        <AiOutlineCode />
                                        <span>Create New Room</span>
                                    </span>
                                )}
                            </button>
                            
                            <div className="relative">
                                <div className="absolute inset-0 flex items-center">
                                    <div className="w-full border-t border-gray-600"></div>
                                </div>
                                <div className="relative flex justify-center text-sm">
                                    <span className="px-2 bg-gray-800 text-gray-400">or</span>
                                </div>
                            </div>

                            <button
                                disabled={loading || roomId.length !== 6}
                                onClick={handleJoinRoom}
                                className="w-full py-4 bg-gradient-to-r from-green-500 to-green-600 hover:from-green-600 hover:to-green-700 text-white rounded-xl font-semibold shadow-lg hover:shadow-xl transition-all duration-300 transform hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
                            >
                                {loading ? (
                                    <span className="flex items-center justify-center space-x-2">
                                        <AiOutlineLoading3Quarters className="animate-spin" />
                                        <span>Joining Room...</span>
                                    </span>
                                ) : (
                                    <span className="flex items-center justify-center space-x-2">
                                        <AiOutlineTeam />
                                        <span>Join Room</span>
                                    </span>
                                )}
                            </button>
                        </div>

                        {/* Info Text */}
                        <div className="text-center pt-4">
                            <p className="text-gray-400 text-xs">
                                {roomId.length === 6 
                                    ? "Ready to join room " + roomId
                                    : "Enter a 6-digit room code to join an existing room"
                                }
                            </p>
                        </div>
                    </div>
                </div>

                {/* Footer */}
                <div className="text-center mt-6">
                    <p className="text-gray-500 text-xs">
                        Collaborate in real-time • Multiple languages • Secure execution
                    </p>
                </div>
            </div>
        </div>
    );
};

export default Register;
